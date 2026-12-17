import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ageText, daysBetween, monthsBetween } from '../shared/age.ts';

test('days and months between dates', () => {
  assert.equal(daysBetween('2026-10-30', '2026-11-20'), 21);
  assert.equal(daysBetween('2026-03-07', '2026-03-09'), 2); // across a daylight-saving change
  assert.equal(monthsBetween('2026-01-31', '2026-02-28'), 0);
  assert.equal(monthsBetween('2026-01-15', '2026-04-15'), 3);
  assert.equal(monthsBetween('2026-01-15', '2026-04-14'), 2);
});

test('age reads the way parents say it', () => {
  assert.equal(ageText('2026-11-20', '2026-11-20'), 'Born today');
  assert.equal(ageText('2026-11-19', '2026-11-20'), '1 day');
  assert.equal(ageText('2026-11-10', '2026-11-20'), '10 days');
  assert.equal(ageText('2026-11-06', '2026-11-20'), '2 weeks');
  assert.equal(ageText('2026-10-26', '2026-11-18'), '3 weeks, 2 days');
  assert.equal(ageText('2026-07-10', '2026-11-20'), '4 months');
  assert.equal(ageText('2025-09-10', '2026-11-20'), '14 months');
  assert.equal(ageText('2024-09-10', '2026-11-20'), '2 years, 2 months');
  assert.equal(ageText('2026-12-01', '2026-11-20'), null);
});
