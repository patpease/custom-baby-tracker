import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BABY_FIELDS, validateBaby, ValidationError } from '../shared/baby.ts';

test('a full profile is accepted and only writable fields come back', () => {
  const b = validateBaby({
    name: ' Ava ', sex: 'girl', birth_date: '2026-03-14', birth_time: '08:30',
    birth_weight_g: 3101.4, birth_weight_unit: 'lb', birth_length_mm: 495.3, birth_length_unit: 'in',
    birth_head_mm: 345, birth_head_unit: 'cm', id: 9, updated_at: 'x',
  });
  assert.equal(b.name, 'Ava');
  assert.deepEqual(Object.keys(b).sort(), [...BABY_FIELDS].sort());
});

test('a measurement drops its unit when it is empty', () => {
  const b = validateBaby({ name: 'Ava', birth_weight_g: null, birth_weight_unit: 'kg' });
  assert.equal(b.birth_weight_g, null);
  assert.equal(b.birth_weight_unit, null);
});

test('bad input is refused with a readable reason', () => {
  assert.throws(() => validateBaby({ name: '' }), ValidationError);
  assert.throws(() => validateBaby({ name: 'C', birth_date: '2026-02-30' }), /birth date/);
  assert.throws(() => validateBaby({ name: 'C', birth_time: '25:00' }), /birth time/);
  assert.throws(() => validateBaby({ name: 'C', birth_weight_g: 3400 }), /unit/);
  assert.throws(() => validateBaby({ name: 'C', birth_weight_g: -1, birth_weight_unit: 'lb' }), /weight/);
  assert.throws(() => validateBaby({ name: 'C', birth_length_mm: 500, birth_length_unit: 'ft' }), /unit/);
});
