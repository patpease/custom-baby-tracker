// The monthly recap: Wrapped-style slides for each of their months,
// counted from their birthday (Month 1 = Nov 12 to Dec 11, ready on Dec 12).
// Nothing is stored: the server builds the numbers from the log each time
// (GET /api/recap/:n), so an entry logged late still counts. Tested in
// tests/recap.test.ts.
import { addDays, addMonths, dailyTotals, dayOf, keyOfWall, type DayKey } from './calendar.ts';
import type { PushMessage } from './push.ts';
import { pumpMl, type LogEvent } from './log.ts';
import { MILESTONES } from './milestones.ts';
import { STICKERS } from './stickers.ts';
import { isMet, targetOf } from './target.ts';

/** The day Month n's recap is ready: their n-th month-birthday (Jan 31 → Feb 28 → Mar 31). */
export const monthBirthday = (birth: DayKey, n: number): DayKey => addMonths(birth, n);

/** Month n runs from their (n-1)-th month-birthday to the day before the n-th. */
export function recapPeriod(birth: DayKey, n: number): { n: number; start: DayKey; end: DayKey } {
  return { n, start: monthBirthday(birth, n - 1), end: addDays(monthBirthday(birth, n), -1) };
}

/** How many recaps are ready by `today` (0 before their first month-birthday). */
export function readyMonths(birth: DayKey | null | undefined, today: DayKey): number {
  if (!birth || today <= birth) return 0;
  let n = 0;
  while (monthBirthday(birth, n + 1) <= today && n < 600) n++;
  return n;
}

/** The recap push comes from this hour on their month-birthday (home time). */
export const RECAP_HOUR = 9;

/** Whether to send "Month n recap is ready": on their month-birthday from 9 AM, once per month. */
export function dueRecap(p: { recap_alert: number; sent_recap: string | null }, birth: DayKey | null | undefined, now: number, tz: number, name: string): { marker: string; msg: PushMessage } | null {
  if (!p.recap_alert || !birth) return null;
  const local = new Date(now + tz * 60_000);
  const today = keyOfWall(local);
  const n = readyMonths(birth, today);
  if (!n || monthBirthday(birth, n) !== today || local.getUTCHours() < RECAP_HOUR) return null;
  const marker = `month-${n}`;
  if (p.sent_recap === marker) return null;
  return { marker, msg: { title: `${name}’s Month ${n} recap is ready`, body: 'Diapers, bottles, firsts and more. Tap to watch.', tag: 'recap', url: `/#/reports?recap=${n}` } };
}

export function daysIn(start: DayKey, end: DayKey): DayKey[] {
  const out: DayKey[] = [];
  for (let k = start; k <= end; k = addDays(k, 1)) out.push(k);
  return out;
}

export type Role = 'a' | 'b';
export interface RecapInput {
  birth: DayKey;
  n: number;
  /** Entries around the month; those outside it (by their own local day) are ignored. */
  events: LogEvent[];
  growth: { measured_on: string; weight_g: number | null; length_mm: number | null }[];
  birthWeightG: number | null;
  birthLengthMm: number | null;
  milestones: { key: string; achieved_on: string | null }[];
  caregivers: { id: number; role: string; name: string }[];
  feedTargetMl: number | null;
  /** Feeding milk in the freezer at the end of the month. */
  freezerMl: number;
}

export interface Recap {
  n: number; start: DayKey; end: DayKey; days: number;
  fed: { ml: number; bottles: number; perDayMl: number; targetMet: number; targetDays: number };
  feedDay: { day: DayKey; ml: number; bottles: number } | null;
  diapers: { total: number; wet: number; dirty: number };
  diaperDay: { day: DayKey; count: number } | null;
  team: { names: Record<Role, string>; diapers: Record<Role, number>; bottles: Record<Role, number> };
  pump: { ml: number; sessions: number; bestDay: { day: DayKey; ml: number } | null; freezerMl: number; by: string | null };
  growth: { weightFromG: number | null; weightToG: number | null; lengthFromMm: number | null; lengthToMm: number | null } | null;
  milestones: { key: string; text: string; on: DayKey; sticker: boolean }[];
}

/** The day with the most of something; ties go to the bigger second number, then the earlier day. */
function best<T extends { day: DayKey }>(rows: T[], a: (r: T) => number, b: (r: T) => number = () => 0): T | null {
  let top: T | null = null;
  for (const r of rows) {
    if (a(r) <= 0) continue;
    if (!top || a(r) > a(top) || (a(r) === a(top) && b(r) > b(top))) top = r;
  }
  return top;
}

const asOf = <T extends { measured_on: string }>(rows: T[], day: DayKey, has: (r: T) => boolean) =>
  rows.filter((r) => r.measured_on <= day && has(r)).sort((x, y) => x.measured_on.localeCompare(y.measured_on)).at(-1) ?? null;

