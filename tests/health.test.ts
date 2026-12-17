import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adherence, dosesOn, dueMedReminder, lastDose, matchMedicine, nextDue, pendingToday, planLabel, planOf, sentKeys, slotsOn, validateDose, validateMedicine, type Dose, type Medicine } from '../shared/health.ts';

const TZ = -300; // US Eastern in winter
const base = { active: 1, note: null, sort_order: 0, created_at: '2026-11-10 12:00:00' };
const vitD: Medicine = { ...base, id: 1, name: 'Vitamin D', dose: '1 drop', schedule: 'daily', times: '09:00', every_hours: null };
const twice: Medicine = { ...base, id: 3, name: 'Amoxicillin', dose: '2.5 ml', schedule: 'daily', times: '08:00,20:00', every_hours: null };
const sixHourly: Medicine = { ...base, id: 4, name: 'Tylenol', dose: '1.25 ml', schedule: 'daily', times: null, every_hours: 6 };
const asNeeded: Medicine = { ...base, id: 2, name: 'Gas drops', dose: '0.3 ml', schedule: 'as_needed', times: null, every_hours: null };
const dose = (id: string, at: string, med = 1, deleted = 0): Dose => ({ client_id: id, medicine_id: med, given_at: at, tz_offset: TZ, caregiver_id: 1, note: null, deleted });
const local = (day: string, hm: string) => Date.parse(`${day}T${hm}:00-05:00`);

test('medicines: set times, every N hours, or as needed', () => {
  assert.deepEqual(validateMedicine({ name: ' Vitamin D ', dose: '1 drop', plan: 'times', times: ['9:00'] }),
    { name: 'Vitamin D', dose: '1 drop', schedule: 'daily', times: '09:00', every_hours: null, active: 1, note: null });
  assert.equal(validateMedicine({ name: 'Amox', plan: 'times', times: ['20:00', '08:00', '08:00'] }).times, '08:00,20:00');
  assert.deepEqual(validateMedicine({ name: 'Tylenol', plan: 'every', every_hours: 6 }).every_hours, 6);
  assert.equal(validateMedicine({ name: 'Gas drops', plan: 'as_needed', active: false }).schedule, 'as_needed');
  assert.throws(() => validateMedicine({ name: '  ' }), /name/);
  assert.throws(() => validateMedicine({ name: 'X', plan: 'times', times: ['25:00'] }), /time of day/);
  assert.throws(() => validateMedicine({ name: 'X', plan: 'every', every_hours: 0 }), /hours apart/);
  assert.deepEqual(planOf(twice), { type: 'times', minutes: [480, 1200] });
  assert.deepEqual([planLabel(vitD), planLabel(twice), planLabel(sixHourly), planLabel(asNeeded)], ['9 AM daily', '8 AM and 8 PM', 'Every 6 hours', 'As needed']);
  const now = Date.parse('2026-11-22T15:00:00Z');
  assert.throws(() => validateDose({ client_id: 'dose-00002', medicine_id: 1, given_at: '2026-11-22T16:00:00Z' }, now), /future/);
});

test('each dose counts for the nearest time not yet given', () => {
  const doses = [dose('dose-am001', new Date(local('2026-11-22', '08:40')).toISOString(), 3)];
  const s = slotsOn(twice, doses, '2026-11-22', TZ);
  assert.deepEqual(s.map((x) => [x.minute, x.dose?.client_id ?? null]), [[480, 'dose-am001'], [1200, null]]);
  // A second dose at 9 AM goes to the 8 PM slot (the only one left).
  const two = slotsOn(twice, [...doses, dose('dose-am002', new Date(local('2026-11-22', '09:00')).toISOString(), 3)], '2026-11-22', TZ);
  assert.equal(two.every((x) => x.dose), true);
  assert.deepEqual(pendingToday([vitD, twice, sixHourly], doses, '2026-11-22', TZ).map((m) => m.name), ['Vitamin D', 'Amoxicillin']);
});

test('a dose counts on its own local day; deleted ones don’t count', () => {
  const late = dose('dose-late1', '2026-11-22T04:30:00Z'); // 11:30 PM on the 21st US Eastern
  assert.equal(dosesOn([late], 1, '2026-11-21').length, 1);
  assert.equal(lastDose([late, dose('dose-del01', '2026-11-22T14:00:00Z', 1, 1)], 1)?.client_id, 'dose-late1');
});

