import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meanOver, niceScale, pumpSessions, rangeDays, series, sideSplit, windows } from '../shared/charts.ts';
import { validateEvent } from '../shared/log.ts';

const NOW = Date.parse('2026-11-25T12:00:00Z');
let n = 0;
const ev = (o: Record<string, unknown>) => validateEvent({ client_id: `chart-test-${String(++n).padStart(4, '0')}`, tz_offset: -300, ...o }, NOW);

test('ranges end today; "all" starts at the first entry', () => {
  assert.deepEqual(rangeDays('7', '2026-11-20', null), ['2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20']);
  assert.equal(rangeDays('30', '2026-11-20', null).length, 30);
  assert.equal(rangeDays('all', '2026-11-20', '2026-10-26').length, 26);
  assert.equal(rangeDays('all', '2026-11-20', '2024-01-01').length, 366);
});

test('daily means skip days with nothing of that kind', () => {
  const pts = series([
    ev({ kind: 'bottle', started_at: '2026-11-19T15:00:00Z', amount_ml: 100 }),
    ev({ kind: 'bottle', started_at: '2026-11-20T15:00:00Z', amount_ml: 200 }),
  ], ['2026-11-18', '2026-11-19', '2026-11-20']);
  assert.deepEqual(meanOver(pts, (t) => t.fedMl, (t) => t.bottles > 0), { mean: 150, days: 2 });
});

test('averages leave out today, which is still filling in', () => {
  const pts = series([
    ev({ kind: 'bottle', started_at: '2026-11-19T15:00:00Z', amount_ml: 600 }),
    ev({ kind: 'bottle', started_at: '2026-11-20T15:00:00Z', amount_ml: 500 }),
    ev({ kind: 'bottle', started_at: '2026-11-21T15:00:00Z', amount_ml: 90 }), // today, so far
  ], ['2026-11-19', '2026-11-20', '2026-11-21']);
  assert.deepEqual(meanOver(pts, (t) => t.fedMl, (t) => t.bottles > 0, '2026-11-21'), { mean: 550, days: 2 });
  // Only today so far: no average yet.
  assert.deepEqual(meanOver(pts.slice(2), (t) => t.fedMl, (t) => t.bottles > 0, '2026-11-21'), { mean: 0, days: 0 });
});

test('pumping by time of day and by side', () => {
  const at = (h: number, l: number, r: number) => ev({ kind: 'pump', started_at: new Date(Date.UTC(2026, 10, 20, h + 5)).toISOString(), ended_at: new Date(Date.UTC(2026, 10, 20, h + 5, 15)).toISOString(), left_ml: l, right_ml: r });
  const events = [at(4, 80, 90), at(4, 70, 80), at(5, 90, 100), at(13, 50, 40), at(14, 40, 50), at(14, 45, 45), at(22, 60, 0)];
  const s = pumpSessions(events, ['2026-11-20']);
  assert.equal(s.length, 7);
  assert.equal(s[0].minute, 240); // 4 a.m. local
  const w = windows(s);
  assert.deepEqual([w.best!.from, w.best!.to, w.best!.count], [3, 6, 3]);
  assert.equal(Math.round(w.best!.mean), 170);
  const split = sideSplit(s);
  assert.equal(split.sessions, 6); // the left-only session is left out
  assert.equal(Math.round(split.leftShare * 100), 48); // 375 of 780
});

test('axis scales land on round numbers', () => {
  assert.deepEqual(niceScale(27), { top: 30, step: 10 });
  assert.deepEqual(niceScale(4.6), { top: 6, step: 2 });
  assert.deepEqual(niceScale(950), { top: 1000, step: 250 });
  assert.deepEqual(niceScale(0), { top: 1, step: 0.25 });
});
