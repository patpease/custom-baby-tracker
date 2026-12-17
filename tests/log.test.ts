import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOps, applyTimer, canRestart, LogError, opRequest, stoolFlag, summarize, timerSeconds, validateBag, validateEvent,
  nextSideAfter, nurseSides, pumpMl, type LogEvent, type Op, type StashBag,
} from '../shared/log.ts';

const NOW = Date.parse('2026-11-20T15:00:00Z');
const base = { tz_offset: -300, caregiver_id: 1 };
const ev = (o: Record<string, unknown>) => validateEvent({ ...base, ...o }, NOW);

test('a bottle keeps only bottle fields and needs an amount', () => {
  const e = ev({ client_id: 'bottle-0001', kind: 'bottle', started_at: '2026-11-20T14:00:00Z', amount_ml: 118, amount_unit: 'oz', left_ml: 50, wet: 1 });
  assert.equal(e.amount_ml, 118);
  assert.equal(e.left_ml, null);
  assert.equal(e.wet, null);
  assert.throws(() => ev({ client_id: 'bottle-0002', kind: 'bottle', started_at: '2026-11-20T14:00:00Z' }), /how much/);
});

test('bad times are refused', () => {
  assert.throws(() => ev({ client_id: 'bottle-0003', kind: 'bottle', started_at: 'soon', amount_ml: 60 }), LogError);
  assert.throws(() => ev({ client_id: 'bottle-0004', kind: 'bottle', started_at: '2026-11-20T16:00:00Z', amount_ml: 60 }), /future/);
  assert.throws(() => ev({ client_id: 'pump-00001', kind: 'pump', started_at: '2026-11-20T14:00:00Z', ended_at: '2026-11-20T13:00:00Z', left_ml: 60 }), /ends before/);
  assert.throws(() => ev({ client_id: 'x', kind: 'bottle', started_at: '2026-11-20T14:00:00Z', amount_ml: 60 }), /id/);
});

test('diapers: wet and dirty together; colour and consistency only when dirty', () => {
  const both = ev({ client_id: 'diaper-001', kind: 'diaper', started_at: '2026-11-20T14:00:00Z', wet: true, dirty: true, colour: 'mustard', consistency: 'seedy' });
  assert.deepEqual([both.wet, both.dirty, both.colour, both.consistency], [1, 1, 'mustard', 'seedy']);
  const wet = ev({ client_id: 'diaper-002', kind: 'diaper', started_at: '2026-11-20T14:00:00Z', wet: 1, colour: 'green' });
  assert.equal(wet.colour, null);
  assert.throws(() => ev({ client_id: 'diaper-003', kind: 'diaper', started_at: '2026-11-20T14:00:00Z' }), /wet, dirty/);
});

test('a nursing feed entered afterwards works out its last side', () => {
  const e = ev({ client_id: 'nurse-0001', kind: 'nurse', started_at: '2026-11-20T14:00:00Z', ended_at: '2026-11-20T14:20:00Z', left_s: 600 });
  assert.equal(e.last_side, 'left');
  assert.throws(() => ev({ client_id: 'nurse-0002', kind: 'nurse', started_at: '2026-11-20T14:00:00Z' }), /side nursing started/);
});

