// Numbers behind the Reports charts: daily series over a range, pumping
// sessions by time of day, the left/right split, and tidy axis scales.
import { addDays, dailyTotals, minuteOf, type DayKey, type DayTotals } from './calendar.ts';
import { pumpMl, type LogEvent } from './log.ts';

export type Range = '7' | '30' | 'all';

/** The days a range covers, ending today. "All" starts at the first entry (or birth), at most a year back. */
export function rangeDays(range: Range, today: DayKey, firstDay: DayKey | null): DayKey[] {
  const n = range === '7' ? 7 : range === '30' ? 30 : Math.min(366, firstDay ? Math.max(1, daysFrom(firstDay, today) + 1) : 30);
  return Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
}
const daysFrom = (a: DayKey, b: DayKey) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export interface DayPoint { day: DayKey; t: DayTotals }
export function series(events: LogEvent[], days: DayKey[]): DayPoint[] {
  const totals = dailyTotals(events, days);
  return days.map((day) => ({ day, t: totals.get(day)! }));
}

/**
 * Mean of the values on days that have anything of that kind (zero days
 * before the first entry don't count). Pass `before` (today) to count only
 * full days: today's partial total would drag the average down.
 */
export function meanOver(points: DayPoint[], value: (t: DayTotals) => number, has: (t: DayTotals) => boolean, before?: DayKey): { mean: number; days: number } {
  const used = points.filter((p) => (!before || p.day < before) && has(p.t));
  return { mean: used.length ? used.reduce((s, p) => s + value(p.t), 0) / used.length : 0, days: used.length };
}

export interface Session { at: string; minute: number; ml: number; left: number; right: number }

/** Finished pumping sessions in a set of days, placed by local time of day. */
export function pumpSessions(events: LogEvent[], days: DayKey[]): Session[] {
  const set = new Set(days);
  return events
    .filter((e) => e.kind === 'pump' && !e.deleted && !e.running && set.has(dayKeyOf(e)))
    .map((e) => ({ at: e.started_at, minute: minuteOf(e.started_at, e.tz_offset), left: e.left_ml ?? 0, right: e.right_ml ?? 0, ml: pumpMl(e) }))
    .filter((s) => s.ml > 0);
}
const dayKeyOf = (e: LogEvent) => new Date(Date.parse(e.started_at) + e.tz_offset * 60_000).toISOString().slice(0, 10);

/** Average per session in 3-hour windows (12-3 AM, 3-6 AM, ...); the best one needs 3+ sessions. */
export function windows(sessions: Session[], hours = 3) {
  const n = 24 / hours;
  const w = Array.from({ length: n }, (_, i) => ({ from: i * hours, to: (i + 1) * hours, count: 0, total: 0, mean: 0 }));
  for (const s of sessions) {
    const b = w[Math.min(n - 1, Math.floor(s.minute / 60 / hours))];
    b.count++;
    b.total += s.ml;
  }
  for (const b of w) b.mean = b.count ? b.total / b.count : 0;
  const best = w.filter((b) => b.count >= 3).sort((a, b) => b.mean - a.mean)[0] ?? null;
  return { windows: w, best };
}

/** How the milk splits between sides, over sessions that used both. */
export function sideSplit(sessions: Session[]) {
  const both = sessions.filter((s) => s.left > 0 && s.right > 0);
  const left = both.reduce((a, s) => a + s.left, 0);
  const right = both.reduce((a, s) => a + s.right, 0);
  return { sessions: both.length, left: both.length ? left / both.length : 0, right: both.length ? right / both.length : 0, leftShare: left + right ? left / (left + right) : 0.5 };
}

/** A round axis top and step for a maximum: 27 → 30 by 10, 4.6 → 5 by 1. */
export function niceScale(max: number, ticks = 4): { top: number; step: number } {
  if (!(max > 0)) return { top: 1, step: 0.25 };
  const raw = max / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  return { top: Math.ceil(max / step) * step, step };
}
