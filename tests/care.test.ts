import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueBy, dueOn, feverAdvice, fToC, nextVisitAlert, showTemp, validateTemp, validateVaccineDose, validateVisit, vaccinePlan, wellPlan, windowLabel, type Visit, type VaccineDose } from '../shared/care.ts';

const BIRTH = '2026-11-12';
const NOW = Date.parse('2026-11-28T15:00:00Z');

test('temperatures: stored in °C, checked, with symptoms', () => {
  const t = validateTemp({ client_id: 'temp-00001', taken_at: '2026-11-28T14:00:00Z', temp_c: fToC(100.4), temp_unit: 'F', method: 'rectal', symptoms: 'fussy,made-up,cough' }, NOW);
  assert.equal(showTemp(t.temp_c, 'F'), '100.4°F');
  assert.equal(t.symptoms, 'fussy,cough');
  assert.throws(() => validateTemp({ client_id: 'temp-00002', taken_at: '2026-11-28T14:00:00Z', temp_c: fToC(10) }, NOW), /doesn’t look right/);
  assert.throws(() => validateTemp({ client_id: 'temp-00003', taken_at: '2026-11-28T14:00:00Z' }, NOW), /Add the temperature/);
});

test('fever advice by age and method (AAP)', () => {
  const r = (f: number, method = 'rectal', symptoms: string | null = null) => ({ temp_c: fToC(f), method: method as any, symptoms });
  assert.equal(feverAdvice(r(100.4), 13).level, 'call-now', 'under 3 months: any fever');
  assert.equal(feverAdvice(r(100.3), 13).level, 'ok');
  assert.equal(feverAdvice(r(99.0, 'armpit'), 13).level, 'call-now', 'armpit fever starts at 99°F');
  assert.equal(feverAdvice(r(98.8, 'armpit'), 13).tip, 'Under 3 months, a rectal reading is the most accurate.');
  assert.equal(feverAdvice(r(101), 120).level, 'fever', 'over 3 months: fever, call if worried');
  assert.equal(feverAdvice(r(98.6, 'rectal', 'trouble-breathing'), 200).level, 'call-now');
});

test('well visits: due dates from their birthday', () => {
  assert.equal(dueOn(BIRTH, { months: 0, days: 4 }), '2026-11-16');
  assert.equal(dueOn(BIRTH, { months: 1 }), '2026-12-12');
  assert.equal(dueOn('2026-01-31', { months: 1 }), '2026-02-28');
  const booked: Visit = validateVisit({ client_id: 'visit-0001', kind: 'well', well_key: '1m', visit_on: '2026-12-12', visit_time: '09:30', questions: 'Gas?' });
  const plan = wellPlan(BIRTH, [booked], '2026-11-25');
  assert.deepEqual(plan.slice(0, 3).map((x) => [x.w.key, x.state]), [['3-5d', 'missed'], ['1m', 'booked'], ['2m', 'upcoming']]);
  assert.equal(nextVisitAlert(BIRTH, [], '2026-12-06')?.kind, 'due');
  assert.equal(nextVisitAlert(BIRTH, [booked], '2026-12-06')?.kind, 'booked');
  assert.equal(nextVisitAlert(BIRTH, [], '2026-11-25'), null);
  assert.throws(() => validateVisit({ client_id: 'visit-0002', visit_on: 'soon' }), /date/);
  assert.equal(validateVisit({ client_id: 'visit-0003', kind: 'well', well_key: '18m', visit_on: '2028-05-15', screenings: [{ key: 'autism', result: 'ok' }] }).screenings, '[{"key":"autism","result":"ok","note":null}]');
});

test('vaccines: given, due, late and upcoming by age', () => {
  const given: VaccineDose[] = [validateVaccineDose({ client_id: 'vax-000001', vaccine: 'hepb', dose_no: 1, given_on: '2026-11-12' })];
  const now = vaccinePlan(BIRTH, given, '2026-11-25');
  const hepb = now.filter((x) => x.def.key === 'hepb').map((x) => x.state);
  assert.deepEqual(hepb, ['given', 'upcoming', 'upcoming']);
  assert.equal(now.find((x) => x.def.key === 'rsv')!.state, 'due');
  assert.deepEqual(dueBy(BIRTH, given, '2027-01-12').map((x) => `${x.def.key}${x.n}`).sort(), ['dtap1', 'hepb2', 'hib1', 'ipv1', 'pcv1', 'rsv1', 'rv1'].sort());
  assert.equal(vaccinePlan(BIRTH, [], '2027-04-28').find((x) => x.def.key === 'hepb' && x.n === 1)!.state, 'late');
  assert.throws(() => validateVaccineDose({ client_id: 'vax-000002', vaccine: 'nope', given_on: '2026-11-12' }), /Pick a vaccine/);
  assert.throws(() => validateVaccineDose({ client_id: 'vax-000003', vaccine: 'hepb', given_on: '2026-12-15' }, '2026-11-28'), /future/);
  assert.deepEqual([windowLabel({ from: 0, to: 0 }), windowLabel({ from: 2, to: 2 }), windowLabel({ from: 12, to: 15 }), windowLabel({ from: 48, to: 72 }), windowLabel({ from: 0, to: 8 })],
    ['Birth', '2 months', '12–15 months', '4–6 years', 'Birth–8 months']);
});
