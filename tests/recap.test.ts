// The monthly recap: months from their birthday, and the numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEvent } from '../shared/log.ts';
import { buildRecap, dueRecap, readyMonths, recapPeriod, type RecapInput } from '../shared/recap.ts';

const NOW = Date.parse('2026-12-20T00:00:00Z');
let id = 0;
const ev = (o: Record<string, unknown>) => validateEvent({ client_id: `test-${String(++id).padStart(6, '0')}`, tz_offset: -300, caregiver_id: 1, ...o }, NOW);
const at = (day: string, hm = '15:00') => `${day}T${hm}:00Z`; // 10 AM US Eastern

test('months run from their birthday: Month 1 is Nov 12 to Dec 11, ready on Dec 12', () => {
  assert.deepEqual(recapPeriod('2026-11-12', 1), { n: 1, start: '2026-11-12', end: '2026-12-11' });
  assert.deepEqual(recapPeriod('2026-11-12', 2), { n: 2, start: '2026-12-12', end: '2027-01-11' });
  assert.equal(readyMonths('2026-11-12', '2026-12-11'), 0);
  assert.equal(readyMonths('2026-11-12', '2026-12-12'), 1);
  assert.equal(readyMonths('2026-11-12', '2027-02-20'), 3);
  assert.equal(readyMonths(null, '2027-02-20'), 0);
});

test('a birthday on the 31st: the month-birthday falls on the last day of shorter months', () => {
  assert.deepEqual(recapPeriod('2027-01-31', 1), { n: 1, start: '2027-01-31', end: '2027-02-27' });
  assert.deepEqual(recapPeriod('2027-01-31', 2), { n: 2, start: '2027-02-28', end: '2027-03-30' });
});

const base = (events: RecapInput['events'], more: Partial<RecapInput> = {}): RecapInput => ({
  birth: '2026-11-12', n: 1, events, growth: [], birthWeightG: 3000, birthLengthMm: 500, milestones: [],
  caregivers: [{ id: 1, role: 'a', name: 'Mom' }, { id: 2, role: 'b', name: 'Dad' }], feedTargetMl: 300, freezerMl: 450, ...more,
});

test('totals, the biggest days and caregiver vs caregiver', () => {
  const r = buildRecap(base([
    ev({ kind: 'bottle', started_at: at('2026-11-20'), amount_ml: 100 }),
    ev({ kind: 'bottle', started_at: at('2026-11-20', '18:00'), amount_ml: 100, caregiver_id: 2 }),
    ev({ kind: 'bottle', started_at: at('2026-11-21'), amount_ml: 150, caregiver_id: 2, formula: 1 }),
    ev({ kind: 'bottle', started_at: at('2026-11-21', '18:00'), amount_ml: 150, caregiver_id: 2 }),
    ev({ kind: 'diaper', started_at: at('2026-11-21'), wet: 1, caregiver_id: 2 }),
    ev({ kind: 'diaper', started_at: at('2026-11-22'), wet: 1, dirty: 1 }),
    ev({ kind: 'diaper', started_at: at('2026-11-22', '18:00'), dirty: 1, caregiver_id: 2 }),
    ev({ kind: 'pump', started_at: at('2026-11-22'), total_ml: 120, pump_unit: 'ml' }),
    ev({ kind: 'pump', started_at: at('2026-11-23'), total_ml: 90, pump_unit: 'ml' }),
    // Outside Month 1: before their birthday's month began, and on Dec 12 (Month 2).
    ev({ kind: 'bottle', started_at: at('2026-12-12'), amount_ml: 500 }),
    ev({ kind: 'diaper', started_at: '2026-12-12T04:30:00Z', wet: 1 }), // Dec 11, 11:30 PM US Eastern: still Month 1
  ]));
  assert.equal(r.days, 30);
  assert.deepEqual([r.fed.ml, r.fed.bottles, r.fed.perDayMl], [500, 4, 250]);
  assert.deepEqual([r.fed.targetMet, r.fed.targetDays], [1, 2], 'the 21st reached 300 ml; the 20th didn’t');
  assert.deepEqual(r.feedDay, { day: '2026-11-21', ml: 300, bottles: 2 }, 'a tie on bottles goes to the bigger day');
  assert.deepEqual(r.diapers, { total: 4, wet: 3, dirty: 2 });
  assert.deepEqual(r.diaperDay, { day: '2026-11-22', count: 2 });
  assert.deepEqual(r.team.diapers, { a: 2, b: 2 });
  assert.deepEqual(r.team.bottles, { a: 1, b: 3 });
  assert.deepEqual([r.pump.ml, r.pump.sessions, r.pump.bestDay, r.pump.freezerMl], [210, 2, { day: '2026-11-22', ml: 120 }, 450]);
});

