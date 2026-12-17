// GET /api/recap/:n — the numbers for Month n's recap, built
// from the log each time (rules in shared/recap.ts).
import type { Env } from './env';
import { HttpError } from './http';
import { BAG_COLS, EVENT_COLS } from './log';
import { getBaby, getUnits, listCaregivers } from './profile';
import { listGrowth } from './growth';
import { homeOffset } from './health';
import { buildRecap, readyMonths, recapPeriod } from '../shared/recap.ts';
import { addDays, keyOfWall, rangeFor } from '../shared/calendar.ts';
import { stashNow } from '../shared/stash.ts';
import type { LogEvent, StashBag } from '../shared/log.ts';

export async function getRecap(env: Env, n: number, now = Date.now()) {
  const baby = await getBaby(env);
  if (!baby.birth_date) throw new HttpError(404, 'Add the birth date first');
  const tz = await homeOffset(env);
  const today = keyOfWall(new Date(now + tz * 60_000));
  if (!Number.isInteger(n) || n < 1 || n > readyMonths(baby.birth_date, today)) throw new HttpError(404, 'That recap isn’t ready yet');
  const { start, end } = recapPeriod(baby.birth_date, n);
  const { from, to } = rangeFor(start, end);
  // The end of the month at home: what was in the freezer then.
  const endAt = Date.parse(`${addDays(end, 1)}T00:00:00Z`) - tz * 60_000;
  const [events, bags, bottles, milestones] = await env.DB.batch([
    env.DB.prepare(`SELECT ${EVENT_COLS.join(', ')} FROM events WHERE deleted = 0 AND running = 0 AND started_at >= ? AND started_at < ?`).bind(from, to),
    env.DB.prepare(`SELECT ${BAG_COLS.join(', ')} FROM stash WHERE deleted = 0`),
    env.DB.prepare("SELECT kind, deleted, running, amount_ml, started_at, from_stash, stash_cid FROM events WHERE kind = 'bottle' AND deleted = 0 AND running = 0 AND (from_stash = 1 OR stash_cid IS NOT NULL)"),
    env.DB.prepare('SELECT key, achieved_on FROM milestones WHERE achieved_on IS NOT NULL'),
  ]);
  const [units, caregivers, growth] = await Promise.all([getUnits(env), listCaregivers(env), listGrowth(env)]);
  const before = (iso: string | null | undefined) => !!iso && Date.parse(iso) < endAt;
  const stash = stashNow((bags.results as unknown as StashBag[]).filter((b) => before(b.pumped_at)), bottles.results as unknown as LogEvent[], endAt);
  const recap = buildRecap({
    birth: baby.birth_date, n,
    events: events.results as unknown as LogEvent[],
    growth: growth.growth,
    birthWeightG: baby.birth_weight_g, birthLengthMm: baby.birth_length_mm,
    milestones: milestones.results as { key: string; achieved_on: string }[],
    caregivers: caregivers as unknown as { id: number; role: string; name: string }[],
    feedTargetMl: units.feed_target_ml,
    freezerMl: stash.freezer,
  });
  return { recap, name: baby.name };
}
