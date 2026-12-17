import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEvent } from '../shared/log.ts';
import { dueReminders, spanText, wallClock, type ReminderPrefs } from '../shared/reminders.ts';

const NOW = Date.parse('2026-11-20T20:00:00Z'); // 3:00 PM US Eastern
const ev = (o: Record<string, unknown>) => validateEvent({ tz_offset: -300, caregiver_id: 1, ...o }, NOW);
const ctx = { name: 'Ava', unit: 'oz' as const };
const prefs = (o: Partial<ReminderPrefs> = {}): ReminderPrefs => ({ feed_minutes: 180, pump_minutes: 180, timer_alert: 1, sent_feed: null, sent_pump: null, sent_timer: null, ...o });
const bottle = (id: string, at: string, ml = 88.7) => ev({ client_id: id, kind: 'bottle', started_at: at, amount_ml: ml, amount_unit: 'oz' });

test('spans and wall-clock times', () => {
  assert.equal(spanText(125 * 60_000), '2 h 5 m');
  assert.equal(spanText(180 * 60_000), '3 h');
  assert.equal(spanText(40 * 60_000), '40 m');
  assert.equal(wallClock('2026-11-20T17:05:00Z', -300), '12:05 PM');
  assert.equal(wallClock('2026-11-20T05:30:00Z', -300), '12:30 AM');
});

test('a feed reminder comes once the interval passes, from the start of the last feed', () => {
  const early = dueReminders(prefs({ pump_minutes: null }), [bottle('bottle-old1', '2026-11-20T15:00:00Z'), bottle('bottle-new1', '2026-11-20T18:00:00Z')], NOW, ctx);
  assert.deepEqual(early, [], 'only 2 h since the last one');
  const due = dueReminders(prefs({ pump_minutes: null }), [bottle('bottle-new1', '2026-11-20T16:55:00Z')], NOW, ctx);
  assert.equal(due.length, 1);
  assert.equal(due[0].marker, 'bottle-new1');
  assert.equal(due[0].msg.body, 'Ava last ate 3 h 5 m ago (a 3 oz bottle at 11:55 AM).');
});

test('once per feed, and not while they’re feeding', () => {
  const evs = [bottle('bottle-new1', '2026-11-20T16:00:00Z')];
  assert.deepEqual(dueReminders(prefs({ pump_minutes: null, sent_feed: 'bottle-new1' }), evs, NOW, ctx), []);
  const nursing = ev({ client_id: 'nurse-now1', kind: 'nurse', started_at: '2026-11-20T19:50:00Z', running: 1, timer_side: 'left' });
  assert.deepEqual(dueReminders(prefs({ pump_minutes: null, timer_alert: 0 }), [...evs, nursing], NOW, ctx), []);
});

test('deleted entries don’t count', () => {
  const del = { ...bottle('bottle-del1', '2026-11-20T19:00:00Z'), deleted: 1 as const };
  const due = dueReminders(prefs({ pump_minutes: null }), [bottle('bottle-new1', '2026-11-20T16:00:00Z'), del], NOW, ctx);
  assert.equal(due[0]?.marker, 'bottle-new1');
});

test('pump reminder counts from the start of the last session', () => {
  const p = ev({ client_id: 'pump-0001', kind: 'pump', started_at: '2026-11-20T16:40:00Z', ended_at: '2026-11-20T17:00:00Z', total_ml: 120, pump_unit: 'ml' });
  const due = dueReminders(prefs({ feed_minutes: null }), [p], NOW, ctx);
  assert.equal(due[0].kind, 'pump');
  assert.equal(due[0].msg.body, 'Last pumped 3 h 20 m ago (4.1 oz at 11:40 AM).');
  assert.deepEqual(dueReminders(prefs({ feed_minutes: null, pump_minutes: 240 }), [p], NOW, ctx), []);
});

test('a timer left running an hour gets one nudge', () => {
  const t = ev({ client_id: 'pump-run1', kind: 'pump', started_at: '2026-11-20T18:45:00Z', running: 1 });
  const due = dueReminders(prefs({ feed_minutes: null, pump_minutes: null }), [t], NOW, ctx);
  assert.equal(due[0].msg.title, 'Is the pumping timer still going?');
  assert.deepEqual(dueReminders(prefs({ feed_minutes: null, pump_minutes: null, sent_timer: 'pump-run1' }), [t], NOW, ctx), []);
});

test('nothing is due with reminders off or nothing logged', () => {
  assert.deepEqual(dueReminders(prefs({ feed_minutes: null, pump_minutes: null, timer_alert: 0 }), [bottle('bottle-new1', '2026-11-19T10:00:00Z')], NOW, ctx), []);
  assert.deepEqual(dueReminders(prefs(), [], NOW, ctx), []);
});
