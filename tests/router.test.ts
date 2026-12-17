import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, href, tabOf, TABS } from '../src/router.ts';
import { changedAreas } from '../shared/areas.ts';

test('parse maps hashes to tabs, defaulting to today', () => {
  assert.deepEqual(parse(''), { name: 'today' });
  assert.deepEqual(parse('#/reports'), { name: 'reports' });
  assert.deepEqual(parse('#/baby'), { name: 'baby' });
  assert.deepEqual(parse('#/unknown'), { name: 'today' });
});

test('href round-trips through parse', () => {
  for (const name of TABS) assert.deepEqual(parse(href({ name })), { name });
  assert.deepEqual(parse(href({ name: 'gallery' })), { name: 'gallery' });
  assert.deepEqual(parse(href({ name: 'siri' })), { name: 'siri' });
  assert.equal(tabOf({ name: 'siri' }), 'settings');
});

test('the picture book lives under Settings', () => {
  assert.deepEqual(parse('#/settings/art'), { name: 'gallery' });
  assert.deepEqual(parse(href({ name: 'siri' })), { name: 'siri' });
  assert.equal(tabOf({ name: 'siri' }), 'settings');
  assert.equal(tabOf({ name: 'gallery' }), 'settings');
});

test('change rows collapse to known areas in a fixed order', () => {
  assert.deepEqual(changedAreas([{ area: 'settings' }, { area: 'baby' }, { area: 'settings' }, { area: 'nope' }]), ['baby', 'settings']);
});