test('nursing: the side they started on, both sides or one, minutes optional', () => {
  const at = { kind: 'nurse', started_at: '2026-11-20T14:00:00Z' };
  // Started left, both sides, no minutes: finished right.
  const both = ev({ ...at, client_id: 'nurse-0101', start_side: 'left', last_side: 'right' });
  assert.deepEqual([both.start_side, both.last_side, nurseSides(both).both, nextSideAfter(both)], ['left', 'right', true, 'right']);
  // Started left, one side: next is right.
  const one = ev({ ...at, client_id: 'nurse-0102', start_side: 'left', left_s: 600 });
  assert.deepEqual([one.last_side, nurseSides(one).both, nextSideAfter(one)], ['left', false, 'right']);
  // Started right, one side, no minutes.
  const r = ev({ ...at, client_id: 'nurse-0103', start_side: 'right' });
  assert.deepEqual([r.last_side, nextSideAfter(r)], ['right', 'left']);
  // A timer that went left, right, then left again still used both sides.
  let t = ev({ ...at, client_id: 'nurse-0104', running: 1, timer_side: 'left', timer_segment_at: '2026-11-20T14:00:00Z' });
  assert.equal(t.start_side, 'left');
  t = applyTimer(t, { action: 'switch', to: 'right', at: '2026-11-20T14:05:00Z' });
  t = applyTimer(t, { action: 'switch', to: 'left', at: '2026-11-20T14:10:00Z' });
  t = applyTimer(t, { action: 'stop', at: '2026-11-20T14:15:00Z' });
  assert.deepEqual([t.start_side, t.last_side, nurseSides(t).both, nextSideAfter(t)], ['left', 'left', true, 'right']);
  // Older entries without start_side: worked out from minutes and the finishing side.
  const old = { ...ev({ ...at, client_id: 'nurse-0105', left_s: 600, right_s: 300, last_side: 'right' }), start_side: null };
  assert.deepEqual(nurseSides(old), { start: 'left', both: true });
});

test('a nursing timer banks time per side; repeated steps change nothing', () => {
  let t = ev({ client_id: 'nurse-0003', kind: 'nurse', running: 1, started_at: '2026-11-20T14:00:00Z', timer_side: 'left', timer_segment_at: '2026-11-20T14:00:00Z' });
  assert.equal(t.ended_at, null);
  t = applyTimer(t, { action: 'switch', to: 'right', at: '2026-11-20T14:08:00Z' });
  t = applyTimer(t, { action: 'switch', to: 'right', at: '2026-11-20T14:09:00Z' }); // sent twice
  assert.deepEqual([t.left_s, t.timer_side, t.timer_segment_at], [480, 'right', '2026-11-20T14:08:00Z']);
  t = applyTimer(t, { action: 'pause', at: '2026-11-20T14:12:00Z' });
  t = applyTimer(t, { action: 'pause', at: '2026-11-20T14:13:00Z' });
  assert.equal(t.right_s, 240);
  assert.equal(timerSeconds(t, Date.parse('2026-11-20T14:30:00Z')).total, 720); // paused: the clock stays
  t = applyTimer(t, { action: 'resume', at: '2026-11-20T14:20:00Z' });
  t = applyTimer(t, { action: 'stop', at: '2026-11-20T14:25:00Z' });
  assert.deepEqual([t.running, t.right_s, t.ended_at, t.last_side], [0, 540, '2026-11-20T14:25:00Z', 'right']);
  assert.equal(applyTimer(t, { action: 'stop', at: '2026-11-20T14:40:00Z' }), t);
});

test('restart after a Stop by mistake: nursing skips the gap, sleep runs on', () => {
  let t = ev({ client_id: 'nurse-0009', kind: 'nurse', running: 1, started_at: '2026-11-20T14:00:00Z', timer_side: 'left', timer_segment_at: '2026-11-20T14:00:00Z' });
  t = applyTimer(t, { action: 'switch', to: 'right', at: '2026-11-20T14:10:00Z' });
  t = applyTimer(t, { action: 'stop', at: '2026-11-20T14:15:00Z' });
  t = applyTimer(t, { action: 'restart', at: '2026-11-20T14:20:00Z' });
  assert.deepEqual([t.running, t.ended_at, t.timer_side, t.timer_segment_at], [1, null, 'right', '2026-11-20T14:20:00Z']);
  assert.equal(applyTimer(t, { action: 'restart', at: '2026-11-20T14:21:00Z' }), t, 'sent twice changes nothing');
  t = applyTimer(t, { action: 'stop', at: '2026-11-20T14:25:00Z' });
  assert.deepEqual([t.left_s, t.right_s], [600, 600], 'the five minutes between Stop and Restart are left out');

  let s = ev({ client_id: 'sleep-0009', kind: 'sleep', running: 1, started_at: '2026-11-20T13:00:00Z' });
  s = applyTimer(s, { action: 'stop', at: '2026-11-20T14:00:00Z' });
  s = applyTimer(s, { action: 'restart', at: '2026-11-20T14:05:00Z' });
  assert.deepEqual([s.running, s.ended_at, s.started_at], [1, null, '2026-11-20T13:00:00.000Z']);
  assert.equal(timerSeconds(s, Date.parse('2026-11-20T14:30:00Z')).total, 5400, 'sleep is one span from when they fell asleep');

  const bottle = ev({ client_id: 'bottle-0009', kind: 'bottle', started_at: '2026-11-20T14:00:00Z', amount_ml: 60 });
  assert.equal(applyTimer(bottle, { action: 'restart', at: '2026-11-20T14:05:00Z' }), bottle);
});

