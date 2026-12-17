// Growth measurements API. Addressed by client_id like the log.
import type { Env } from './env';
import { touch } from './changes';
import { HttpError } from './http';
import { GROWTH_FIELDS, GrowthError, validateGrowth, type Growth } from '../shared/growth.ts';

const COLS = ['client_id', ...GROWTH_FIELDS] as const;
// A day of slack either side of UTC, since phones send their own local date.
const latestToday = () => new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);
const check = (input: unknown) => {
  try {
    return validateGrowth(input, latestToday());
  } catch (e) {
    if (e instanceof GrowthError) throw new HttpError(400, e.message);
    throw e;
  }
};

export async function listGrowth(env: Env) {
  const r = await env.DB.prepare(`SELECT ${COLS.join(', ')} FROM growth WHERE deleted = 0 ORDER BY measured_on, id`).all<Growth>();
  return { growth: r.results };
}

export async function saveGrowth(env: Env, input: unknown) {
  const g = check(input);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO growth (${COLS.join(', ')}) VALUES (${COLS.map(() => '?').join(', ')})
      ON CONFLICT(client_id) DO UPDATE SET ${GROWTH_FIELDS.map((f) => `${f} = excluded.${f}`).join(', ')}, deleted = 0, updated_at = datetime('now')`)
      .bind(...COLS.map((c) => g[c])),
    touch(env, 'growth'),
  ]);
  return { client_id: g.client_id };
}

export async function deleteGrowth(env: Env, cid: string, deleted: 0 | 1) {
  const res = await env.DB.batch([
    env.DB.prepare("UPDATE growth SET deleted = ?, updated_at = datetime('now') WHERE client_id = ?").bind(deleted, cid),
    touch(env, 'growth'),
  ]);
  if (!res[0].meta.changes) throw new HttpError(404, 'That measurement wasn’t found');
  return { ok: true };
}
