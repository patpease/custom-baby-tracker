// The log API: events (bottle, pump, nurse, diaper, activity, sleep) and the milk
// stash. Everything is addressed by the client_id the phone made, so a change
// sent twice (offline retries) lands once. Checks live in shared/log.ts.
import type { Env } from './env';
import { touch } from './changes';
import { HttpError } from './http';
import {
  applyTimer, BAG_FIELDS, canRestart, EVENT_FIELDS, LogError, validateBag, validateEvent,
  type LogEvent, type StashBag, type TimerOp,
} from '../shared/log.ts';
import { stashNow } from '../shared/stash.ts';

export const EVENT_COLS = ['client_id', 'kind', ...EVENT_FIELDS, 'deleted'] as const;
export const BAG_COLS = ['client_id', ...BAG_FIELDS, 'used_at', 'used_by_cid', 'deleted'] as const;

/** Pumping and nursing belong to the caregiver set in Settings (`feeding_parent`), whichever phone (or Siri key) logs them; 'any' leaves Who as picked. */
const FEEDING = new Set(['pump', 'nurse']);
async function withOwner(env: Env, events: LogEvent[]): Promise<LogEvent[]> {
  if (!events.some((e) => FEEDING.has(e.kind))) return events;
  const owner = await env.DB.prepare("SELECT c.id FROM caregivers c JOIN settings s ON s.key = 'feeding_parent' AND s.value = c.role").first<{ id: number }>();
  return owner ? events.map((e) => (FEEDING.has(e.kind) ? { ...e, caregiver_id: owner.id } : e)) : events;
}

const check = <T>(fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof LogError) throw new HttpError(400, e.message);
    throw e;
  }
};

async function getEvent(env: Env, cid: string): Promise<LogEvent> {
  const row = await env.DB.prepare(`SELECT ${EVENT_COLS.join(', ')} FROM events WHERE client_id = ?`).bind(cid).first<LogEvent>();
  if (!row) throw new HttpError(404, 'That entry wasn’t found. It may have been deleted on the other phone.');
  return row;
}

const writeEvent = (env: Env, e: LogEvent) =>
  env.DB.prepare(`UPDATE events SET ${EVENT_FIELDS.map((f) => `${f} = ?`).join(', ')}, deleted = ?, updated_at = datetime('now') WHERE client_id = ?`)
    .bind(...EVENT_FIELDS.map((f) => e[f]), e.deleted, e.client_id);

/** Entries from `from` (to `to`, if given), anything still running, and the stash. */
export async function listLog(env: Env, from: string, to = '') {
  const since = Number.isFinite(Date.parse(from)) ? new Date(from).toISOString() : new Date(Date.now() - 3 * 86_400_000).toISOString();
  const until = Number.isFinite(Date.parse(to)) ? new Date(to).toISOString() : '9999';
  const [events, bags] = await env.DB.batch([
    env.DB.prepare(`SELECT ${EVENT_COLS.join(', ')} FROM events WHERE deleted = 0 AND ((started_at >= ? AND started_at < ?) OR running = 1) ORDER BY started_at`).bind(since, until),
    // Stash rows the pools need (shared/stash.ts): recent milk and tosses, and every freezer bag not yet thawed.
    env.DB.prepare(`SELECT ${BAG_COLS.join(', ')} FROM stash WHERE deleted = 0 AND (pumped_at >= ?1 OR thawed_at >= ?1 OR (place = 'freezer' AND thawed_at IS NULL AND used_at IS NULL AND spent_at IS NULL)) ORDER BY pumped_at`)
      .bind(new Date(Date.now() - 15 * 86_400_000).toISOString()),
  ]);
  return { events: events.results as unknown as LogEvent[], bags: bags.results as unknown as StashBag[], since };
}

export async function createEvent(env: Env, deviceId: number, input: unknown) {
  const [e] = await withOwner(env, [check(() => validateEvent(input))]);
  const cols = ['client_id', 'kind', ...EVENT_FIELDS, 'device_id'];
  const stmts = [
    env.DB.prepare(`INSERT INTO events (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) ON CONFLICT(client_id) DO NOTHING`)
      .bind(e.client_id, e.kind, ...EVENT_FIELDS.map((f) => e[f]), deviceId),
    touch(env, 'log'),
  ];
  // A bottle changes what's in the stash pools (worked out on the phones).
  if (e.kind === 'bottle') stmts.push(touch(env, 'stash'));
  await env.DB.batch(stmts);
  return { client_id: e.client_id };
}

export async function updateEvent(env: Env, cid: string, patch: Record<string, unknown>) {
  const cur = await getEvent(env, cid);
  const merged: Record<string, unknown> = { ...cur };
  for (const f of EVENT_FIELDS) if (f in patch) merged[f] = patch[f];
  const [e] = await withOwner(env, [{ ...check(() => validateEvent(merged)), deleted: cur.deleted }]);
  const stmts = [writeEvent(env, e), touch(env, 'log')];
  // A bottle changes what's in the stash pools (worked out on the phones).
  if (e.kind === 'bottle') stmts.push(touch(env, 'stash'));
  await env.DB.batch(stmts);
  return { ok: true };
}

export async function setDeleted(env: Env, cid: string, deleted: 0 | 1) {
  const cur = await getEvent(env, cid);
  const e = { ...cur, deleted };
  const stmts = [writeEvent(env, e), touch(env, 'log')];
  // A bottle changes what's in the stash pools (worked out on the phones).
  if (e.kind === 'bottle') stmts.push(touch(env, 'stash'));
  await env.DB.batch(stmts);
  return { ok: true };
}

