// The Huckleberry importer. Times are read in the phone's zone; US Eastern here.
process.env.TZ = 'America/New_York';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ImportError, amount, parseCsv, planHuckleberry } from '../shared/import.ts';

const HEAD = '"Type","Start","End","Duration","Start Condition","Start Location","End Condition","Notes","Logged By"';
const WHO = [{ id: 1, name: 'Mom', role: 'a' }, { id: 2, name: 'Dad', role: 'b' }];
const NOW = Date.parse('2026-11-21T00:00:00Z');
const plan = (...rows: string[]) => planHuckleberry([HEAD, ...rows].join('\n'), { caregiver: 2, caregivers: WHO, now: NOW });

test('CSV: quotes, doubled quotes, commas and newlines inside quotes, CRLF, BOM', () => {
  assert.deepEqual(parseCsv('﻿a,"b,c","d ""e"""\r\n"f\ng",,h\n'), [['a', 'b,c', 'd "e"'], ['f\ng', '', 'h']]);
});

test('amounts in ml or oz', () => {
  assert.deepEqual(amount('50ml'), { ml: 50, unit: 'ml' });
  assert.equal(Math.round(amount('2 oz')!.ml * 10) / 10, 59.1);
  assert.equal(amount('Breast Milk'), null);
});

test('a bottle of breast milk, at Eastern wall-clock time', () => {
  const p = plan('"Feed","2026-11-20 12:00",,,"Breast Milk","Bottle","50ml","Mom\'s colostrum ",');
  assert.equal(p.events.length, 1);
  const e = p.events[0];
  assert.equal(e.kind, 'bottle');
  assert.equal(e.started_at, '2026-11-20T17:00:00.000Z');
  assert.equal(e.tz_offset, -300);
  assert.equal(e.amount_ml, 50);
  assert.equal(e.amount_unit, 'ml');
  assert.equal(e.note, 'Mom\'s colostrum');
  assert.equal(e.caregiver_id, 2, 'untagged rows go to the importing phone');
});

test('a formula bottle comes in as formula; breast milk stays breast milk', () => {
  const p = plan('"Feed","2026-11-20 05:00",,,"Formula","Bottle","60ml",,', '"Feed","2026-11-20 08:00",,,"Breast Milk","Bottle","50ml",,');
  assert.deepEqual(p.events.map((e) => [e.amount_ml, e.formula, e.from_stash]), [[60, 1, 0], [50, 0, 0]]);
});

test('daylight saving time is honoured', () => {
  const p = plan('"Feed","2026-07-04 12:00",,,"Breast Milk","Bottle","50ml",,');
  assert.equal(p.events[0].started_at, '2026-07-04T16:00:00.000Z');
  assert.equal(p.events[0].tz_offset, -240);
});

test('a pump keeps its one total, and its duration', () => {
  const p = plan('"Pump","2026-11-17 15:30","2026-11-17 15:45","00:15","40ml",,,,');
  const e = p.events[0];
  assert.equal(e.kind, 'pump');
  assert.equal(e.total_ml, 40);
  assert.equal(e.left_ml, null);
  assert.equal(e.right_ml, null);
  assert.equal(e.ended_at, '2026-11-17T20:45:00.000Z');
});

test('diapers: wet, dirty, both, sizes, colour and consistency', () => {
  const p = plan(
    '"Diaper","2026-11-20 06:00",,"yellow","Runny",,"Both, pee:medium poo:medium",,',
    '"Diaper","2026-11-19 23:12",,,,,"Pee",,',
    '"Diaper","2026-11-17 19:50",,"green","Mucousy",,"Poo:medium",,',
    '"Diaper","2026-11-20 12:00",,,,,"Both",,',
  );
  const [mucus, pee, both, plainBoth] = p.events;
  assert.deepEqual([both.wet, both.dirty, both.colour, both.consistency, both.note], [1, 1, 'yellow', 'watery', 'Pee medium, poo medium']);
  assert.deepEqual([pee.wet, pee.dirty, pee.colour, pee.note], [1, 0, null, null]);
  assert.deepEqual([mucus.wet, mucus.dirty, mucus.colour, mucus.consistency, mucus.note], [0, 1, 'green', null, 'Poo medium · Mucousy']);
  assert.deepEqual([plainBoth.wet, plainBoth.dirty], [1, 1]);
});

test('skips what the app doesn’t track, and says why', () => {
  const p = plan(
    '"Sleep","2026-11-20 01:00","2026-11-20 03:00","02:00",,,,,',
    '"Feed","2026-11-20 05:00",,,"Soy milk","Bottle","60ml",,',
    '"Pump","2026-11-17 15:30","2026-11-17 15:45","00:15","0ml",,,"1 ml of colostrum ",',
    '"Feed","2026-11-22 05:00",,,"Breast Milk","Bottle","60ml",,',
  );
  assert.equal(p.events.length, 0);
  assert.deepEqual(p.skipped.map((s) => s.reason), [
    'Sleep entries aren’t imported',
    'Soy milk isn’t tracked yet',
    'No amount (note: “1 ml of colostrum”)',
    'The start time is in the future',
  ]);
});

test('ids are stable, so importing twice adds nothing new; identical rows stay separate', () => {
  const row = '"Feed","2026-11-19 23:30",,,"Breast Milk","Bottle","15ml",,';
  const a = plan(row, row);
  const b = plan(row, row);
  assert.equal(new Set(a.events.map((e) => e.client_id)).size, 2);
  assert.deepEqual(a.events.map((e) => e.client_id), b.events.map((e) => e.client_id));
  assert.match(a.events[0].client_id, /^hb-[0-9a-f]{16}$/);
});

test('Logged By picks the caregiver by name or role', () => {
  const p = plan('"Feed","2026-11-19 23:30",,,"Breast Milk","Bottle","15ml",,"Mom"');
  assert.equal(p.events[0].caregiver_id, 1);
});

test('not a Huckleberry file', () => {
  assert.throws(() => planHuckleberry('date,amount\n2026-11-20,5', { caregiver: 1, caregivers: WHO }), ImportError);
});
