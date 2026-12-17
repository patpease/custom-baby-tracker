// Milestones: when they reached each checklist item, a note, and photos.
import type { Env } from './env';
import { touch } from './changes';
import { HttpError } from './http';
import { PHOTO_KEY_RE } from './photos';
import { isMilestoneKey } from '../shared/milestones.ts';

const isYmd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

export async function listMilestones(env: Env) {
  const [ms, ph] = await env.DB.batch([
    env.DB.prepare('SELECT key, achieved_on, note, caregiver_id FROM milestones'),
    env.DB.prepare('SELECT client_id, milestone_key, photo_key, created_at FROM milestone_photos WHERE deleted = 0 ORDER BY id'),
  ]);
  return { milestones: ms.results, photos: ph.results };
}

export async function saveMilestone(env: Env, key: string, input: Record<string, unknown>, deviceId: number) {
  if (!isMilestoneKey(key)) throw new HttpError(404, 'That milestone isn’t on the checklist');
  const on = input.achieved_on === null || input.achieved_on === '' || input.achieved_on === undefined ? null : String(input.achieved_on);
  if (on !== null && !isYmd(on)) throw new HttpError(400, 'That date doesn’t look right');
  if (on !== null && on > new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10)) throw new HttpError(400, 'That date is in the future');
  const note = input.note ? String(input.note).trim().slice(0, 1000) || null : null;
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO milestones (key, achieved_on, note, caregiver_id) VALUES (?, ?, ?, (SELECT caregiver_id FROM devices WHERE id = ?))
      ON CONFLICT(key) DO UPDATE SET achieved_on = excluded.achieved_on, note = excluded.note, updated_at = datetime('now')`)
      .bind(key, on, note, deviceId),
    touch(env, 'milestones'),
  ]);
  return { ok: true };
}

export async function addMilestonePhoto(env: Env, key: string, input: Record<string, unknown>) {
  if (!isMilestoneKey(key)) throw new HttpError(404, 'That milestone isn’t on the checklist');
  const cid = String(input.client_id ?? '');
  const photo = String(input.photo_key ?? '');
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(cid)) throw new HttpError(400, 'Missing an id from the phone');
  if (!PHOTO_KEY_RE.test(photo)) throw new HttpError(400, 'Upload the photo first');
  await env.DB.batch([
    env.DB.prepare('INSERT INTO milestone_photos (client_id, milestone_key, photo_key) VALUES (?, ?, ?) ON CONFLICT(client_id) DO NOTHING').bind(cid, key, photo),
    touch(env, 'milestones'),
  ]);
  return { ok: true };
}

/** Soft delete, so Undo can bring it back; the file stays in R2. */
export async function setPhotoDeleted(env: Env, cid: string, deleted: 0 | 1) {
  const res = await env.DB.batch([
    env.DB.prepare('UPDATE milestone_photos SET deleted = ? WHERE client_id = ?').bind(deleted, cid),
    touch(env, 'milestones'),
  ]);
  if (!res[0].meta.changes) throw new HttpError(404, 'That photo wasn’t found');
  return { ok: true };
}