test('every N hours: next due from the last dose', () => {
  assert.equal(nextDue(sixHourly, []), null);
  assert.equal(nextDue(sixHourly, [dose('dose-t0001', '2026-11-22T14:00:00Z', 4)]), Date.parse('2026-11-22T20:00:00Z'));
});

test('adherence: doses given out of doses due since it was added', () => {
  const doses = [dose('dose-a0001', '2026-11-20T14:00:00Z'), dose('dose-a0002', '2026-11-21T14:00:00Z'), dose('dose-a0003', '2026-11-21T20:00:00Z')];
  assert.deepEqual(adherence(doses, vitD, '2026-11-22', TZ), { given: 2, due: 13, days: 13 }, 'an extra dose on a day doesn’t count twice');
  assert.deepEqual(adherence([], twice, '2026-11-22', TZ).due, 26);
});

test('reminders: at each dose time, a follow-up an hour later, once each', () => {
  const p = { med_alert: 1, sent_med: null };
  const day = '2026-11-22';
  assert.equal(dueMedReminder(p, [twice], [], local(day, '07:55'), TZ, 'Ava'), null, 'too early');
  const at = dueMedReminder(p, [twice], [], local(day, '08:02'), TZ, 'Ava')!;
  assert.equal(at.msg.title, 'Amoxicillin due');
  assert.equal(at.msg.body, 'Time for Ava’s Amoxicillin (2.5 ml).');
  assert.equal(dueMedReminder({ med_alert: 1, sent_med: at.marker }, [twice], [], local(day, '08:30'), TZ, 'Ava'), null, 'once');
  const late = dueMedReminder({ med_alert: 1, sent_med: at.marker }, [twice], [], local(day, '09:05'), TZ, 'Ava')!;
  assert.equal(late.msg.title, 'Amoxicillin still not given');
  assert.equal(late.msg.body, 'Ava’s Amoxicillin (2.5 ml) was due at 8 AM and hasn’t been given yet.');
  assert.equal(sentKeys(late.marker).length, 2);
  // Given: no reminders; 4 hours late: no more.
  assert.equal(dueMedReminder(p, [twice], [dose('dose-b0001', new Date(local(day, '08:10')).toISOString(), 3)], local(day, '09:05'), TZ, 'Ava'), null);
  assert.equal(dueMedReminder(p, [vitD], [], local(day, '13:30'), TZ, 'Ava'), null);
  // The 8 PM dose gets its own.
  assert.equal(dueMedReminder({ med_alert: 1, sent_med: late.marker }, [twice], [], local(day, '20:01'), TZ, 'Ava')!.msg.title, 'Amoxicillin due');
  assert.equal(dueMedReminder({ med_alert: 0, sent_med: null }, [twice], [], local(day, '20:01'), TZ, 'Ava'), null, 'turned off');
  assert.equal(dueMedReminder(p, [asNeeded], [], local(day, '20:01'), TZ, 'Ava'), null, 'as needed: no reminders');
  assert.equal(sentKeys('2026-11-22:morning').length, 0, 'the old marker format is ignored');
});

test('reminders for every-N-hours medicines follow the last dose', () => {
  const doses = [dose('dose-t0001', new Date(local('2026-11-22', '08:00')).toISOString(), 4)];
  assert.equal(dueMedReminder({ med_alert: 1, sent_med: null }, [sixHourly], doses, local('2026-11-22', '13:55'), TZ, 'Ava'), null);
  assert.equal(dueMedReminder({ med_alert: 1, sent_med: null }, [sixHourly], doses, local('2026-11-22', '14:00'), TZ, 'Ava')!.msg.title, 'Tylenol due');
});

test('Siri finds the medicine by name, or the only active daily one', () => {
  assert.equal(matchMedicine([vitD, asNeeded], 'gas drops')?.id, 2);
  assert.equal(matchMedicine([vitD, asNeeded], 'the vitamin d')?.id, 1);
  assert.equal(matchMedicine([vitD, asNeeded], '')?.id, 1);
  assert.equal(matchMedicine([{ ...vitD, active: 0 }, asNeeded], ''), null);
});
