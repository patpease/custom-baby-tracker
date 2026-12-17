import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atZ, curves, lmsAt, normalCdf, ordinal, percentile, zScore } from '../shared/who.ts';

const close = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('tables match WHO published medians, including between samples', () => {
  close(lmsAt('weight', 'girl', 0)[1], 3.2322, 1e-4);
  close(lmsAt('weight', 'girl', 365)[1], 8.9481, 0.01); // 12 months, interpolated
  close(lmsAt('length', 'girl', 183)[1], 65.7, 0.1); // about 6 months
  close(lmsAt('head', 'boy', 0)[1], 34.4618, 1e-4);
});

test('z-scores and percentiles', () => {
  const l = lmsAt('weight', 'girl', 0);
  close(zScore(3.2322, l), 0, 1e-9);
  close(atZ(zScore(4.1, l), l), 4.1, 1e-9);
  close(normalCdf(0), 0.5, 1e-7);
  close(normalCdf(1.96), 0.975, 1e-4);
  // WHO girls at birth: 97th percentile weight is 4.2 kg, 3rd is 2.4 kg.
  close(percentile('weight', 'girl', 0, 4.2), 97, 1);
  close(percentile('weight', 'girl', 0, 2.4), 3, 1);
  assert.equal(ordinal(52.4), '52nd');
  assert.equal(ordinal(3), '3rd');
  assert.equal(ordinal(11), '11th');
  assert.equal(ordinal(0.4), '<1st');
});

test('percentile curves rise with age and stay in order', () => {
  const c = curves('weight', 'girl', 180);
  assert.deepEqual(c.map((x) => x.p), [3, 15, 50, 85, 97]);
  for (const curve of c) assert.ok(curve.points.at(-1)!.value > curve.points[0].value);
  for (let i = 1; i < c.length; i++) assert.ok(c[i].points[10].value > c[i - 1].points[10].value);
  assert.equal(c[2].points.at(-1)!.day, 180);
});
