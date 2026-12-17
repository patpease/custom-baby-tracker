// Sleep (v2 #8): naps and night sleep. Entries are `kind = 'sleep'` events,
// timed like nursing; this file holds what's sleep-specific: nap or night from
// the start time, where they slept (and the AAP safe-sleep note for places that
// aren't a flat, bare surface), whether they're asleep now, and the totals.
// Totals are computed, never stored, and a sleep that crosses midnight counts
// toward each day by the minutes on that day.
import type { LogEvent } from './log.ts';

export const SLEEP_TYPES = ['nap', 'night'] as const;
export type SleepType = (typeof SLEEP_TYPES)[number];
export const SLEEP_TYPE_LABEL: Record<SleepType, string> = { nap: 'Nap', night: 'Night' };

export const SLEEP_WHERE = ['bassinet', 'crib', 'held', 'car-seat', 'stroller'] as const;
export type SleepWhere = (typeof SLEEP_WHERE)[number];
export const SLEEP_WHERE_LABEL: Record<SleepWhere, string> = {
  bassinet: 'Bassinet', crib: 'Crib', held: 'Held', 'car-seat': 'Car seat', stroller: 'Stroller',
};

/**
 * The AAP safe-sleep rule for a place that isn't their own flat, bare surface
 * (HealthyChildren.org, "How to Keep Your Sleeping Baby Safe"): sitting
 * devices aren't for routine sleep, so move them to a firm, flat surface on their
 * back when you can; and don't fall asleep holding them on a sofa or armchair.
 */
export const SAFE_SLEEP_NOTE: Partial<Record<SleepWhere, string>> = {
  held: 'Contact naps are fine while you’re awake. If you might doze off, lay {them} on {their} back in {their} bassinet or crib, never on a sofa or armchair.',
  'car-seat': 'The AAP says car seats aren’t for routine sleep. Once you’re out of the car, move {them} onto {their} back in {their} bassinet or crib.',
  stroller: 'If {they fall} asleep sitting up, move {them} onto {their} back on a firm, flat surface when you can.',
};

/** Night sleep starts at `start` (hour, 0–23) and ends at `end`; 19 and 7 unless changed in Settings. */
export interface NightHours { start: number; end: number }
export const DEFAULT_NIGHT: NightHours = { start: 19, end: 7 };
export const isHour = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 23;

/** Nap or night, from when it started on the phone's own clock (tz_offset: minutes east of UTC). */
export function sleepTypeAt(startIso: string, tzOffset: number, night: NightHours = DEFAULT_NIGHT): SleepType {
  const h = new Date(Date.parse(startIso) + tzOffset * 60_000).getUTCHours();
  const inNight = night.start > night.end ? h >= night.start || h < night.end : h >= night.start && h < night.end;
  return inNight ? 'night' : 'nap';
}

/** The longest a single sleep can be logged for: anything longer is a forgotten timer or a typo. */
export const MAX_SLEEP_H = 16;

const sleeps = (events: LogEvent[]) => events.filter((e) => e.kind === 'sleep' && !e.deleted);
const endOf = (e: LogEvent, now: number) => (e.running ? now : e.ended_at ? Date.parse(e.ended_at) : Date.parse(e.started_at));

/** Asleep since when, or awake since when (the end of the last sleep), or nothing logged. */
export function sleepNow(events: LogEvent[], now = Date.now()): { asleep: LogEvent | null; awakeSince: string | null } {
  const all = sleeps(events);
  const asleep = all.filter((e) => e.running).sort((a, b) => b.started_at.localeCompare(a.started_at))[0] ?? null;
  if (asleep) return { asleep, awakeSince: null };
  const last = all.filter((e) => e.ended_at && Date.parse(e.ended_at) <= now).sort((a, b) => b.ended_at!.localeCompare(a.ended_at!))[0];
  return { asleep: null, awakeSince: last?.ended_at ?? null };
}

export interface SleepTotals {
  /** Minutes asleep within the window. */
  min: number;
  napMin: number;
  nightMin: number;
  /** Naps that started in the window. */
  naps: number;
  /** The longest single sleep that ended (or is running) in the window, whole length. */
  longestMin: number;
}
export const noSleep = (): SleepTotals => ({ min: 0, napMin: 0, nightMin: 0, naps: 0, longestMin: 0 });

/** Sleep between `from` and `to` (ms), clipping sleeps that cross either edge. Running sleeps count up to `now`. */
export function sleepBetween(events: LogEvent[], from: number, to: number, now = Date.now()): SleepTotals {
  const t = noSleep();
  for (const e of sleeps(events)) {
    const s = Date.parse(e.started_at);
    const end = endOf(e, now);
    const overlap = Math.max(0, Math.min(end, to) - Math.max(s, from)) / 60_000;
    if (overlap > 0) {
      t.min += overlap;
      if (e.sleep_type === 'night') t.nightMin += overlap;
      else t.napMin += overlap;
    }
    if (e.sleep_type !== 'night' && s >= from && s < to) t.naps++;
    if (end > from && end <= to) t.longestMin = Math.max(t.longestMin, (end - s) / 60_000);
  }
  return t;
}
