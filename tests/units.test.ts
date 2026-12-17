import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLength, formatVolume, formatWeight, gramsToWeight, lengthToMm, LENGTH_DECIMALS, mlToVolume, mmToLength, trim,
  VOLUME_DECIMALS, volumeToMl, weightToGrams,
} from '../shared/units.ts';

test('volume converts both ways and reads back exactly as typed', () => {
  assert.equal(Math.round(volumeToMl(4, 'oz')), 118);
  for (const oz of [0.5, 1, 2.5, 3.75, 4.5, 8]) {
    assert.equal(Number(trim(mlToVolume(volumeToMl(oz, 'oz'), 'oz'), 2)), oz);
  }
  for (const ml of [30, 60, 125, 240]) assert.equal(trim(mlToVolume(volumeToMl(ml, 'ml'), 'ml'), VOLUME_DECIMALS.ml), String(ml));
  assert.equal(formatVolume(volumeToMl(4.5, 'oz'), 'oz'), '4.5 oz');
  assert.equal(formatVolume(volumeToMl(4.5, 'oz'), 'ml'), '133 ml');
});

test('weight in pounds and ounces round-trips', () => {
  const g = weightToGrams({ lb: 6, oz: 13.4 }, 'lb');
  assert.equal(Math.round(g), 3101);
  assert.deepEqual(gramsToWeight(g, 'lb'), { lb: 6, oz: 13.4 });
  assert.equal(formatWeight(g, 'lb'), '6 lb 13.4 oz');
  assert.equal(formatWeight(g, 'kg'), '3.1 kg');
  assert.deepEqual(gramsToWeight(weightToGrams({ kg: 3.45 }, 'kg'), 'kg'), { kg: 3.45 });
});

test('ounces never round up to 16', () => {
  // 7 lb 15.97 oz rounds to 8 lb 0 oz, not 7 lb 16 oz.
  assert.deepEqual(gramsToWeight(weightToGrams({ lb: 7, oz: 15.97 }, 'lb'), 'lb'), { lb: 8, oz: 0 });
});

test('length converts both ways and reads back as typed', () => {
  assert.equal(lengthToMm(20, 'in'), 508);
  assert.equal(lengthToMm(52, 'cm'), 520);
  for (const inches of [13.5, 19.75, 20.25, 21]) {
    assert.equal(trim(mmToLength(lengthToMm(inches, 'in'), 'in'), LENGTH_DECIMALS.in), String(inches));
  }
  assert.equal(formatLength(lengthToMm(20.5, 'in'), 'cm'), '52.1 cm');
  assert.equal(formatLength(lengthToMm(52, 'cm'), 'in'), '20.5 in');
});