test('a quiet month: no biggest days, and nothing divides by zero', () => {
  const r = buildRecap(base([]));
  assert.deepEqual([r.fed.ml, r.fed.perDayMl, r.feedDay, r.diaperDay, r.pump.bestDay, r.growth], [0, 0, null, null, null, null]);
});

test('growth: Month 1 starts from birth; later months from the last measurement before', () => {
  const growth = [
    { measured_on: '2026-11-25', weight_g: 3300, length_mm: null },
    { measured_on: '2026-12-10', weight_g: 3600, length_mm: 530 },
    { measured_on: '2027-01-05', weight_g: 4200, length_mm: null },
  ];
  assert.deepEqual(buildRecap(base([], { growth })).growth, { weightFromG: 3000, weightToG: 3600, lengthFromMm: 500, lengthToMm: 530 });
  assert.deepEqual(buildRecap(base([], { growth, n: 2 })).growth, { weightFromG: 3600, weightToG: 4200, lengthFromMm: null, lengthToMm: null });
});

test('milestones reached that month, in order, with stickers where they have one', () => {
  const r = buildRecap(base([], {
    milestones: [
      { key: 'smiles', achieved_on: '2026-12-09' },
      { key: 'cord', achieved_on: '2026-12-04' },
      { key: 'head-up', achieved_on: '2026-12-12' }, // Month 2
      { key: '2m-sounds', achieved_on: '2026-12-01' },
      { key: 'not-a-milestone', achieved_on: '2026-12-01' },
    ],
  }));
  assert.deepEqual(r.milestones.map((m) => [m.key, m.sticker]), [['2m-sounds', false], ['cord', true], ['smiles', true]]);
});

test('the recap push comes on their month-birthday from 9 AM, once', () => {
  const tz = -300; // Eastern
  const at = (s: string) => Date.parse(s); // UTC
  const on = { recap_alert: 1, sent_recap: null };
  // Born Oct 26: Month 1’s recap is ready on Nov 26.
  assert.equal(dueRecap(on, '2026-10-26', at('2026-11-26T13:59:00Z'), tz, 'Ava'), null, 'before 9 AM');
  const due = dueRecap(on, '2026-10-26', at('2026-11-26T14:00:00Z'), tz, 'Ava');
  assert.equal(due?.marker, 'month-1');
  assert.equal(due?.msg.url, '/#/reports?recap=1');
  assert.match(due!.msg.title, /Month 1 recap is ready/);
  assert.equal(dueRecap({ recap_alert: 1, sent_recap: 'month-1' }, '2026-10-26', at('2026-11-26T20:00:00Z'), tz, 'Ava'), null, 'only once');
  assert.equal(dueRecap(on, '2026-10-26', at('2026-11-27T14:00:00Z'), tz, 'Ava'), null, 'not the day after');
  assert.equal(dueRecap(on, '2026-10-26', at('2026-11-27T03:00:00Z'), tz, 'Ava')?.marker, 'month-1', '10 PM local is still their month-birthday');
  assert.equal(dueRecap({ recap_alert: 0, sent_recap: null }, '2026-10-26', at('2026-11-26T15:00:00Z'), tz, 'Ava'), null, 'off');
  assert.equal(dueRecap(on, null, at('2026-11-26T15:00:00Z'), tz, 'Ava'), null, 'no birthday');
  assert.equal(dueRecap(on, '2026-10-26', at('2026-12-26T14:30:00Z'), tz, 'Ava')?.marker, 'month-2');
});
