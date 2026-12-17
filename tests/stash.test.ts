// The milk stash as pools: Chilling → Chilled, Frozen → Thawing → Chilled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateBag, validateEvent, type StashBag } from '../shared/log.ts';
import { stashNow } from '../shared/stash.ts';

const NOW = Date.parse('2026-11-22T20:00:00Z');
const ago = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const bag = (id: string, o: Record<string, unknown>): StashBag => validateBag({ client_id: id, amount_unit: 'ml', place: 'fridge', ...o }, NOW);
const bottle = (id: string, at: string, ml: number, o: Record<string, unknown> = {}) =>
  validateEvent({ client_id: id, kind: 'bottle', started_at: at, amount_ml: ml, amount_unit: 'ml', tz_offset: -300, from_stash: 1, ...o }, NOW);
const r = (x: number) => Math.round(x);

test('fresh milk is Chilling for an hour, then joins the Chilled pool', () => {
  const s = stashNow([bag('pump-new01', { pumped_at: ago(0.5), amount_ml: 60 }), bag('pump-old01', { pumped_at: ago(5), amount_ml: 100 })], [], NOW);
  assert.deepEqual([s.ml.chilling, s.ml.chilled, s.fridge, s.freezer], [60, 100, 160, 0]);
  assert.equal(s.pitcherSince, ago(5));
});

test('bottles pour from Chilled, oldest first, then from Chilling when short', () => {
  const bags = [bag('pump-a0001', { pumped_at: ago(30), amount_ml: 50 }), bag('pump-a0002', { pumped_at: ago(10), amount_ml: 80 }), bag('pump-a0003', { pumped_at: ago(0.25), amount_ml: 60 })];
  const one = stashNow(bags, [bottle('bottle-a01', ago(1), 70)], NOW);
  assert.deepEqual(one.portions.filter((p) => p.pool === 'chilled').map((p) => [p.bag.client_id, r(p.left)]), [['pump-a0002', 60]], 'the 50 went first, then 20 of the 80');
  assert.equal(one.ml.chilling, 60);
  // A big bottle empties Chilled; the rest comes from Chilling (which existed by then).
  const two = stashNow(bags, [bottle('bottle-a02', ago(0.1), 150)], NOW);
  assert.deepEqual([r(two.ml.chilled), r(two.ml.chilling)], [0, 40]);
});

test('a bottle not from the stash takes nothing; deleted bottles give milk back', () => {
  const bags = [bag('pump-b0001', { pumped_at: ago(5), amount_ml: 100 })];
  assert.equal(stashNow(bags, [bottle('bottle-b01', ago(1), 60, { from_stash: 0 })], NOW).fridge, 100);
  assert.equal(stashNow(bags, [{ ...bottle('bottle-b02', ago(1), 60), deleted: 1 }], NOW).fridge, 100);
});

test('a formula bottle never takes from the stash, even if asked to', () => {
  const bags = [bag('pump-f0001', { pumped_at: ago(5), amount_ml: 100 })];
  const f = bottle('bottle-f01', ago(1), 60, { formula: 1, stash_cid: 'pump-f0001' });
  assert.deepEqual([f.formula, f.from_stash, f.stash_cid], [1, 0, null]);
  assert.equal(stashNow(bags, [f], NOW).fridge, 100);
  assert.equal(bottle('bottle-f02', ago(1), 60).formula, 0, 'a bottle is breast milk unless it says formula');
});

