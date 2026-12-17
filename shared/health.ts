// Health: medicines and doses. Pure, so the API, the phones, the reminders
// Worker and Siri share one set of rules (tests/health.test.ts).
//
// A medicine's plan:
//   times     set times each day, e.g. 9 AM, or 8 AM and 8 PM
//   every     every N hours, counted from the last dose
//   as_needed no schedule and no reminders
// Stored as `schedule` 'daily' with `times` or `every_hours`, or 'as_needed'.
import type { PushMessage } from './push.ts';

export type Schedule = 'daily' | 'as_needed';
export interface Medicine {
  id: number; name: string; dose: string | null; schedule: Schedule; active: number; note: string | null; sort_order: number; created_at: string;
  /** "09:00,21:00" for set times each day. */
  times?: string | null;
  /** Every N hours instead of set times. */
  every_hours?: number | null;
}
export interface Dose { client_id: string; medicine_id: number; given_at: string; tz_offset: number; caregiver_id: number | null; note: string | null; deleted: number }

export type Plan = { type: 'times'; minutes: number[] } | { type: 'every'; hours: number } | { type: 'as_needed' };

export class HealthError extends Error {}

/** A reminder an hour after a dose time if it still hasn't been given; none after this. */
export const FOLLOW_UP_MIN = 60;
const STALE_MIN = 4 * 60;

const text = (v: unknown, max: number) => (v === null || v === undefined ? null : String(v).trim().slice(0, max) || null);
const isCid = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(v);
const hhmm = (v: unknown): number | null => {
  const m = String(v ?? '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return +m[1] * 60 + +m[2];
};
export const minuteText = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
/** "9 AM", "8:30 PM". */
export const minuteLabel = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
};

export function planOf(m: Pick<Medicine, 'schedule' | 'times' | 'every_hours'>): Plan {
  if (m.schedule === 'as_needed') return { type: 'as_needed' };
  if (m.every_hours) return { type: 'every', hours: m.every_hours };
  const minutes = String(m.times ?? '').split(',').map(hhmm).filter((x): x is number => x !== null);
  return { type: 'times', minutes: minutes.length ? [...new Set(minutes)].sort((a, b) => a - b) : [9 * 60] };
}

/** "9 AM daily", "8 AM and 8 PM", "Every 6 hours", "As needed". */
export function planLabel(m: Pick<Medicine, 'schedule' | 'times' | 'every_hours'>): string {
  const p = planOf(m);
  if (p.type === 'as_needed') return 'As needed';
  if (p.type === 'every') return `Every ${p.hours} ${p.hours === 1 ? 'hour' : 'hours'}`;
  return p.minutes.length === 1 ? `${minuteLabel(p.minutes[0])} daily` : list(p.minutes.map(minuteLabel));
}

/**
 * Checks a medicine. `plan` is 'times' (with `times`: ["09:00", "21:00"]),
 * 'every' (with `every_hours`) or 'as_needed'.
 */
export function validateMedicine(b: Record<string, unknown>) {
  const name = text(b.name, 60);
  if (!name) throw new HealthError('Add the medicine’s name');
  const plan = b.plan ?? (b.schedule === 'as_needed' ? 'as_needed' : b.every_hours ? 'every' : 'times');
  let schedule: Schedule = 'daily';
  let times: string | null = null;
  let every_hours: number | null = null;
  if (plan === 'as_needed') schedule = 'as_needed';
  else if (plan === 'every') {
    every_hours = Number(b.every_hours);
    if (!Number.isFinite(every_hours) || every_hours < 1 || every_hours > 24) throw new HealthError('Pick how many hours apart (1 to 24)');
  } else {
    const raw = Array.isArray(b.times) ? b.times : String(b.times ?? '').split(',');
    const mins = raw.map(hhmm);
    if (!mins.length || mins.some((x) => x === null)) throw new HealthError('Add the time of day for each dose');
    if (mins.length > 8) throw new HealthError('That’s more than 8 doses a day');
    times = [...new Set(mins as number[])].sort((x, y) => x - y).map(minuteText).join(',');
  }
  return { name, dose: text(b.dose, 40), schedule, times, every_hours, active: b.active === false || b.active === 0 ? 0 : 1, note: text(b.note, 500) };
}

