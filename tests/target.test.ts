// The daily feeding target and nursing estimates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysMet, isMet, latestWeight, paceOf, suggestedTarget, targetOf } from '../shared/target.ts';
import { summarize, validateEvent } from '../shared/log.ts';
import { dailyTotals } from '../shared/calendar.ts';
import { G_PER_LB, ML_PER_OZ } from '../shared/units.ts';

const oz = (ml: number | null) => (ml === null ? null : Math.round((ml / ML_PER_OZ) * 100) / 100);
const NOW = Date.parse('2026-12-10T20:00:00Z');

test('the suggestion is 2.5 oz per pound, to the half ounce, at most 32 oz', () => {
  assert.equal(oz(suggestedTarget(3146.8)), 17.5); // 6 lb 15 oz
  assert.equal(oz(suggestedTarget(4 * G_PER_LB)), 10);
  assert.equal(oz(suggestedTarget(20 * G_PER_LB)), 32);
  assert.equal(suggestedTarget(null), null);
});

test('their own target wins; otherwise the latest weight', () => {
  const growth = [{ measured_on: '2026-12-01', weight_g: 3000 }, { measured_on: '2026-12-10', weight_g: 3146.8 }, { measured_on: '2026-12-11', weight_g: null }];
  assert.equal(latestWeight(growth)?.measured_on, '2026-12-10');
  assert.deepEqual(targetOf(600, 3146.8), { ml: 600, source: 'own' });
  assert.equal(targetOf(null, 3146.8)?.source, 'weight');
  assert.equal(targetOf(null, null), null);
});

test('pace: hidden before 6 AM, then judged against an even spread from midnight', () => {
  const t = 18 * ML_PER_OZ;
  const early = paceOf(2 * ML_PER_OZ, t, 5 * 60 + 59);
  assert.deepEqual([early.word, early.show], [null, false]);
  assert.ok(Math.abs(early.done - 2 / 18) < 1e-9);
  assert.equal(paceOf(9 * ML_PER_OZ, t, 12 * 60).word, 'on track'); // half the target at noon
  assert.equal(paceOf(7.5 * ML_PER_OZ, t, 12 * 60).word, 'a little behind');
  assert.equal(paceOf(5 * ML_PER_OZ, t, 12 * 60).word, 'behind');
  assert.equal(paceOf(11 * ML_PER_OZ, t, 12 * 60).word, 'ahead');
  assert.equal(paceOf(18 * ML_PER_OZ, t, 20 * 60).word, 'met');
});

test('a nursing estimate is optional and counts toward Fed, today and per day', () => {
  const nurse = (id: string, at: string, o: Record<string, unknown> = {}) => validateEvent({ client_id: id, kind: 'nurse', started_at: at, ended_at: at, tz_offset: -300, start_side: 'left', ...o }, NOW);
  const bottle = validateEvent({ client_id: 'bottle-t001', kind: 'bottle', started_at: '2026-12-10T15:00:00Z', amount_ml: 120, tz_offset: -300 }, NOW);
  const est = nurse('nurse-t001', '2026-12-10T16:00:00Z', { amount_ml: 45, amount_unit: 'ml' });
  const plain = nurse('nurse-t002', '2026-12-10T17:00:00Z');
  assert.equal(est.amount_ml, 45);
  assert.equal(est.amount_unit, 'ml');
  assert.equal(plain.amount_ml, null);
  assert.equal(plain.amount_unit, null);
  assert.throws(() => nurse('nurse-t003', '2026-12-10T17:00:00Z', { amount_ml: 9999 }), /estimate/);
  const s = summarize([bottle, est, plain], [], Date.parse('2026-12-10T05:00:00Z'));
  assert.deepEqual([s.fedTodayMl, s.nurseMlToday, s.bottlesToday, s.nursesToday], [165, 45, 1, 2]);
  const d = dailyTotals([bottle, est, plain], ['2026-12-10']).get('2026-12-10')!;
  assert.deepEqual([d.fedMl, d.nurseMl, d.bottles, d.nurses], [165, 45, 1, 2]);
});

test('met allows half a millilitre of rounding', () => {
  assert.equal(isMet(665.2, 665.4), true);
  assert.equal(isMet(660, 665.4), false);
  assert.equal(isMet(10, 0), false, 'no target, nothing to meet');
  assert.equal(paceOf(665.2, 665.4, 20 * 60).word, 'met');
});

test('days that met the target count full days only', () => {
  const pts = [{ day: '2026-12-08', fedMl: 600 }, { day: '2026-12-09', fedMl: 400 }, { day: '2026-12-10', fedMl: 700 }, { day: '2026-12-07', fedMl: 0 }];
  assert.deepEqual(daysMet(pts, 532, '2026-12-10'), { met: 1, of: 2 });
});
