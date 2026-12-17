// Health: the medicines list and the doses given (Baby → Health, the Today
// cards, Siri). Rules are in shared/health.ts.
import type { Env } from './env';
import { touch } from './changes';
import { HttpError } from './http';
import { HealthError, validateDose, validateMedicine, type Dose, type Medicine } from '../shared/health.ts';

const check = <T>(fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof HealthError) throw new HttpError(400, e.message);
    throw e;
  }
};
const DOSE_COLS = 'client_id, medicine_id, given_at, tz_offset, caregiver_id, note, deleted';
const MED_COLS = 'id, name, dose, schedule, times, every_hours, active, note, sort_order, created_at';

/** The family's time zone: the offset of the newest log entry or dose (US Eastern if none). */
export async function homeOffset(env: Pick<Env, 'DB'>): Promise<number> {
  const r = await env.DB.prepare(
    'SELECT tz_offset FROM (SELECT tz_offset, started_at AS at FROM events WHERE deleted = 0 UNION ALL SELECT tz_offset, given_at FROM doses WHERE deleted = 0) ORDER BY at DESC LIMIT 1',
  ).first<{ tz_offset: number }>();
  return r?.tz_offset ?? -300;
}

export async function listMedicines(env: Pick<Env, 'DB'>): Promise<Medicine[]> {
  return (await env.DB.prepare(`SELECT ${MED_COLS} FROM medicines WHERE deleted = 0 ORDER BY active DESC, sort_order, id`).all<Medicine>()).results;
}

export async function listDoses(env: Pick<Env, 'DB'>, since: string): Promise<Dose[]> {
  // Doses of a removed medicine go with it.
  return (await env.DB.prepare(`SELECT ${DOSE_COLS} FROM doses WHERE deleted = 0 AND given_at >= ? AND medicine_id IN (SELECT id FROM medicines WHERE deleted = 0) ORDER BY given_at`).bind(since).all<Dose>()).results;
}

/** Medicines and the doses since `since` (default: the last 60 days). */
export async function listHealth(env: Env, since: string) {
  const from = Number.isFinite(Date.parse(since)) ? new Date(since).toISOString() : new Date(Date.now() - 60 * 86_400_000).toISOString();
  const [medicines, doses] = await Promise.all([listMedicines(env), listDoses(env, from)]);
  return { medicines, doses, since: from };
}

export async function saveMedicine(env: Env, id: number | null, input: Record<string, unknown>) {
  const m = check(() => validateMedicine(input ?? {}));
  if (id === null) {
    const r = await env.DB.batch([
      env.DB.prepare('INSERT INTO medicines (name, dose, schedule, times, every_hours, active, note, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM medicines)) RETURNING id')
        .bind(m.name, m.dose, m.schedule, m.times, m.every_hours, m.active, m.note),
      touch(env, 'health'),
    ]);
    return { id: (r[0].results[0] as { id: number }).id };
  }
  const r = await env.DB.batch([
    env.DB.prepare("UPDATE medicines SET name = ?, dose = ?, schedule = ?, times = ?, every_hours = ?, active = ?, note = ?, updated_at = datetime('now') WHERE id = ? AND deleted = 0")
      .bind(m.name, m.dose, m.schedule, m.times, m.every_hours, m.active, m.note, id),
    touch(env, 'health'),
  ]);
  if (!r[0].meta.changes) throw new HttpError(404, 'That medicine wasn’t found');
  return { id };
}

/** Logs a dose. Safe to send twice (the phone's id). Tagged with whoever gave it, or this phone's owner. */
export async function giveDose(env: Env, deviceId: number, input: Record<string, unknown>) {
  const d = check(() => validateDose(input ?? {}));
  const med = await env.DB.prepare('SELECT id FROM medicines WHERE id = ? AND deleted = 0').bind(d.medicine_id).first();
  if (!med) throw new HttpError(400, 'That medicine wasn’t found');
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO doses (client_id, medicine_id, given_at, tz_offset, caregiver_id, device_id, note)
       VALUES (?, ?, ?, ?, COALESCE(?, (SELECT caregiver_id FROM devices WHERE id = ?)), ?, ?) ON CONFLICT(client_id) DO NOTHING`,
    ).bind(d.client_id, d.medicine_id, d.given_at, d.tz_offset, d.caregiver_id, deviceId, deviceId, d.note),
    touch(env, 'health'),
  ]);
  return { client_id: d.client_id };
}

export async function updateDose(env: Env, cid: string, patch: Record<string, unknown>) {
  const cur = await env.DB.prepare(`SELECT ${DOSE_COLS} FROM doses WHERE client_id = ?`).bind(cid).first<Dose>();
  if (!cur) throw new HttpError(404, 'That dose wasn’t found');
  const d = check(() => validateDose({ ...cur, ...patch, client_id: cid, medicine_id: cur.medicine_id }));
  await env.DB.batch([
    env.DB.prepare("UPDATE doses SET given_at = ?, tz_offset = ?, caregiver_id = ?, note = ?, updated_at = datetime('now') WHERE client_id = ?")
      .bind(d.given_at, d.tz_offset, d.caregiver_id, d.note, cid),
    touch(env, 'health'),
  ]);
  return { ok: true };
}

/** Removes a medicine (and so its doses from view); restoring brings both back. */
export async function setMedicineDeleted(env: Env, id: number, deleted: 0 | 1) {
  const r = await env.DB.batch([
    env.DB.prepare("UPDATE medicines SET deleted = ?, updated_at = datetime('now') WHERE id = ?").bind(deleted, id),
    touch(env, 'health'),
  ]);
  if (!r[0].meta.changes) throw new HttpError(404, 'That medicine wasn’t found');
  return { ok: true };
}

export async function setDoseDeleted(env: Env, cid: string, deleted: 0 | 1) {
  await env.DB.batch([
    env.DB.prepare("UPDATE doses SET deleted = ?, updated_at = datetime('now') WHERE client_id = ?").bind(deleted, cid),
    touch(env, 'health'),
  ]);
  return { ok: true };
}