export function validateDose(b: Record<string, unknown>, now = Date.now()): Dose {
  if (!isCid(b.client_id)) throw new HealthError('Missing an id from the phone');
  const medicine_id = Number(b.medicine_id);
  if (!Number.isInteger(medicine_id) || medicine_id < 1) throw new HealthError('Pick a medicine');
  const ms = Date.parse(String(b.given_at ?? ''));
  if (!Number.isFinite(ms)) throw new HealthError('That time doesn’t look right');
  if (ms > now + 10 * 60_000) throw new HealthError('That time is in the future');
  const tz = Math.round(Number(b.tz_offset ?? 0));
  const cg = b.caregiver_id === null || b.caregiver_id === undefined || b.caregiver_id === '' ? null : Number(b.caregiver_id);
  return {
    client_id: b.client_id, medicine_id, given_at: new Date(ms).toISOString(),
    tz_offset: Number.isFinite(tz) ? Math.max(-840, Math.min(840, tz)) : 0,
    caregiver_id: cg !== null && Number.isInteger(cg) ? cg : null, note: text(b.note, 500), deleted: 0,
  };
}

/** The calendar day a dose was given on, in its own local time. */
export const doseDay = (d: Pick<Dose, 'given_at' | 'tz_offset'>) => new Date(Date.parse(d.given_at) + d.tz_offset * 60_000).toISOString().slice(0, 10);
/** Today's date where the family is (`tz` minutes east of UTC). */
export const dayAt = (now: number, tz: number) => new Date(now + tz * 60_000).toISOString().slice(0, 10);
/** The instant of a local time of day. */
const instant = (day: string, minute: number, tz: number) => Date.parse(`${day}T00:00:00Z`) - tz * 60_000 + minute * 60_000;

const live = (doses: Dose[], medId: number) => doses.filter((d) => !d.deleted && d.medicine_id === medId);

/** One medicine's doses on a day, earliest first. */
export function dosesOn(doses: Dose[], medId: number, day: string): Dose[] {
  return live(doses, medId).filter((d) => doseDay(d) === day).sort((a, b) => a.given_at.localeCompare(b.given_at));
}

export function lastDose(doses: Dose[], medId: number): Dose | null {
  return live(doses, medId).reduce<Dose | null>((a, d) => (!a || d.given_at > a.given_at ? d : a), null);
}

export interface Slot { minute: number; at: number; dose: Dose | null }

/**
 * A set-times medicine's doses for a day: each time, and the dose that
 * counts for it. Each dose goes to the nearest time not yet taken, in the
 * order they were given, so 8:40 still ticks 8 AM.
 */
export function slotsOn(m: Medicine, doses: Dose[], day: string, tz: number): Slot[] {
  const p = planOf(m);
  if (p.type !== 'times') return [];
  const slots: Slot[] = p.minutes.map((minute) => ({ minute, at: instant(day, minute, tz), dose: null }));
  for (const d of dosesOn(doses, m.id, day)) {
    const at = Date.parse(d.given_at);
    const open = slots.filter((s) => !s.dose).sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at));
    if (open[0]) open[0].dose = d;
  }
  return slots;
}

/** Every-N-hours: when the next dose is due (null before the first dose). */
export function nextDue(m: Medicine, doses: Dose[]): number | null {
  const p = planOf(m);
  if (p.type !== 'every') return null;
  const last = lastDose(doses, m.id);
  return last ? Date.parse(last.given_at) + p.hours * 3_600_000 : null;
}

/** Doses given and due on scheduled days, over the last `window` days (since it was added). */
export function adherence(doses: Dose[], med: Medicine, today: string, tz = 0, window = 30): { given: number; due: number; days: number } {
  const addedUtc = Date.parse(`${med.created_at.replace(' ', 'T').replace(/Z?$/, 'Z')}`);
  const first = live(doses, med.id).map(doseDay).sort()[0];
  const addedDay = Number.isFinite(addedUtc) ? dayAt(addedUtc, tz) : today;
  const added = first && first < addedDay ? first : addedDay;
  const days: string[] = [];
  for (let i = 0; i < window; i++) {
    const d = new Date(Date.parse(`${today}T12:00:00Z`) - i * 86_400_000).toISOString().slice(0, 10);
    if (d < added) break;
    days.push(d);
  }
  const p = planOf(med);
  if (p.type === 'times') {
    const per = p.minutes.length;
    const given = days.reduce((n, d) => n + Math.min(per, dosesOn(doses, med.id, d).length), 0);
    return { given, due: days.length * per, days: days.length };
  }
  const given = days.reduce((n, d) => n + dosesOn(doses, med.id, d).length, 0);
  return { given, due: p.type === 'every' ? Math.round((days.length * 24) / p.hours) : given, days: days.length };
}