export function buildRecap(i: RecapInput): Recap {
  const { n, start, end } = recapPeriod(i.birth, i.n);
  const days = daysIn(start, end);
  const inMonth = i.events.filter((e) => !e.deleted && !e.running && dayOf(e) >= start && dayOf(e) <= end);
  const totals = dailyTotals(inMonth, days);
  const rows = days.map((day) => ({ day, t: totals.get(day)! }));

  // Fed: bottles and nursing estimates, as everywhere else; the target as it stood each day.
  const fedDays = rows.filter((r) => r.t.bottles > 0 || r.t.nurseMl > 0);
  const fedMl = rows.reduce((s, r) => s + r.t.fedMl, 0);
  let targetMet = 0;
  let targetDays = 0;
  for (const r of fedDays) {
    const w = asOf(i.growth, r.day, (g) => !!g.weight_g)?.weight_g ?? i.birthWeightG;
    const target = targetOf(i.feedTargetMl, w);
    if (!target) continue;
    targetDays++;
    if (isMet(r.t.fedMl, target.ml)) targetMet++;
  }
  const feed = best(rows, (r) => r.t.bottles, (r) => r.t.fedMl);
  const diaper = best(rows, (r) => r.t.diapers, (r) => r.t.dirty);

  // The two caregivers: who changed and who gave bottles (pumping and nursing go to one of them, so they're left out).
  const roleOf = new Map(i.caregivers.map((c) => [c.id, c.role]));
  const team = { names: { a: 'Caregiver 1', b: 'Caregiver 2' }, diapers: { a: 0, b: 0 }, bottles: { a: 0, b: 0 } };
  for (const c of i.caregivers) if (c.role === 'a' || c.role === 'b') team.names[c.role] = c.name || team.names[c.role];
  for (const e of inMonth) {
    const role = roleOf.get(e.caregiver_id ?? -1);
    if (role !== 'a' && role !== 'b') continue;
    if (e.kind === 'diaper') team.diapers[role]++;
    if (e.kind === 'bottle') team.bottles[role]++;
  }

  const pumps = inMonth.filter((e) => e.kind === 'pump');
  const pumpDay = best(rows.map((r) => ({ day: r.day, ml: r.t.pumpedMl })), (r) => r.ml);

  // Growth: from where they stood when the month began (birth for Month 1) to their last measurement in it.
  const within = i.growth.filter((g) => g.measured_on >= start && g.measured_on <= end);
  const lastW = asOf(within, end, (g) => !!g.weight_g);
  const lastL = asOf(within, end, (g) => !!g.length_mm);
  const before = (has: (g: RecapInput['growth'][number]) => boolean) => asOf(i.growth.filter((g) => g.measured_on < start), addDays(start, -1), has);
  const firstIn = (has: (g: RecapInput['growth'][number]) => boolean) => within.filter(has).sort((x, y) => x.measured_on.localeCompare(y.measured_on))[0] ?? null;
  const fromW = n === 1 && i.birthWeightG ? i.birthWeightG : (before((g) => !!g.weight_g) ?? firstIn((g) => !!g.weight_g))?.weight_g ?? null;
  const fromL = n === 1 && i.birthLengthMm ? i.birthLengthMm : (before((g) => !!g.length_mm) ?? firstIn((g) => !!g.length_mm))?.length_mm ?? null;
  const growth = lastW || lastL
    ? { weightFromG: lastW ? fromW : null, weightToG: lastW?.weight_g ?? null, lengthFromMm: lastL ? fromL : null, lengthToMm: lastL?.length_mm ?? null }
    : null;

  const stickers = new Set(STICKERS.map((s) => s.key));
  const text = new Map(MILESTONES.map((m) => [m.key, m.text]));
  const milestones = i.milestones
    .filter((m) => m.achieved_on && m.achieved_on >= start && m.achieved_on <= end && text.has(m.key))
    .sort((a, b) => a.achieved_on!.localeCompare(b.achieved_on!))
    .map((m) => ({ key: m.key, text: text.get(m.key)!, on: m.achieved_on!, sticker: stickers.has(m.key) }));

  return {
    n, start, end, days: days.length,
    fed: { ml: fedMl, bottles: rows.reduce((s, r) => s + r.t.bottles, 0), perDayMl: fedDays.length ? fedMl / fedDays.length : 0, targetMet, targetDays },
    feedDay: feed ? { day: feed.day, ml: feed.t.fedMl, bottles: feed.t.bottles } : null,
    diapers: { total: rows.reduce((s, r) => s + r.t.diapers, 0), wet: rows.reduce((s, r) => s + r.t.wet, 0), dirty: rows.reduce((s, r) => s + r.t.dirty, 0) },
    diaperDay: diaper ? { day: diaper.day, count: diaper.t.diapers } : null,
    team,
    pump: { ml: pumps.reduce((s, e) => s + pumpMl(e), 0), sessions: pumps.length, bestDay: pumpDay, freezerMl: i.freezerMl, by: pumpedBy(pumps, i.caregivers) },
    growth,
    milestones,
  };
}

/** Who did most of the pumping, by name (null if none is tagged). */
function pumpedBy(pumps: LogEvent[], caregivers: RecapInput['caregivers']): string | null {
  const n = new Map<number, number>();
  for (const e of pumps) if (e.caregiver_id != null) n.set(e.caregiver_id, (n.get(e.caregiver_id) ?? 0) + 1);
  const top = [...n].sort((a, b) => b[1] - a[1])[0];
  return top ? caregivers.find((c) => c.id === top[0])?.name ?? null : null;
}
