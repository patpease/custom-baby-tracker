import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROWTH_FIELDS, validateGrowth } from '../shared/growth.ts';

const TODAY = '2026-11-20';

test('a measurement needs at least one value, each with its unit', () => {
  const g = validateGrowth({ client_id: 'growth-001', measured_on: '2026-11-18', weight_g: 4200, weight_unit: 'lb', source: 'doctor', extra: 1 }, TODAY);
  assert.deepEqual([g.weight_g, g.length_mm, g.source], [4200, null, 'doctor']);
  assert.deepEqual(Object.keys(g).filter((k) => k !== 'client_id').sort(), [...GROWTH_FIELDS].sort());
  assert.throws(() => validateGrowth({ client_id: 'growth-002', measured_on: '2026-11-18' }, TODAY), /weight, length or head/);
  assert.throws(() => validateGrowth({ client_id: 'growth-003', measured_on: '2026-11-18', weight_g: 4200 }, TODAY), /unit/);
  assert.throws(() => validateGrowth({ client_id: 'growth-004', measured_on: '2026-11-21', head_mm: 360, head_unit: 'cm' }, TODAY), /future/);
  assert.throws(() => validateGrowth({ client_id: 'growth-005', measured_on: '2026-11-18', length_mm: 99999, length_unit: 'cm' }, TODAY), /length/);
});
