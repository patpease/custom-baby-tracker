// The milk stash as four pools: Chilling (just pumped, cooling),
// Chilled (the pitcher bottles pour from), Frozen (bags) and Thawing (a bag
// moved to the fridge). Nothing here is stored: what's in each pool is worked
// out from the portions of milk added (stash rows) and what has taken from
// them (bottles, tosses, freezing some), replayed in time order.
//
// Rules:
// - Pumped milk is Chilling for CHILL_MIN, then joins the Chilled pool.
// - A bottle from the fridge takes from the Chilled pool, milk closest to its
//   limit first (thawed milk, then the oldest), then from Chilling if short.
// - A frozen bag is Thawing from "Start thawing" until "Thawed", then joins
//   Chilled with a 24-hour limit.
// - Limits (CDC): fresh in the fridge 4 days; thawed 24 hours; frozen best
//   within 6 months, 12 at most. Milk past its limit stays counted (with a
//   warning) until a bottle uses it or it's tossed; nothing disappears on its
//   own.
// - Fridge total = Chilling + Chilled; freezer total = Frozen + Thawing, feeding
//   milk only. Frozen bags tagged bath, sick or other are "set
//   aside": counted on their own. Bath and other bags never reach the pitcher;
//   "Used" (spent_at) empties them. Sick bags thaw like any other, because
//   thawing one means they're about to drink it. The 6- and 12-month limits are
//   for drinking, so bath and other bags don't warn.
//
// The replay covers the whole history (replaying only the last week
// let milk that older bottles drank look untouched, and the total grew). It
// runs on the server (GET /api/stash) in one pass through time, so it stays
// fast as the history grows.
import { drinkable, type LogEvent, type Purpose, type StashBag } from './log.ts';

export const CHILL_MIN = 60;
const H = 3_600_000;
const DAY = 24 * H;
export const LIMIT = { freshDays: 4, thawedHours: 24, frozenMonths: 6, frozenMaxMonths: 12 };

export type Pool = 'chilling' | 'chilled' | 'frozen' | 'thawing';
export interface Portion {
  bag: StashBag;
  pool: Pool;
  left: number;
  /** Milk that came out of the freezer (24-hour limit). */
  thawed: boolean;
  /** When it should be used by (ms); frozen: the 6-month "best by". */
  limitAt: number;
  expired: boolean;
  /** A frozen bag kept for something other than feeding (bath, sick, other); null for feeding milk and anything out of the freezer. */
  aside: Exclude<Purpose, 'feed'> | null;
}
export interface StashState {
  portions: Portion[];
  ml: Record<Pool, number>;
  fridge: number;
  /** Feeding milk in the freezer (Frozen + Thawing); set-aside bags are in `aside`. */
  freezer: number;
  /** Frozen milk set aside, all told and by what it's for. */
  aside: Record<Exclude<Purpose, 'feed'>, number> & { ml: number };
  /** Fridge milk past its limit, still counted until used or tossed. */
  expiredMl: number;
  /** The next fridge milk to reach its limit within a day. */
  soon: { ml: number; at: number } | null;
  /** The oldest fresh milk in the Chilled pool (its "pumped" time); thawed milk has its own clock. */
  pitcherSince: string | null;
}

const t = (iso: string | null | undefined) => (iso ? Date.parse(iso) : NaN);
const months = (ms: number, n: number) => { const d = new Date(ms); d.setUTCMonth(d.getUTCMonth() + n); return d.getTime(); };

/** Where a portion is at `at`, and its limit. */
function placeAt(b: StashBag, at: number): { pool: Pool; thawed: boolean; limitAt: number } | null {
  const pumped = t(b.pumped_at);
  if (b.place === 'freezer') {
    const start = t(b.thaw_started_at);
    const done = t(b.thawed_at);
    if (Number.isFinite(done) && done <= at) {
      return { pool: 'chilled', thawed: true, limitAt: done + LIMIT.thawedHours * H };
    }
    if (Number.isFinite(start) && start <= at) {
      // Thawing takes about a day in the fridge; after that it's thawed milk with a day to use it.
      return { pool: 'thawing', thawed: false, limitAt: start + 2 * LIMIT.thawedHours * H };
    }
    const poured = t(b.poured_at);
    if (b.from_pool && Number.isFinite(poured) && poured > at) return null;
    if (!b.from_pool && pumped > at) return null;
    return { pool: 'frozen', thawed: false, limitAt: months(pumped, LIMIT.frozenMonths) };
  }
  if (pumped > at) return null;
  return { pool: at < pumped + CHILL_MIN * 60_000 ? 'chilling' : 'chilled', thawed: false, limitAt: pumped + LIMIT.freshDays * DAY };
}

type Step =
  | { at: number; kind: 'arrive'; bag: StashBag }
  | { at: number; kind: 'take'; ml: number; from: 'pool' | string }
  | { at: number; kind: 'used'; cid: string };

