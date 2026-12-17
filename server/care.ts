// Health, part 2: temperatures, doctor visits and vaccine doses (rules in
// shared/care.ts). Each is saved whole by the id the phone made, so sending
// it twice is safe, and soft-deleted for Undo.
import type { Env } from './env';
import { touch } from './changes';
import { HttpError } from './http';
import { CareError, validateTemp, validateVaccineDose, validateVisit } from '../shared/care.ts';

const check = <T>(fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof CareError) throw new HttpError(400, e.message);
    throw e;
  }
};
const today = () => new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10); // allow for time zones ahead of UTC

const TABLES = {
  temps: ['taken_at', 'tz_offset', 'temp_c', 'temp_unit', 'method', 'symptoms', 'note', 'caregiver_id'],
  visits: ['kind', 'well_key', 'visit_on', 'visit_time', 'doctor', 'questions', 'notes', 'screenings', 'growth_cid', 'done'],
  vaccine_doses: ['vaccine', 'dose_no', 'name', 'given_on', 'visit_cid', 'reaction', 'note'],
} as const;
export type CareTable = keyof typeof TABLES;
export const isCareTable = (t: string): t is CareTable => t in TABLES;

export async function listCare(env: Env) {
  const since = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const [temps, visits, vaccines] = await env.DB.batch([
    env.DB.prepare(`SELECT client_id, ${TABLES.temps.join(', ')}, deleted FROM temps WHERE deleted = 0 AND taken_at >= ? ORDER BY taken_at`).bind(since),
    env.DB.prepare(`SELECT client_id, ${TABLES.visits.join(', ')}, deleted FROM visits WHERE deleted = 0 ORDER BY visit_on`),
    env.DB.prepare(`SELECT client_id, ${TABLES.vaccine_doses.join(', ')}, deleted FROM vaccine_doses WHERE deleted = 0 ORDER BY given_on`),
  ]);
  return { temps: temps.results, visits: visits.results, vaccines: vaccines.results };
}

/** Creates or replaces one record. Temperatures are tagged with whoever took them, or this phone's owner. */
export async function saveCare(env: Env, table: CareTable, deviceId: number, input: Record<string, unknown>) {
  const row: Record<string, unknown> = check(() =>
    table === 'temps' ? validateTemp(input) : table === 'visits' ? validateVisit(input) : validateVaccineDose(input, today()),
  ) as unknown as Record<string, unknown>;
  if (table === 'temps' && row.caregiver_id === null) {
    const me = await env.DB.prepare('SELECT caregiver_id FROM devices WHERE id = ?').bind(deviceId).first<{ caregiver_id: number | null }>();
    row.caregiver_id = me?.caregiver_id ?? null;
  }
  const cols = TABLES[table];
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO ${table} (client_id, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})
       ON CONFLICT(client_id) DO UPDATE SET ${cols.map((c) => `${c} = excluded.${c}`).join(', ')}, deleted = 0, updated_at = datetime('now')`,
    ).bind(row.client_id, ...cols.map((c) => row[c] ?? null)),
    touch(env, 'health'),
  ]);
  return { client_id: row.client_id };
}

export async function setCareDeleted(env: Env, table: CareTable, cid: string, deleted: 0 | 1) {
  const r = await env.DB.batch([
    env.DB.prepare(`UPDATE ${table} SET deleted = ?, updated_at = datetime('now') WHERE client_id = ?`).bind(deleted, cid),
    touch(env, 'health'),
  ]);
  if (!r[0].meta.changes) throw new HttpError(404, 'That wasn’t found');
  return { ok: true };
}
