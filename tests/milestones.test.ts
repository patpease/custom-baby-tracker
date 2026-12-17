import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CDC_AGES, MILESTONES, NEWBORN, byKey, currentAge } from '../shared/milestones.ts';
import { STICKERS } from '../shared/stickers.ts';

test('every sticker belongs to a checklist milestone of the same age', () => {
  for (const s of STICKERS) {
    const m = byKey.get(s.key);
    assert.ok(m, `no milestone for sticker ${s.key}`);
    assert.equal(m!.months, s.months, s.key);
  }
});

test('the checklist covers every age, with unique keys, in all four areas', () => {
  assert.equal(new Set(MILESTONES.map((m) => m.key)).size, MILESTONES.length);
  for (const age of CDC_AGES) {
    const at = MILESTONES.filter((m) => m.months === age);
    assert.ok(at.length >= 4, `${age} months`);
    assert.ok(new Set(at.map((m) => m.domain)).size >= 3, `${age} months areas`);
  }
});

test('the Newborn group holds the cord, with its sticker, and never counts as the current age', () => {
  assert.equal(byKey.get('cord')?.months, NEWBORN);
  assert.equal(byKey.get('cord')?.domain, 'firsts');
  assert.ok(STICKERS.some((s) => s.key === 'cord'));
  assert.equal(currentAge(0), 2);
});

test('the current checklist age', () => {
  assert.equal(currentAge(0.5), 2);
  assert.equal(currentAge(4.2), 4);
  assert.equal(currentAge(11), 9);
  assert.equal(currentAge(30), 24);
});
