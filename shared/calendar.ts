// Calendar maths for Reports: which local day and minute an entry falls on,
// per-day totals, how a day lays out on a timeline, and week and month grids.
// An entry is placed using the time-zone offset its phone had when it was
// logged (tz_offset), so a 3 a.m. feed stays at 3 a.m. after travel.
import { pumpMl, type LogEvent } from './log.ts';
import { sleepBetween } from './sleep.ts';

/** A local calendar day, "YYYY-MM-DD". */
export type DayKey = string;

const pad = (n: number) => String(n).padStart(2, '0');
const DAY = 86_400_000;

/** The entry's own wall-clock time, as a Date whose UTC fields read as local. */
export const wall = (iso: string, tzOffset: number) => new Date(Date.parse(iso) + tzOffset * 60_000);
export const keyOfWall = (d: Date): DayKey => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const dayOf = (e: Pick<LogEvent, 'started_at' | 'tz_offset'>): DayKey => keyOfWall(wall(e.started_at, e.tz_offset));
export const minuteOf = (iso: string, tz: number) => {
  const d = wall(iso, tz);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

/** Day keys from a phone-local Date (for "today" and navigation). */
export const keyOfLocal = (d: Date): DayKey => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const utcOf = (k: DayKey) => {
  const [y, m, d] = k.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
export const addDays = (k: DayKey, n: number): DayKey => keyOfWall(new Date(utcOf(k) + n * DAY));
export const weekday = (k: DayKey) => new Date(utcOf(k)).getUTCDay(); // 0 = Sunday

/** Sunday to Saturday around a day (US calendars start on Sunday). */
export const weekOf = (k: DayKey): DayKey[] => {
  const start = addDays(k, -weekday(k));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
};

/** The month's weeks (Sunday first), padded with days of the months either side. */
export function monthGrid(year: number, month: number): DayKey[][] {
  const first = `${year}-${pad(month)}-01`;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const last = `${year}-${pad(month)}-${pad(days)}`;
  const weeks: DayKey[][] = [];
  for (let k = addDays(first, -weekday(first)); k <= last; k = addDays(k, 7)) weeks.push(weekOf(k));
  return weeks;
}

/** Shifting a month keeps the day when it can (Jan 31 → Feb 28). */
export function addMonths(k: DayKey, n: number): DayKey {
  const [y, m, d] = k.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const max = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(Math.min(d, max))}`;
}

/** A UTC window wide enough to hold every entry logged on these local days, wherever. */
export function rangeFor(from: DayKey, to: DayKey): { from: string; to: string } {
  return { from: new Date(utcOf(from) - 14 * 3_600_000).toISOString(), to: new Date(utcOf(to) + DAY + 14 * 3_600_000).toISOString() };
}

// ── totals ──────────────────────────────────────────────────────────────────
export interface DayTotals {
  /** Bottles plus nursing estimates; nurseMl is the estimate part, formulaMl the formula bottles. */
  fedMl: number; bottles: number; formulaMl: number;
  nurses: number; nurseSec: number; nurseMl: number;
  pumpedMl: number; pumps: number;
  /** Diapers changed; a wet-and-dirty one counts once here, and in both wet and dirty. */
  diapers: number; wet: number; dirty: number;
  activityMin: number;
  /** Sleep on this day: minutes within it (a night across midnight counts on both days), naps started on it. */
  sleepMin: number; napMin: number; nightMin: number; naps: number;
}
const zero = (): DayTotals => ({ fedMl: 0, bottles: 0, formulaMl: 0, nurses: 0, nurseSec: 0, nurseMl: 0, pumpedMl: 0, pumps: 0, diapers: 0, wet: 0, dirty: 0, activityMin: 0, sleepMin: 0, napMin: 0, nightMin: 0, naps: 0 });
const minutes = (e: LogEvent) => (e.ended_at ? Math.max(0, (Date.parse(e.ended_at) - Date.parse(e.started_at)) / 60_000) : 0);

/** Totals per local day for the given days (deleted and running entries left out). */
export function dailyTotals(events: LogEvent[], days: DayKey[]): Map<DayKey, DayTotals> {
  const out = new Map(days.map((d) => [d, zero()]));
  for (const e of events) {
    if (e.deleted || e.running) continue;
    const t = out.get(dayOf(e));
    if (!t) continue;
    if (e.kind === 'bottle') { t.fedMl += e.amount_ml ?? 0; t.bottles++; if (e.formula) t.formulaMl += e.amount_ml ?? 0; }
    else if (e.kind === 'nurse') { t.nurses++; t.nurseSec += (e.left_s ?? 0) + (e.right_s ?? 0); t.nurseMl += e.amount_ml ?? 0; t.fedMl += e.amount_ml ?? 0; }
    else if (e.kind === 'pump') { t.pumpedMl += pumpMl(e); t.pumps++; }
    else if (e.kind === 'diaper') { t.diapers++; t.wet += e.wet ? 1 : 0; t.dirty += e.dirty ? 1 : 0; }
    else if (e.kind === 'activity') t.activityMin += minutes(e);
  }
  // Sleep is split at midnight (the entry's own time zone), so each day gets its own minutes.
  const sleeps = events.filter((e) => e.kind === 'sleep' && !e.deleted && !e.running && e.ended_at);
  if (sleeps.length) {
    for (const [day, t] of out) {
      const inDay = sleeps.filter((e) => dayOf(e) <= day && keyOfWall(wall(e.ended_at!, e.tz_offset)) >= day);
      // Each entry's own offset places its midnight; group by offset (it's almost always one).
      for (const tz of new Set(inDay.map((e) => e.tz_offset))) {
        const from = utcOf(day) - tz * 60_000;
        const s = sleepBetween(inDay.filter((e) => e.tz_offset === tz), from, from + DAY);
        t.sleepMin += s.min; t.napMin += s.napMin; t.nightMin += s.nightMin; t.naps += s.naps;
      }
    }
  }
  return out;
}

/** Average per day over days that have anything logged (so a quiet first day doesn't drag it down). */
export function averages(totals: DayTotals[]): DayTotals & { days: number } {
  const used = totals.filter((t) => t.bottles + t.nurses + t.pumps + t.diapers > 0 || t.activityMin > 0 || t.sleepMin > 0);
  const sum = used.reduce((a, t) => {
    for (const k of Object.keys(a) as (keyof DayTotals)[]) a[k] += t[k];
    return a;
  }, zero());
  const n = used.length || 1;
  const avg = Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v / n])) as unknown as DayTotals;
  return { ...avg, days: used.length };
}

// ── a day on the timeline ───────────────────────────────────────────────────
export interface Placed {
  ev: LogEvent;
  /** Minutes from local midnight, clipped to the day. */
  start: number;
  end: number;
  /** Timed entries are blocks; bottles and diapers are marks at a moment. */
  block: boolean;
  lane: number;
  lanes: number;
}

/**
 * Places a day's entries on a 24-hour timeline. Overlapping entries sit side
 * by side in lanes; a group that overlaps shares its lane count. `minMinutes`
 * is the shortest an entry is drawn (a 2-minute diaper still needs a row to
 * tap), so entries that would touch on screen go side by side too.
 */
export function layoutDay(events: LogEvent[], day: DayKey, now = Date.now(), minMinutes = 15): Placed[] {
  const items: Placed[] = [];
  for (const e of events) {
    if (e.deleted) continue;
    const startDay = dayOf(e);
    const endIso = e.ended_at ?? (e.running ? new Date(now).toISOString() : e.started_at);
    const endDay = keyOfWall(wall(endIso, e.tz_offset));
    if (startDay > day || endDay < day) continue;
    const start = startDay < day ? 0 : minuteOf(e.started_at, e.tz_offset);
    const rawEnd = endDay > day ? 1440 : minuteOf(endIso, e.tz_offset);
    const block = (e.kind === 'pump' || e.kind === 'nurse' || e.kind === 'activity' || e.kind === 'sleep') && rawEnd - start >= 1;
    items.push({ ev: e, start, end: Math.min(1440, Math.max(rawEnd, start + minMinutes)), block, lane: 0, lanes: 1 });
  }
  items.sort((a, b) => a.start - b.start || b.end - a.end);
  // Sweep into overlap groups, giving each item the first free lane.
  let group: Placed[] = [];
  let groupEnd = -1;
  const close = () => {
    const n = Math.max(1, ...group.map((g) => g.lane + 1));
    for (const g of group) g.lanes = n;
    group = [];
  };
  for (const it of items) {
    if (it.start >= groupEnd && group.length) close();
    const used = new Set(group.filter((g) => g.end > it.start).map((g) => g.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    it.lane = lane;
    group.push(it);
    groupEnd = Math.max(groupEnd, it.end);
  }
  if (group.length) close();
  return items;
}