const TIMER_ACTIONS = ['pause', 'resume', 'switch', 'stop', 'restart'];
export async function timer(env: Env, cid: string, input: Record<string, unknown>) {
  if (!TIMER_ACTIONS.includes(String(input.action))) throw new HttpError(400, 'Unknown timer step');
  const at = Date.parse(String(input.at));
  if (!Number.isFinite(at) || at > Date.now() + 10 * 60_000) throw new HttpError(400, 'That time doesn’t look right');
  if (input.action === 'switch' && input.to !== 'left' && input.to !== 'right') throw new HttpError(400, 'Switch to left or right');
  const op = { ...input, at: new Date(at).toISOString() } as TimerOp;
  const cur = await getEvent(env, cid);
  if (op.action === 'restart' && !cur.running) {
    // Only the latest of its kind, soon after it stopped, with no other timer of that kind going.
    const { results } = await env.DB.prepare(`SELECT ${EVENT_COLS.join(', ')} FROM events WHERE kind = ? AND deleted = 0 AND client_id != ? AND (running = 1 OR started_at > ?)`)
      .bind(cur.kind, cid, cur.started_at).all<LogEvent>();
    if (!canRestart(cur, results, Date.parse(op.at))) throw new HttpError(409, 'That timer can’t be restarted now');
  }
  const next = applyTimer(cur, op);
  if (next === cur) return { ok: true };
  await env.DB.batch([writeEvent(env, next), touch(env, 'log')]);
  return { ok: true };
}

// ── stash ───────────────────────────────────────────────────────────────────
export async function createBag(env: Env, input: unknown) {
  const b = check(() => validateBag(input));
  const cols = ['client_id', ...BAG_FIELDS];
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO stash (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) ON CONFLICT(client_id) DO NOTHING`)
      .bind(b.client_id, ...BAG_FIELDS.map((f) => b[f])),
    touch(env, 'stash'),
  ]);
  return { client_id: b.client_id };
}

export async function updateBag(env: Env, cid: string, patch: Record<string, unknown>) {
  const cur = await env.DB.prepare(`SELECT ${BAG_COLS.join(', ')} FROM stash WHERE client_id = ?`).bind(cid).first<StashBag>();
  if (!cur) throw new HttpError(404, 'That bag wasn’t found');
  const merged: Record<string, unknown> = { ...cur };
  for (const f of BAG_FIELDS) if (f in patch) merged[f] = patch[f];
  const b = check(() => validateBag(merged));
  await env.DB.batch([
    env.DB.prepare(`UPDATE stash SET ${BAG_FIELDS.map((f) => `${f} = ?`).join(', ')}, updated_at = datetime('now') WHERE client_id = ?`)
      .bind(...BAG_FIELDS.map((f) => b[f]), cid),
    touch(env, 'stash'),
  ]);
  return { ok: true };
}

export async function setBagDeleted(env: Env, cid: string, deleted: 0 | 1) {
  const res = await env.DB.batch([
    env.DB.prepare("UPDATE stash SET deleted = ?, updated_at = datetime('now') WHERE client_id = ?").bind(deleted, cid),
    touch(env, 'stash'),
  ]);
  if (!res[0].meta.changes) throw new HttpError(404, 'That bag wasn’t found');
  return { ok: true };
}

// ── importing history ───────────────────────────────────────────────────────
const MAX_IMPORT = 500; // per request; the phone sends a long history in parts

/**
 * Adds imported entries. Each is checked like a new entry; ones already here
 * (same id, from an earlier import) and ones that look like something already
 * logged in this app (same kind within a minute) are left out. Imported ids
 * start with the source (`hb-` for Huckleberry).
 */
export async function importEvents(env: Env, deviceId: number, input: { events?: unknown }) {
  const list = Array.isArray(input?.events) ? input.events : [];
  if (!list.length) throw new HttpError(400, 'Nothing to import');
  if (list.length > MAX_IMPORT) throw new HttpError(413, `Send at most ${MAX_IMPORT} entries at a time`);
  const events = await withOwner(env, list.map((x) => check(() => validateEvent(x))));
  if (events.some((e) => e.running || e.stash_cid || e.from_stash)) throw new HttpError(400, 'Imported entries can’t be timers or use the stash');
  const cols = ['client_id', 'kind', ...EVENT_FIELDS, 'device_id'];
  const stmts = events.map((e) =>
    env.DB.prepare(
      `INSERT INTO events (${cols.join(', ')}) SELECT ${cols.map(() => '?').join(', ')}
        WHERE NOT EXISTS (SELECT 1 FROM events WHERE kind = ? AND deleted = 0 AND client_id NOT LIKE 'hb-%'
          AND ABS(julianday(started_at) - julianday(?)) * 1440 < 1)
        ON CONFLICT(client_id) DO NOTHING`,
    ).bind(e.client_id, e.kind, ...EVENT_FIELDS.map((f) => e[f]), deviceId, e.kind, e.started_at),
  );
  const results = await env.DB.batch([...stmts, touch(env, 'log')]);
  const added = results.slice(0, events.length).reduce((n, r) => n + (r.meta?.changes ?? 0), 0);
  return { added, existing: events.length - added };
}

/**
 * The milk stash right now: every stash row and every bottle that took from
 * it, replayed in time order (shared/stash.ts). The whole history, so nothing
 * a bottle drank can look untouched.
 */
export async function stashState(env: Env) {
  const [bags, bottles] = await env.DB.batch([
    env.DB.prepare(`SELECT ${BAG_COLS.join(', ')} FROM stash WHERE deleted = 0`),
    env.DB.prepare("SELECT kind, deleted, running, amount_ml, started_at, from_stash, stash_cid FROM events WHERE kind = 'bottle' AND deleted = 0 AND running = 0 AND (from_stash = 1 OR stash_cid IS NOT NULL)"),
  ]);
  return stashNow(bags.results as unknown as StashBag[], bottles.results as unknown as LogEvent[]);
}
