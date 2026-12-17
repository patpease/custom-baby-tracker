// Backups: everything needed to rebuild the tracker, minus secrets
// (phone tokens, pairing codes) and the change log. Photos are listed by key;
// the nightly job downloads each one with the backup token. Restore only ever
// works on an EMPTY database, so it can never overwrite real data.
import type { Env } from './env';
import { HttpError, body } from './http';
import { BACKUP_TABLES, BACKUP_VERSION, PHOTO_KEY_RE, photoKeys, restoreSql, type Backup } from '../shared/backup.ts';

export async function exportAll(env: Env): Promise<Backup> {
  const results = await env.DB.batch(BACKUP_TABLES.map((t) => env.DB.prepare(`SELECT * FROM ${t} ORDER BY rowid`)));
  const tables = Object.fromEntries(BACKUP_TABLES.map((t, i) => [t, results[i].results])) as Backup['tables'];
  return { app: 'baby-tracker', version: BACKUP_VERSION, exported_at: new Date().toISOString(), tables, photos: photoKeys(tables) };
}

async function assertEmpty(env: Env) {
  const r = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM events) + (SELECT COUNT(*) FROM stash) + (SELECT COUNT(*) FROM growth)
      + (SELECT COUNT(*) FROM milestones) + (SELECT COUNT(*) FROM milestone_photos) + (SELECT COUNT(*) FROM doses) + (SELECT COUNT(*) FROM temps) + (SELECT COUNT(*) FROM visits) + (SELECT COUNT(*) FROM vaccine_doses) AS n`,
  ).first<{ n: number }>();
  if (r!.n > 0) throw new HttpError(409, 'Restore only works on an empty tracker (it never overwrites data)');
}

export async function restorePhoto(req: Request, env: Env, key: string) {
  await assertEmpty(env);
  if (!PHOTO_KEY_RE.test(key)) throw new HttpError(400, 'Bad photo key');
  const type = req.headers.get('content-type') ?? 'image/jpeg';
  await env.PHOTOS.put(key, await req.arrayBuffer(), { httpMetadata: { contentType: type } });
  return { ok: true };
}

export async function restoreTables(req: Request, env: Env) {
  await assertEmpty(env);
  const data = await body<Backup>(req);
  if (data?.app !== 'baby-tracker' || !data.tables) throw new HttpError(400, 'Not a backup from this app');
  // Only columns that really exist in each table are written.
  const cols = new Map<string, Set<string>>();
  for (const t of BACKUP_TABLES) {
    const info = await env.DB.prepare(`PRAGMA table_info(${t})`).all<{ name: string }>();
    cols.set(t, new Set(info.results.map((c) => c.name)));
  }
  const rows = restoreSql(data, cols);
  const stmts = rows.map((s) => env.DB.prepare(s.sql).bind(...s.args));
  stmts.push(env.DB.prepare("INSERT INTO changes (area) VALUES ('log'), ('stash'), ('growth'), ('milestones'), ('health'), ('baby'), ('settings')"));
  await env.DB.batch(stmts); // one transaction: all or nothing
  return { ok: true, rows: rows.length };
}