test('freezer: frozen bags, Start thawing, Thawed joins Chilled and is used first', () => {
  const frozen = bag('frz-c00001', { place: 'freezer', pumped_at: ago(24 * 30), amount_ml: 120 });
  assert.deepEqual([stashNow([frozen], [], NOW).ml.frozen, stashNow([frozen], [], NOW).freezer], [120, 120]);
  const thawing = { ...frozen, thaw_started_at: ago(10) };
  const s1 = stashNow([thawing], [], NOW);
  assert.deepEqual([s1.ml.thawing, s1.freezer, s1.fridge], [120, 120, 0], 'thawing counts with the freezer');
  const thawed = { ...thawing, thawed_at: ago(2) };
  const fresh = bag('pump-c0001', { pumped_at: ago(40), amount_ml: 100 });
  const s2 = stashNow([thawed, fresh], [bottle('bottle-c01', ago(1), 90)], NOW);
  const left = Object.fromEntries(s2.portions.map((p) => [p.bag.client_id, r(p.left)]));
  assert.deepEqual(left, { 'frz-c00001': 30, 'pump-c0001': 100 }, 'thawed milk (24 h limit) goes first');
  assert.equal(s2.portions.find((p) => p.bag.client_id === 'frz-c00001')!.thawed, true);
});

test('Freeze some pours from the pool into a bag; Toss takes from the pool', () => {
  const fresh = bag('pump-d0001', { pumped_at: ago(20), amount_ml: 200 });
  const frozenFromPool = bag('frz-d00001', { place: 'freezer', from_pool: 1, poured_at: ago(2), pumped_at: ago(20), amount_ml: 120 });
  const toss = bag('toss-d0001', { kind: 'toss', pumped_at: ago(1), amount_ml: 30 });
  const s = stashNow([fresh, frozenFromPool, toss], [], NOW);
  assert.deepEqual([r(s.fridge), s.freezer], [50, 120]);
});

test('limits: fresh 4 days; past it, milk stays counted as expired until used or tossed', () => {
  const s = stashNow([bag('pump-e0001', { pumped_at: ago(24 * 4 + 2), amount_ml: 40 }), bag('pump-e0002', { pumped_at: ago(24 * 3 + 12), amount_ml: 60 })], [], NOW);
  assert.equal(s.expiredMl, 40);
  assert.deepEqual(s.soon, { ml: 60, at: Date.parse(ago(24 * 3 + 12)) + 4 * 86_400_000 });
  const old = stashNow([bag('pump-e0003', { pumped_at: ago(24 * 8), amount_ml: 40 })], [], NOW);
  assert.deepEqual([old.fridge, old.expiredMl], [40, 40], 'nothing disappears on its own');
});

test('three weeks of pumping and bottles: the fridge is always milk in minus milk out', () => {
  // Pump 4.5 oz four times a day; a 3.5 oz bottle five times a day from the fridge,
  // with each day starting from a 20 oz pitcher. Then check every evening.
  const oz = 29.5735;
  const start = NOW - 21 * 86_400_000;
  const bags: StashBag[] = [bag('pump-seed1', { pumped_at: new Date(start - 3_600_000).toISOString(), amount_ml: 20 * oz })];
  const bottles: ReturnType<typeof bottle>[] = [];
  let inMl = 20 * oz;
  let outMl = 0;
  for (let d = 0; d < 21; d++) {
    for (let i = 0; i < 4; i++) {
      bags.push(bag(`pump-${d}-${i}-x`, { pumped_at: new Date(start + d * 86_400_000 + i * 6 * 3_600_000).toISOString(), amount_ml: 4.5 * oz }));
      inMl += 4.5 * oz;
    }
    for (let i = 0; i < 5; i++) {
      bottles.push(bottle(`bottle-${d}-${i}-x`, new Date(start + d * 86_400_000 + (i * 4 + 2) * 3_600_000).toISOString(), 3.5 * oz));
      outMl += 3.5 * oz;
    }
    const evening = start + d * 86_400_000 + 20 * 3_600_000;
    const s = stashNow(bags.filter((b) => Date.parse(b.pumped_at) <= evening), bottles.filter((e) => Date.parse(e.started_at) <= evening), evening);
    assert.ok(Math.abs(s.fridge - (inMl - outMl)) < 1, `day ${d}: fridge ${(s.fridge / oz).toFixed(1)} oz, expected ${((inMl - outMl) / oz).toFixed(1)} oz`);
  }
});

