import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEvent } from '../shared/log.ts';
import { parseQuick, spoken, statusText } from '../shared/quick.ts';

const NOW = Date.parse('2026-11-20T20:00:00Z'); // 3 PM US Eastern
const ev = (o: Record<string, unknown>) => validateEvent({ tz_offset: -300, caregiver_id: 1, ...o }, NOW);

test('a bottle from Siri: number alone uses the default unit, or says its own', () => {
  assert.deepEqual(parseQuick({ what: 'bottle', amount: 3 }, 'oz').fields.amount_unit, 'oz');
  assert.equal(parseQuick({ what: 'bottle', amount: '3' }, 'oz').said, 'Logged a 3 oz bottle.');
  const ml = parseQuick({ what: 'Bottle', amount: '90 ml' }, 'oz');
  assert.deepEqual([ml.kind, ml.fields.amount_ml, ml.fields.amount_unit], ['bottle', 90, 'ml']);
  assert.equal(parseQuick({ what: 'bottle', amount: '2,5', unit: 'ounces' }, 'ml').said, 'Logged a 2.5 oz bottle.');
  assert.throws(() => parseQuick({ what: 'bottle', amount: 'lots' }, 'oz'), /How much/);
  assert.throws(() => parseQuick({ what: 'bottle', amount: 0 }, 'oz'), /How much/);
});

test('pumping goes in as one total (Both)', () => {
  const p = parseQuick({ what: 'pump', amount: 4 }, 'oz');
  assert.equal(p.kind, 'pump');
  assert.ok(Math.abs((p.fields.total_ml as number) - 118.29) < 0.01);
  assert.equal(p.said, 'Logged 4 oz pumped.');
});

test('diapers: wet, dirty, both, in Siri’s words', () => {
  assert.deepEqual(parseQuick({ what: 'diaper', diaper: 'Both' }, 'oz').fields, { wet: true, dirty: true });
  assert.deepEqual(parseQuick({ what: 'diaper', diaper: 'poop' }, 'oz').fields, { wet: false, dirty: true });
  assert.equal(parseQuick({ what: 'diaper' }, 'oz').said, 'Logged a wet diaper.');
  assert.throws(() => parseQuick({ what: 'nap' }, 'oz'), /bottle, pump or diaper/);
});

test('spoken spans', () => {
  assert.equal(spoken(125 * 60_000), '2 hours and 5 minutes');
  assert.equal(spoken(60 * 60_000), '1 hour');
  assert.equal(spoken(61 * 60_000), '1 hour and 1 minute');
  assert.equal(spoken(20_000), '0 minutes');
});

test('the status Siri reads, with today in Eastern time', () => {
  const events = [
    ev({ client_id: 'bottle-yday', kind: 'bottle', started_at: '2026-11-20T04:00:00Z', amount_ml: 60, amount_unit: 'oz' }), // 11 PM yesterday
    ev({ client_id: 'bottle-0001', kind: 'bottle', started_at: '2026-11-20T17:50:00Z', amount_ml: 88.72, amount_unit: 'oz' }),
    ev({ client_id: 'diaper-001', kind: 'diaper', started_at: '2026-11-20T18:00:00Z', wet: 1, dirty: 1 }),
    ev({ client_id: 'pump-00001', kind: 'pump', started_at: '2026-11-20T18:40:00Z', ended_at: '2026-11-20T19:00:00Z', total_ml: 118.3, pump_unit: 'oz' }),
  ];
  assert.equal(statusText(events, NOW, -300, { name: 'Ava', unit: 'oz' }),
    'Ava last ate 2 hours and 10 minutes ago, a 3 oz bottle. Today: 3 oz fed, 1 wet and 1 dirty diapers. Last pumped 1 hour and 20 minutes ago, 4 oz.');
  assert.equal(statusText([], NOW, -300, { name: 'Ava', unit: 'oz' }), 'No feeds logged for Ava yet. Today: 0 oz fed, 0 wet and 0 dirty diapers.');
});

test('the status says whether daily medicines were given today', () => {
  const vitD = { id: 1, name: 'Vitamin D', dose: '1 drop', schedule: 'daily' as const, active: 1, note: null, sort_order: 0, created_at: '2026-11-10 12:00:00' };
  const dose = { client_id: 'dose-00001', medicine_id: 1, given_at: '2026-11-20T14:10:00Z', tz_offset: -300, caregiver_id: 1, note: null, deleted: 0 };
  const ctx = { name: 'Ava', unit: 'oz' as const };
  assert.match(statusText([], NOW, -300, ctx, { meds: [vitD], doses: [dose] }), /Vitamin D given at 9:10 AM\.$/);
  assert.match(statusText([], NOW, -300, ctx, { meds: [vitD], doses: [] }), /Vitamin D not given yet today\.$/);
});