test('restart: only soon after, only the latest, and not over another timer', () => {
  const stopped = ev({ client_id: 'nurse-0010', kind: 'nurse', started_at: '2026-11-20T14:00:00Z', ended_at: '2026-11-20T14:20:00Z', start_side: 'left', last_side: 'left' });
  const at = (hm: string) => Date.parse(`2026-11-20T${hm}:00Z`);
  assert.equal(canRestart(stopped, [], at('14:49')), true);
  assert.equal(canRestart(stopped, [], at('14:51')), false, 'over 30 minutes after it stopped');
  const later = ev({ client_id: 'nurse-0011', kind: 'nurse', started_at: '2026-11-20T14:30:00Z', ended_at: '2026-11-20T14:35:00Z', start_side: 'right', last_side: 'right' });
  assert.equal(canRestart(stopped, [stopped, later], at('14:40')), false, 'a later feed came since');
  assert.equal(canRestart(later, [stopped, later], at('14:40')), true);
  const running = { ...later, client_id: 'nurse-0012', started_at: '2026-11-20T13:00:00Z', ended_at: null, running: 1 as const };
  assert.equal(canRestart(stopped, [running], at('14:40')), false, 'another nursing timer is going');
  const pump = ev({ client_id: 'pump-0010', kind: 'pump', started_at: '2026-11-20T14:00:00Z', ended_at: '2026-11-20T14:20:00Z', total_ml: 90, pump_unit: 'ml' });
  assert.equal(canRestart(pump, [], at('14:25')), false, 'pumping isn’t restarted');
});