test('bags used whole before pools keep their history', () => {
  const old = { ...bag('pump-f0001', { pumped_at: ago(30), amount_ml: 75 }), used_at: ago(20), used_by_cid: 'bottle-f01' };
  const s = stashNow([old], [bottle('bottle-f01', ago(20), 50, { from_stash: 0, stash_cid: 'pump-f0001' })], NOW);
  assert.equal(s.fridge, 0);
});

test('stash rows are checked', () => {
  assert.throws(() => bag('toss-g0001', { kind: 'toss', pumped_at: ago(1) }), /tossed/);
  const t = bag('frz-g00001', { place: 'freezer', pumped_at: ago(48), thawed_at: ago(1), amount_ml: 90 });
  assert.equal(t.thaw_started_at, t.thawed_at, 'thawed implies it started thawing');
  assert.equal(bag('pump-g0001', { pumped_at: ago(1), thaw_started_at: ago(1), amount_ml: 90 }).thaw_started_at, null, 'fridge milk doesn’t thaw');
});

test('freezer bags say what they are for; only feeding milk is the freezer total', () => {
  const feed = bag('frz-feed01', { place: 'freezer', pumped_at: ago(48), amount_ml: 120 });
  const bath = bag('frz-bath01', { place: 'freezer', pumped_at: ago(40), amount_ml: 90, purpose: 'bath' });
  const sick = bag('frz-sick01', { place: 'freezer', pumped_at: ago(30), amount_ml: 60, purpose: 'sick', note: 'cold' });
  assert.equal(feed.purpose, 'feed');
  assert.equal(sick.note, 'cold');
  // Fridge milk and tosses are always feeding milk, whatever is sent.
  assert.equal(bag('frg-bath01', { pumped_at: ago(1), amount_ml: 30, purpose: 'bath' }).purpose, 'feed');
  const s = stashNow([feed, bath, sick], [], NOW);
  assert.equal(s.freezer, 120);
  assert.deepEqual(s.aside, { ml: 150, bath: 90, sick: 60, other: 0 });
  assert.deepEqual(s.portions.filter((p) => p.aside).map((p) => p.aside).sort(), ['bath', 'sick']);
});

test('bath milk never reaches the pitcher; Used takes it out; sick milk thaws for a bottle', () => {
  assert.throws(() => bag('frz-bath02', { place: 'freezer', pumped_at: ago(40), amount_ml: 90, purpose: 'bath', thaw_started_at: ago(1) }), /Used/);
  const bath = bag('frz-bath03', { place: 'freezer', pumped_at: ago(40), amount_ml: 90, purpose: 'bath', spent_at: ago(2) });
  const s1 = stashNow([bath], [], NOW);
  assert.deepEqual([s1.aside.ml, s1.freezer, s1.fridge], [0, 0, 0]);
  // Feeding and sick bags can't be "used" that way.
  assert.equal(bag('frz-feed02', { place: 'freezer', pumped_at: ago(40), amount_ml: 90, spent_at: ago(2) }).spent_at, null);
  // A sick bag thawed for them joins the pitcher like any thawed milk.
  const sick = bag('frz-sick02', { place: 'freezer', pumped_at: ago(30), amount_ml: 60, purpose: 'sick', note: 'cold', thaw_started_at: ago(10), thawed_at: ago(3) });
  const s2 = stashNow([sick], [bottle('bottle-sk01', ago(1), 40)], NOW);
  assert.deepEqual([r(s2.ml.chilled), s2.aside.ml], [20, 0]);
});

test('bath milk past 12 months gives no warning; feeding milk does', () => {
  const old = (id: string, o: Record<string, unknown>) => bag(id, { place: 'freezer', pumped_at: '2025-10-01T12:00:00Z', amount_ml: 90, ...o });
  const s = stashNow([old('frz-old001', {}), old('frz-old002', { purpose: 'bath' })], [], NOW);
  assert.deepEqual(s.portions.map((p) => [p.bag.client_id, p.expired]).sort(), [['frz-old001', true], ['frz-old002', false]]);
});
