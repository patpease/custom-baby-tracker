import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pronounsOf, say, singular } from '../shared/pronouns.ts';

test('pronouns come from the profile, else from sex', () => {
  assert.equal(pronounsOf({ pronouns: 'they', sex: 'girl' }), 'they');
  assert.equal(pronounsOf({ pronouns: null, sex: 'girl' }), 'she');
  assert.equal(pronounsOf({ sex: 'boy' }), 'he');
  assert.equal(pronounsOf(null), 'they');
});

test('verbs agree', () => {
  assert.equal(singular('seem'), 'seems');
  assert.equal(singular('are'), 'is');
  assert.equal(singular('reach'), 'reaches');
  assert.equal(singular('cry'), 'cries');
  assert.equal(singular('don’t'), 'doesn’t');
});

test('say fills tokens for each set of pronouns', () => {
  const t = 'Call if {they seem} very ill; lay {them} in {their} crib. {They’re} fine by {themself}.';
  assert.equal(say(t, 'she'), 'Call if she seems very ill; lay her in her crib. She’s fine by herself.');
  assert.equal(say(t, 'he'), 'Call if he seems very ill; lay him in his crib. He’s fine by himself.');
  assert.equal(say(t, 'they'), 'Call if they seem very ill; lay them in their crib. They’re fine by themself.');
});

test('say fills the name', () => {
  assert.equal(say('Add {name’s} birth date', 'she', 'Ava'), 'Add Ava’s birth date');
  assert.equal(say('{Name} is asleep', 'they', ''), 'Your baby is asleep');
  assert.equal(say('{unknown} stays', 'he'), '{unknown} stays');
});
