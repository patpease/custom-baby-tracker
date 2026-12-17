// Siri Shortcuts: what a Shortcut may send to log something quickly, and the
// sentences Siri reads back. Shortcuts send simple JSON (what, amount, unit,
// diaper); answers are plain text so "Speak Text" can say them.
import { LogError, summarize, type LogEvent } from './log.ts';
import { formatVolume, isVolumeUnit, volumeToMl, type VolumeUnit } from './units.ts';
import { dayAt, minuteLabel, nextDue, planOf, slotsOn, type Dose, type Medicine } from './health.ts';
import { wallClock } from './reminders.ts';
import { sleepNow } from './sleep.ts';

export type QuickWhat = 'bottle' | 'pump' | 'diaper';

/** The parts of an entry a Shortcut decides; time, zone and who come from the server. */
export function parseQuick(b: Record<string, unknown>, defaultUnit: VolumeUnit): { kind: QuickWhat; fields: Record<string, unknown>; said: string } {
  const what = String(b.what ?? '').trim().toLowerCase();
  const kind: QuickWhat | null = ['bottle', 'feed', 'fed'].includes(what) ? 'bottle' : ['pump', 'pumped', 'pumping'].includes(what) ? 'pump' : ['diaper', 'nappy'].includes(what) ? 'diaper' : null;
  if (!kind) throw new LogError('Say what to log: bottle, pump or diaper');

  if (kind === 'diaper') {
    const t = String(b.diaper ?? b.type ?? 'wet').trim().toLowerCase();
    const wet = /wet|pee|both/.test(t);
    const dirty = /dirty|poo|poop|both/.test(t);
    if (!wet && !dirty) throw new LogError('Wet, dirty or both?');
    return { kind, fields: { wet, dirty }, said: `Logged a ${wet && dirty ? 'wet and dirty' : wet ? 'wet' : 'dirty'} diaper.` };
  }

  // "3", 3, "3 oz", "90 ml", "3 ounces"
  const raw = String(b.amount ?? '').trim().toLowerCase();
  const m = raw.match(/^(\d+(?:[.,]\d+)?)\s*(oz|ounces?|ml|millilit(?:er|re)s?)?$/);
  if (!m) throw new LogError('How much? Say a number, like 3');
  const unitWord = (m[2] ?? String(b.unit ?? '')).trim().toLowerCase();
  const unit: VolumeUnit = unitWord.startsWith('m') ? 'ml' : unitWord.startsWith('o') ? 'oz' : isVolumeUnit(unitWord) ? unitWord : defaultUnit;
  const ml = volumeToMl(Number(m[1].replace(',', '.')), unit);
  if (!(ml > 0)) throw new LogError('How much? Say a number, like 3');
  const amount = formatVolume(ml, unit);
  return kind === 'bottle'
    ? { kind, fields: { amount_ml: ml, amount_unit: unit, from_stash: 1 }, said: `Logged a ${amount} bottle.` } // poured from the fridge
    : { kind, fields: { total_ml: ml, pump_unit: unit }, said: `Logged ${amount} pumped.` };
}

/** "asleep" starts a sleep timer, "woke" stops it; anything else isn't about sleep. */
export function sleepWord(what: unknown): 'asleep' | 'woke' | null {
  const w = String(what ?? '').trim().toLowerCase();
  if (['sleep', 'asleep', 'nap', 'sleeping', 'fell asleep', 'bedtime'].includes(w)) return 'asleep';
  if (['woke', 'awake', 'wake', 'woke up', 'wake up', 'up'].includes(w)) return 'woke';
  return null;
}

/** "2 hours and 5 minutes", for speaking. */
export function spoken(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const hs = h ? `${h} ${h === 1 ? 'hour' : 'hours'}` : '';
  const ms_ = mm || !h ? `${mm} ${mm === 1 ? 'minute' : 'minutes'}` : '';
  return [hs, ms_].filter(Boolean).join(' and ');
}

/** What Siri says for "How's <name>?". `tz` is the family's offset (minutes east of UTC). */
export function statusText(events: LogEvent[], now: number, tz: number, ctx: { name: string; unit: VolumeUnit }, health?: { meds: Medicine[]; doses: Dose[] }): string {
  const wall = new Date(now + tz * 60_000);
  const dayStart = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()) - tz * 60_000;
  const s = summarize(events, [], dayStart);
  const v = (ml: number) => formatVolume(ml, ctx.unit);
  const live = events.filter((e) => !e.deleted && !e.running);
  const lastFeed = live.filter((e) => e.kind === 'bottle' || e.kind === 'nurse').sort((a, b) => b.started_at.localeCompare(a.started_at))[0];
  const parts: string[] = [];
  if (s.feedingNow) parts.push(`${ctx.name} is feeding now.`);
  else if (lastFeed) {
    const what = lastFeed.kind === 'bottle' ? `, a ${v(lastFeed.amount_ml ?? 0)} bottle` : ', nursing';
    parts.push(`${ctx.name} last ate ${spoken(now - Date.parse(lastFeed.started_at))} ago${what}.`);
  } else parts.push(`No feeds logged for ${ctx.name} yet.`);
  const diapers = `${s.wetToday} wet and ${s.dirtyToday} dirty ${s.wetToday + s.dirtyToday === 1 ? 'diaper' : 'diapers'}`;
  parts.push(`Today: ${v(s.fedTodayMl)} fed, ${diapers}.`);
  // Asleep now, or awake since the last sleep ended (v2 #8).
  const sl = sleepNow(events, now);
  if (sl.asleep) parts.push(`${ctx.name} has been asleep for ${spoken(now - Date.parse(sl.asleep.started_at))}.`);
  else if (sl.awakeSince) parts.push(`Awake for ${spoken(now - Date.parse(sl.awakeSince))}.`);
  if (s.lastPump) parts.push(`Last pumped ${spoken(now - Date.parse(s.lastPump.at))} ago, ${v(s.lastPump.ml)}.`);
  // Scheduled medicines: what's been given today, or when the next is due.
  const today = dayAt(now, tz);
  for (const m of health?.meds.filter((x) => x.active) ?? []) {
    const plan = planOf(m);
    if (plan.type === 'times') {
      const slots = slotsOn(m, health!.doses, today, tz);
      const given = slots.filter((x) => x.dose);
      const next = slots.find((x) => !x.dose);
      if (slots.length === 1) parts.push(given[0] ? `${m.name} given at ${wallClock(given[0].dose!.given_at, given[0].dose!.tz_offset)}.` : `${m.name} not given yet today.`);
      else parts.push(`${m.name}: ${given.length} of ${slots.length} today${next ? `, next at ${minuteLabel(next.minute)}` : ''}.`);
    } else if (plan.type === 'every') {
      const due = nextDue(m, health!.doses);
      if (due !== null) parts.push(due <= now ? `${m.name} is due now.` : `${m.name} next due at ${wallClock(new Date(due).toISOString(), tz)}.`);
    }
  }
  return parts.join(' ');
}