test('the Today numbers', () => {
  const dayStart = Date.parse('2026-11-20T05:00:00Z'); // local midnight at UTC−5
  const events: LogEvent[] = [
    ev({ client_id: 'bottle-y001', kind: 'bottle', started_at: '2026-11-20T03:00:00Z', amount_ml: 90 }), // yesterday evening, local
    ev({ client_id: 'bottle-0011', kind: 'bottle', started_at: '2026-11-20T09:00:00Z', amount_ml: 118 }),
    ev({ client_id: 'bottle-0012', kind: 'bottle', started_at: '2026-11-20T12:30:00Z', ended_at: '2026-11-20T12:45:00Z', amount_ml: 133 }),
    { ...ev({ client_id: 'bottle-0013', kind: 'bottle', started_at: '2026-11-20T13:00:00Z', amount_ml: 60 }), deleted: 1 },
    ev({ client_id: 'pump-00011', kind: 'pump', started_at: '2026-11-20T08:00:00Z', left_ml: 60, right_ml: 70 }),
    ev({ client_id: 'pump-00012', kind: 'pump', started_at: '2026-11-20T11:00:00Z', left_ml: 50 }),
    ev({ client_id: 'diaper-011', kind: 'diaper', started_at: '2026-11-20T09:30:00Z', wet: 1, dirty: 1 }),
    ev({ client_id: 'diaper-012', kind: 'diaper', started_at: '2026-11-20T11:30:00Z', wet: 1 }),
    ev({ client_id: 'nurse-0011', kind: 'nurse', started_at: '2026-11-20T06:00:00Z', ended_at: '2026-11-20T06:20:00Z', left_s: 600, right_s: 300, last_side: 'right' }),
  ];
  const bags: StashBag[] = [
    validateBag({ client_id: 'bag-000001', pumped_at: '2026-11-19T10:00:00Z', amount_ml: 120, place: 'fridge' }, NOW),
    validateBag({ client_id: 'bag-000002', pumped_at: '2026-11-18T10:00:00Z', amount_ml: 150, place: 'freezer' }, NOW),
    { ...validateBag({ client_id: 'bag-000003', pumped_at: '2026-11-17T10:00:00Z', amount_ml: 90, place: 'fridge' }, NOW), used_at: 'x' },
  ];
  const s = summarize(events, bags, dayStart);
  assert.equal(s.lastFeedAt, '2026-11-20T12:30:00.000Z'); // when it started
  assert.equal(s.fedTodayMl, 251);
  assert.equal(s.bottlesToday, 2);
  assert.equal(s.pumpedTodayMl, 180);
  assert.deepEqual(s.lastPump, { ml: 50, at: '2026-11-20T11:00:00.000Z' });
  assert.deepEqual([s.wetToday, s.dirtyToday], [2, 1]);
  assert.equal(s.nextSide, 'right'); // started left (both sides), so right next
});

test('offline changes replay on top of the server, once', () => {
  const create: Op = { id: 'op1', type: 'create', event: ev({ client_id: 'bottle-0030', kind: 'bottle', started_at: '2026-11-20T14:00:00Z', amount_ml: 90 }) };
  const ops: Op[] = [create, { id: 'op2', type: 'update', cid: 'bottle-0030', patch: { amount_ml: 120 } }, { id: 'op3', type: 'delete', cid: 'bottle-0030' }, { id: 'op4', type: 'restore', cid: 'bottle-0030' }];
  const s = applyOps({ events: [], bags: [] }, ops);
  assert.equal(s.events.length, 1);
  assert.deepEqual([s.events[0].amount_ml, s.events[0].deleted], [120, 0]);
  // Once the create reached the server, replaying it again adds nothing.
  const again = applyOps({ events: [create.event], bags: [] }, [create]);
  assert.equal(again.events.length, 1);
  assert.deepEqual(opRequest(ops[1]), { method: 'PATCH', path: '/api/events/bottle-0030', body: { amount_ml: 120 } });
});

test('stool colours that need a call', () => {
  assert.equal(stoolFlag('mustard', 10), null);
  assert.equal(stoolFlag('black', 2), null);
  assert.match(stoolFlag('black', 10)!, /pediatrician/);
  assert.match(stoolFlag('red', 1)!, /pediatrician/);
  assert.match(stoolFlag('white', 1)!, /pediatrician/);
});

test('a both-sides pump can be one total; it counts like any other', () => {
  const e = validateEvent({ client_id: 'pump-total-01', kind: 'pump', started_at: '2026-11-20T12:00:00Z', total_ml: 90, pump_unit: 'ml' }, Date.parse('2026-11-21T00:00:00Z'));
  assert.deepEqual([e.left_ml, e.right_ml, e.total_ml, pumpMl(e)], [null, null, 90, 90]);
  // Measured sides win: a total sent alongside them is dropped.
  const s = validateEvent({ client_id: 'pump-split-01', kind: 'pump', started_at: '2026-11-20T12:00:00Z', left_ml: 40, right_ml: 50, total_ml: 90, pump_unit: 'ml' }, Date.parse('2026-11-21T00:00:00Z'));
  assert.deepEqual([s.total_ml, pumpMl(s)], [null, 90]);
});
