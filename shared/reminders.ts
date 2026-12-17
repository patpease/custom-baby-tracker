// Which reminders are due. Pure, so it's tested on its own; the scheduled
// Worker (cron/index.ts) runs it every 5 minutes for each phone that has
// reminders on, and sends what it returns.
//
//   Feed:   N hours after the last feed started (bottle or nursing), unless
//           one is going now. Once per feed.
//   Pump:   N hours after the last pumping session started. Once per session.
//   Timer:  a pumping, nursing or activity timer left running a long time.
import { pumpMl, type LogEvent } from './log.ts';
import { formatVolume, type VolumeUnit } from './units.ts';
import type { PushMessage } from './push.ts';

export const FEED_CHOICES = [120, 150, 180, 210, 240] as const; // minutes
export const PUMP_CHOICES = [120, 180, 240, 300] as const;
/** How long a timer runs before we ask whether it was left on. */
export const TIMER_LIMIT_MIN: Record<string, number> = { nurse: 60, pump: 60, activity: 120 };

export interface ReminderPrefs {
  feed_minutes: number | null;
  pump_minutes: number | null;
  timer_alert: number;
  sent_feed: string | null;
  sent_pump: string | null;
  sent_timer: string | null;
}
export type ReminderKind = 'feed' | 'pump' | 'timer';
export interface Due { kind: ReminderKind; marker: string; msg: PushMessage }

/** "2 h 5 m" → spoken and written the same way everywhere. */
export function spanText(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(m / 60);
  return h ? (m % 60 ? `${h} h ${m % 60} m` : `${h} h`) : `${m} m`;
}

/** The entry's own wall-clock time, e.g. "12:05 PM". */
export function wallClock(iso: string, tzOffset: number): string {
  const d = new Date(Date.parse(iso) + tzOffset * 60_000);
  const h = d.getUTCHours();
  return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

const newest = (list: LogEvent[], at: (e: LogEvent) => string) => list.reduce<LogEvent | null>((a, e) => (!a || at(e) > at(a) ? e : a), null);

export function dueReminders(p: ReminderPrefs, events: LogEvent[], now: number, ctx: { name: string; unit: VolumeUnit }): Due[] {
  const live = events.filter((e) => !e.deleted);
  const out: Due[] = [];
  const v = (ml: number) => formatVolume(ml, ctx.unit);

  if (p.feed_minutes) {
    const feeds = live.filter((e) => e.kind === 'bottle' || e.kind === 'nurse');
    const last = newest(feeds.filter((e) => !e.running), (e) => e.started_at);
    const feedingNow = feeds.some((e) => e.running);
    if (last && !feedingNow && p.sent_feed !== last.client_id && now - Date.parse(last.started_at) >= p.feed_minutes * 60_000) {
      const what = last.kind === 'bottle' ? `a ${v(last.amount_ml ?? 0)} bottle` : 'nursing';
      out.push({
        kind: 'feed', marker: last.client_id,
        msg: { title: 'Time for a feed?', body: `${ctx.name} last ate ${spanText(now - Date.parse(last.started_at))} ago (${what} at ${wallClock(last.started_at, last.tz_offset)}).`, tag: 'feed', url: '/#/today' },
      });
    }
  }

  if (p.pump_minutes) {
    const pumps = live.filter((e) => e.kind === 'pump');
    const last = newest(pumps.filter((e) => !e.running), (e) => e.started_at);
    if (last && !pumps.some((e) => e.running) && p.sent_pump !== last.client_id && now - Date.parse(last.started_at) >= p.pump_minutes * 60_000) {
      out.push({
        kind: 'pump', marker: last.client_id,
        msg: { title: 'Time to pump?', body: `Last pumped ${spanText(now - Date.parse(last.started_at))} ago (${v(pumpMl(last))} at ${wallClock(last.started_at, last.tz_offset)}).`, tag: 'pump', url: '/#/today' },
      });
    }
  }

  if (p.timer_alert) {
    const long = live
      .filter((e) => e.running && now - Date.parse(e.started_at) >= (TIMER_LIMIT_MIN[e.kind] ?? 60) * 60_000)
      .sort((a, b) => a.started_at.localeCompare(b.started_at))[0];
    if (long && p.sent_timer !== long.client_id) {
      const name = long.kind === 'nurse' ? 'nursing' : long.kind === 'pump' ? 'pumping' : 'activity';
      out.push({
        kind: 'timer', marker: long.client_id,
        msg: { title: `Is the ${name} timer still going?`, body: `It’s been running ${spanText(now - Date.parse(long.started_at))}. Open the app to stop it.`, tag: 'timer', url: '/#/today' },
      });
    }
  }
  return out;
}
