import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, addMonths, averages, dailyTotals, dayOf, layoutDay, monthGrid, rangeFor, weekOf, weekday } from '../shared/calendar.ts';
import { validateEvent } from '../shared/log.ts';

const NOW = Date.parse('2026-11-25T12:00:00Z');
const BOS = -300; // New York in winter
let n = 0;
const ev = (o: Record<string, unknown>) => validateEvent({ client_id: `cal-test-${String(++n).padStart(4, '0')}`, tz_offset: BOS, ...o }, NOW);

test('an entry falls on its own local day', () => {
  // 02:30 UTC on the 21st is 9:30 p.m. on the 20th in New York.
  assert.equal(dayOf(ev({ kind: 'bottle', started_at: '2026-11-21T02:30:00Z', amount_ml: 90 })), '2026-11-20');
  // Logged in London (offset 0) it stays on the 21st.
  assert.equal(dayOf(ev({ kind: 'bottle', started_at: '2026-11-21T02:30:00Z', amount_ml: 90, tz_offset: 0 })), '2026-11-21');
});

test('weeks start on Sunday and months pad to whole weeks', () => {
  assert.equal(weekday('2026-11-20'), 5); // a Friday
  assert.deepEqual(weekOf('2026-11-20'), ['2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21']);
  const nov = monthGrid(2026, 11);
  assert.equal(nov[0][0], '2026-11-01'); // Nov 1 2026 is a Sunday
  assert.equal(nov.at(-1)!.at(-1), '2026-12-05');
  assert.equal(nov.length, 5);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2026-03-15', -3), '2025-12-15');
  const r = rangeFor('2026-11-20', '2026-11-20');
  assert.ok(r.from < '2026-11-20T05:00:00Z' && r.to > '2026-11-21T05:00:00Z');
});

test('daily totals by local day', () => {
  const events = [
    ev({ kind: 'bottle', started_at: '2026-11-20T14:00:00Z', amount_ml: 120 }),
    ev({ kind: 'bottle', started_at: '2026-11-21T02:30:00Z', amount_ml: 90 }), // still the 20th locally
    ev({ kind: 'pump', started_at: '2026-11-20T13:00:00Z', ended_at: '2026-11-20T13:15:00Z', left_ml: 60, right_ml: 70 }),
    ev({ kind: 'diaper', started_at: '2026-11-20T15:00:00Z', wet: 1, dirty: 1 }),
    ev({ kind: 'activity', started_at: '2026-11-20T16:00:00Z', ended_at: '2026-11-20T16:10:00Z', activity: 'bath' }),
    { ...ev({ kind: 'bottle', started_at: '2026-11-20T17:00:00Z', amount_ml: 60 }), deleted: 1 as const },
    ev({ kind: 'bottle', started_at: '2026-11-21T14:00:00Z', amount_ml: 100 }),
    ev({ kind: 'bottle', started_at: '2026-11-21T16:00:00Z', amount_ml: 60, formula: 1 }),
  ];
  const t = dailyTotals(events, ['2026-11-20', '2026-11-21', '2026-11-22']);
  assert.deepEqual(t.get('2026-11-20'), { fedMl: 210, bottles: 2, formulaMl: 0, nurses: 0, nurseSec: 0, nurseMl: 0, pumpedMl: 130, pumps: 1, diapers: 1, wet: 1, dirty: 1, activityMin: 10, sleepMin: 0, napMin: 0, nightMin: 0, naps: 0 });
  assert.equal(t.get('2026-11-21')!.fedMl, 160, 'formula counts toward Fed');
  assert.equal(t.get('2026-11-21')!.formulaMl, 60);
  const a = averages([...t.values()]);
  assert.equal(a.days, 2); // the empty 22nd doesn't count
  assert.equal(a.fedMl, 185); // (210 + 160) / 2
});

test('a day lays out blocks and marks, with overlaps side by side', () => {
  const events = [
    ev({ kind: 'pump', started_at: '2026-11-20T14:00:00Z', ended_at: '2026-11-20T14:20:00Z', left_ml: 60 }), // 9:00–9:20
    ev({ kind: 'bottle', started_at: '2026-11-20T14:10:00Z', amount_ml: 90 }), // 9:10, during the pump
    ev({ kind: 'diaper', started_at: '2026-11-20T16:00:00Z', wet: 1 }), // 11:00, on its own
    ev({ kind: 'activity', started_at: '2026-11-21T04:30:00Z', ended_at: '2026-11-21T05:30:00Z', activity: 'reading' }), // 11:30 p.m.–12:30 a.m.
  ];
  const p = layoutDay(events, '2026-11-20', NOW);
  const byKind = Object.fromEntries(p.map((x) => [x.ev.kind, x]));
  assert.deepEqual([byKind.pump.start, byKind.pump.end, byKind.pump.block, byKind.pump.lanes], [540, 560, true, 2]);
  assert.deepEqual([byKind.bottle.start, byKind.bottle.block, byKind.bottle.lane, byKind.bottle.lanes], [550, false, 1, 2]);
  assert.deepEqual([byKind.diaper.lane, byKind.diaper.lanes], [0, 1]);
  assert.deepEqual([byKind.activity.start, byKind.activity.end], [1410, 1440]); // runs past midnight: clipped
  const next = layoutDay(events, '2026-11-21', NOW);
  assert.deepEqual([next[0].start, next[0].end], [0, 30]); // and continues the next morning
});

test('entries drawn taller than they last go side by side when they would touch on screen', () => {
  const events = [
    ev({ kind: 'bottle', started_at: '2026-11-20T08:30:00Z', amount_ml: 90 }), // 3:30
    ev({ kind: 'diaper', started_at: '2026-11-20T08:54:00Z', wet: 1 }), // 3:54
  ];
  assert.deepEqual(layoutDay(events, '2026-11-20', NOW).map((p) => p.lanes), [1, 1]); // 15-minute rows: no clash
  assert.deepEqual(layoutDay(events, '2026-11-20', NOW, 41).map((p) => p.lanes), [2, 2]); // 30 px rows at 44 px/h: side by side
});