/** What's in the stash at `now`, replaying every stash row and bottle in time order. */
export function stashNow(bags: StashBag[], events: Pick<LogEvent, 'kind' | 'deleted' | 'running' | 'amount_ml' | 'started_at' | 'from_stash' | 'stash_cid'>[], now = Date.now()): StashState {
  const milk = bags.filter((b) => !b.deleted && (b.kind ?? 'milk') === 'milk');
  const left = new Map(milk.map((b) => [b.client_id, b.amount_ml]));

  const steps: Step[] = [];
  for (const b of milk) {
    // Milk reaches the fridge pool when pumped, or (from the freezer) when thawed.
    const arrives = b.place === 'freezer' ? t(b.thawed_at) : t(b.pumped_at);
    if (Number.isFinite(arrives) && arrives <= now) steps.push({ at: arrives, kind: 'arrive', bag: b });
    // Bags used whole before pools existed (one bag, one bottle).
    if (b.used_at && t(b.used_at) <= now) steps.push({ at: t(b.used_at), kind: 'used', cid: b.client_id });
    // A bath or other bag used up, straight from the freezer.
    if (b.spent_at && t(b.spent_at) <= now) steps.push({ at: t(b.spent_at), kind: 'used', cid: b.client_id });
    // A freezer bag poured from the pitcher takes that milk from the fridge.
    if (b.from_pool && b.poured_at && t(b.poured_at) <= now) steps.push({ at: t(b.poured_at), kind: 'take', ml: b.amount_ml, from: 'pool' });
  }
  for (const b of bags) if (!b.deleted && b.kind === 'toss' && t(b.pumped_at) <= now) steps.push({ at: t(b.pumped_at), kind: 'take', ml: b.amount_ml, from: 'pool' });
  for (const e of events) {
    if (e.kind !== 'bottle' || e.deleted || e.running || !e.amount_ml) continue;
    const at = t(e.started_at);
    if (!(at <= now)) continue;
    if (e.from_stash) steps.push({ at, kind: 'take', ml: e.amount_ml, from: 'pool' });
    else if (e.stash_cid) steps.push({ at, kind: 'take', ml: e.amount_ml, from: e.stash_cid });
  }
  // In time order; milk that arrives at the same moment is there for a bottle at that moment.
  steps.sort((a, b) => a.at - b.at || (a.kind === 'arrive' ? -1 : b.kind === 'arrive' ? 1 : 0));

  // Fridge milk that still has some left (small: what's in the fridge right now).
  let fridge: { b: StashBag; thawed: boolean; limitAt: number }[] = [];
  for (const k of steps) {
    if (k.kind === 'arrive') {
      const p = placeAt(k.bag, k.at);
      if (p) fridge.push({ b: k.bag, thawed: p.thawed, limitAt: p.limitAt });
      continue;
    }
    if (k.kind === 'used') {
      left.set(k.cid, 0);
    } else if (k.from !== 'pool') {
      const have = left.get(k.from);
      if (have !== undefined) left.set(k.from, Math.max(0, have - k.ml));
    } else {
      // From the fridge: Chilled by limit (thawed and oldest first), then Chilling.
      const chilledAt = (x: (typeof fridge)[number]) => x.thawed || k.at >= t(x.b.pumped_at) + CHILL_MIN * 60_000;
      const order = [...fridge].sort((a, b) => Number(chilledAt(b)) - Number(chilledAt(a)) || a.limitAt - b.limitAt);
      let need = k.ml;
      for (const x of order) {
        if (need <= 0) break;
        const have = left.get(x.b.client_id) ?? 0;
        const take = Math.min(have, need);
        left.set(x.b.client_id, have - take);
        need -= take;
      }
    }
    fridge = fridge.filter((x) => (left.get(x.b.client_id) ?? 0) > 0.01);
  }

  const portions: Portion[] = [];
  const ml: Record<Pool, number> = { chilling: 0, chilled: 0, frozen: 0, thawing: 0 };
  const aside = { ml: 0, bath: 0, sick: 0, other: 0 };
  let expiredMl = 0;
  let pitcherSince: string | null = null;
  for (const b of milk) {
    const l = left.get(b.client_id) ?? 0;
    const p = placeAt(b, now);
    if (!p || l <= 0.01) continue;
    const frozenExpired = p.pool === 'frozen' && now > months(t(b.pumped_at), LIMIT.frozenMaxMonths);
    const purpose = b.purpose ?? 'feed';
    const set = p.pool === 'frozen' && purpose !== 'feed' ? purpose : null;
    const expired = p.pool === 'frozen' ? frozenExpired && drinkable(purpose) : now > p.limitAt;
    portions.push({ bag: b, pool: p.pool, left: l, thawed: p.thawed, limitAt: p.limitAt, expired, aside: set });
    if (set) {
      aside[set] += l;
      aside.ml += l;
      continue;
    }
    ml[p.pool] += l;
    if (expired && p.pool !== 'frozen') expiredMl += l;
    if (p.pool === 'chilled' && !p.thawed && (!pitcherSince || b.pumped_at < pitcherSince)) pitcherSince = b.pumped_at;
  }
  portions.sort((a, b) => a.limitAt - b.limitAt);

  const fridgeSoon = portions.filter((p) => (p.pool === 'chilled' || p.pool === 'chilling') && !p.expired && p.limitAt - now <= DAY);
  const soon = fridgeSoon.length ? { ml: fridgeSoon.filter((p) => p.limitAt === fridgeSoon[0].limitAt).reduce((s, p) => s + p.left, 0), at: fridgeSoon[0].limitAt } : null;

  return { portions, ml, fridge: ml.chilling + ml.chilled, freezer: ml.frozen + ml.thawing, aside, expiredMl, soon, pitcherSince };
}