/** Set-times medicines with a dose still to give today. */
export const pendingToday = (meds: Medicine[], doses: Dose[], today: string, tz = 0) =>
  meds.filter((m) => m.active && planOf(m).type === 'times' && slotsOn(m, doses, today, tz).some((s) => !s.dose));

/** Which medicine Siri means: by name, or the only active daily one. */
export function matchMedicine(meds: Medicine[], said: unknown): Medicine | null {
  const active = meds.filter((m) => m.active);
  const s = String(said ?? '').trim().toLowerCase().replace(/^(the|a|her|his|their)\s+/, '');
  if (s) {
    const hit = active.find((m) => m.name.toLowerCase() === s) ?? active.find((m) => m.name.toLowerCase().includes(s) || s.includes(m.name.toLowerCase()));
    if (hit) return hit;
  }
  const daily = active.filter((m) => m.schedule === 'daily');
  return daily.length === 1 ? daily[0] : null;
}

const list = (names: string[]) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const clockAt = (ms: number, tz: number) => {
  const d = new Date(ms + tz * 60_000);
  return minuteLabel(d.getUTCHours() * 60 + d.getUTCMinutes());
};

/** Keys of medicine reminders already sent (push_subs.sent_med, a JSON list). */
export function sentKeys(raw: string | null | undefined): string[] {
  try {
    const v = JSON.parse(raw ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Medicine reminders due now: at each dose time, and a follow-up an hour later
 * if that dose still hasn't been given. Each is sent once (its key goes in
 * `sent_med`); none once a dose is 4 hours late. Several at once become one
 * notification. Returns the keys to store with the message.
 */
export function dueMedReminder(p: { med_alert: number; sent_med: string | null }, meds: Medicine[], doses: Dose[], now: number, tz: number, name: string): { marker: string; msg: PushMessage } | null {
  if (!p.med_alert) return null;
  const sent = sentKeys(p.sent_med);
  const due: { key: string; m: Medicine; at: number; late: boolean }[] = [];
  const stage = (at: number) => (now < at ? null : now < at + FOLLOW_UP_MIN * 60_000 ? 'at' : now < at + STALE_MIN * 60_000 ? 'late' : null);
  for (const m of meds.filter((x) => x.active)) {
    const plan = planOf(m);
    if (plan.type === 'times') {
      for (const day of [dayAt(now - 86_400_000, tz), dayAt(now, tz)]) {
        for (const s of slotsOn(m, doses, day, tz)) {
          const st = stage(s.at);
          if (s.dose || !st) continue;
          due.push({ key: `${m.id}:${day}T${minuteText(s.minute)}:${st}`, m, at: s.at, late: st === 'late' });
        }
      }
    } else if (plan.type === 'every') {
      const at = nextDue(m, doses);
      const st = at === null ? null : stage(at);
      if (at !== null && st) due.push({ key: `${m.id}:after:${lastDose(doses, m.id)!.client_id}:${st}`, m, at, late: st === 'late' });
    }
  }
  const fresh = due.filter((d) => !sent.includes(d.key));
  if (!fresh.length) return null;
  const what = (ds: typeof fresh) => list([...new Set(ds.map((d) => (d.m.dose ? `${d.m.name} (${d.m.dose})` : d.m.name)))]);
  const late = fresh.filter((d) => d.late);
  const msg: PushMessage = late.length
    ? { title: `${list([...new Set(late.map((d) => d.m.name))])} still not given`, body: `${name}’s ${what(late)} was due at ${clockAt(late[0].at, tz)} and hasn’t been given yet.`, tag: 'med', url: '/#/' }
    : { title: `${list([...new Set(fresh.map((d) => d.m.name))])} due`, body: `Time for ${name}’s ${what(fresh)}.`, tag: 'med', url: '/#/' };
  // Keep recent keys only, so the list stays small.
  return { marker: JSON.stringify([...sent, ...fresh.map((d) => d.key)].slice(-80)), msg };
}
