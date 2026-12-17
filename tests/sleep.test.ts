import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyTimer, validateEvent, type LogEvent } from '../shared/log.ts';
import { sleepBetween, sleepNow, sleepTypeAt } from '../shared/sleep.ts';
import { dailyTotals } from '../shared/calendar.ts';
import { sleepWord, statusText } from '../shared/quick.ts';

const NOW = Date.parse('2026-12-04T15:00:00Z'); // 10 AM in New York
const NY = -300;
const sleep = (cid: string, start: string, end: string | null, o: Record<string, unknown> = {}) =>
  validateEvent({ client_id: cid, kind: 'sleep', started_at: start, ended_at: end, running: end ? 0 : 1, tz_offset: NY, caregiver_id: 1, ...o }, NOW);

test('nap or night follows the local start time and the night hours', () => {
  assert.equal(sleepTypeAt('2026-12-04T00:30:00Z', NY), 'night'); // 7:30 PM
  assert.equal(sleepTypeAt('2026-12-04T11:59:00Z', NY), 'night'); // 6:59 AM
  assert.equal(sleepTypeAt('2026-12-04T12:00:00Z', NY), 'nap'); // 7:00 AM
  assert.equal(sleepTypeAt('2026-12-04T23:59:00Z', NY), 'nap'); // 6:59 PM
  // Hours that don't cross midnight work too.
  assert.equal(sleepTypeAt('2026-12-04T05:00:00Z', NY, { start: 0, end: 6 }), 'night'); // midnight
  assert.equal(sleepTypeAt('2026-12-04T12:00:00Z', NY, { start: 0, end: 6 }), 'nap');
});

test('a sleep entry: type from the start unless picked, where kept, other kinds’ fields dropped', () => {
  const s = sleep('sleep-0001', '2026-12-04T01:00:00Z', '2026-12-04T05:00:00Z', { sleep_where: 'bassinet', amount_ml: 90 });
  assert.equal(s.sleep_type, 'night');
  assert.equal(s.sleep_where, 'bassinet');
  assert.equal(s.amount_ml, null);
  const picked = sleep('sleep-0002', '2026-12-04T01:00:00Z', '2026-12-04T02:00:00Z', { sleep_type: 'nap', sleep_where: 'swing' });
  assert.equal(picked.sleep_type, 'nap');
  assert.equal(picked.sleep_where, null); // not one of the places (no swing)
  assert.throws(() => sleep('sleep-0003', '2026-12-03T14:00:00Z', '2026-12-04T07:00:00Z'), /16 hours/);
  // Other kinds never carry sleep fields.
  const b = validateEvent({ client_id: 'bottle-001', kind: 'bottle', started_at: '2026-12-04T14:00:00Z', amount_ml: 90, sleep_type: 'nap', tz_offset: NY }, NOW);
  assert.equal(b.sleep_type, null);
});

test('a sleep timer runs until "woke up"', () => {
  const s = sleep('sleep-0004', '2026-12-04T13:00:00Z', null);
  assert.equal(s.running, 1);
  assert.equal(sleepNow([s], NOW).asleep?.client_id, 'sleep-0004');
  const done = applyTimer(s, { action: 'stop', at: '2026-12-04T14:30:00Z' });
  assert.equal(done.running, 0);
  assert.equal(done.ended_at, '2026-12-04T14:30:00Z');
  const now = sleepNow([done], NOW);
  assert.equal(now.asleep, null);
  assert.equal(now.awakeSince, '2026-12-04T14:30:00Z');
  assert.deepEqual(sleepNow([], NOW), { asleep: null, awakeSince: null });
});

test('sleep in a window clips at its edges, counts naps where they start, and runs to now', () => {
  const night = sleep('sleep-0005', '2026-12-04T02:00:00Z', '2026-12-04T09:00:00Z'); // 9 PM – 4 AM
  const nap = sleep('sleep-0006', '2026-12-04T13:00:00Z', '2026-12-04T14:00:00Z');
  const now = sleep('sleep-0007', '2026-12-04T14:30:00Z', null, { sleep_type: 'nap' });
  const from = Date.parse('2026-12-04T05:00:00Z'); // midnight in New York
  const t = sleepBetween([night, nap, now], from, from + 86_400_000, NOW);
  assert.equal(t.nightMin, 240); // midnight to 4 AM
  assert.equal(t.napMin, 60 + 30); // the nap, and the running one so far
  assert.equal(t.min, 330);
  assert.equal(t.naps, 2);
  assert.equal(t.longestMin, 420); // the whole night, which ended today
});

test('daily totals split a night across midnight', () => {
  const night = sleep('sleep-0008', '2026-12-03T02:00:00Z', '2026-12-03T11:00:00Z'); // Dec 2, 9 PM – Dec 3, 6 AM
  const nap = sleep('sleep-0009', '2026-12-03T18:00:00Z', '2026-12-03T19:30:00Z'); // Dec 3, 1 PM
  const deleted = { ...sleep('sleep-0010', '2026-12-03T15:00:00Z', '2026-12-03T16:00:00Z'), deleted: 1 } as LogEvent;
  const totals = dailyTotals([night, nap, deleted], ['2026-12-02', '2026-12-03']);
  assert.equal(totals.get('2026-12-02')!.nightMin, 180);
  assert.equal(totals.get('2026-12-03')!.nightMin, 360);
  assert.equal(totals.get('2026-12-03')!.napMin, 90);
  assert.equal(totals.get('2026-12-03')!.naps, 1);
  assert.equal(totals.get('2026-12-03')!.sleepMin, 450);
  assert.equal(totals.get('2026-12-02')!.naps, 0);
});

test('Siri: sleep words, and asleep or awake in the status', () => {
  assert.equal(sleepWord('Asleep'), 'asleep');
  assert.equal(sleepWord('woke up'), 'woke');
  assert.equal(sleepWord('bottle'), null);
  const asleep = sleep('sleep-0011', '2026-12-04T14:00:00Z', null);
  assert.match(statusText([asleep], NOW, NY, { name: 'Ava', unit: 'oz' }), /Ava has been asleep for 1 hour\./);
  const woke = applyTimer(asleep, { action: 'stop', at: '2026-12-04T14:40:00Z' });
  assert.match(statusText([woke], NOW, NY, { name: 'Ava', unit: 'oz' }), /Awake for 20 minutes\./);
});
