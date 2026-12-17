// Backups round-trip: build a database from the migrations, fill every table,
// export it, restore into a fresh one, and check nothing was lost. Uses
// node:sqlite, which speaks the same SQL as D1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { BACKUP_TABLES, photoKeys, restoreSql, type Backup } from '../shared/backup.ts';

/** Tables deliberately left out: phone tokens, pairing codes, the change log, push subscriptions (tied to a phone) and the push signing key. */
const NOT_BACKED_UP = ['devices', 'pair_codes', 'changes', 'push_subs', 'push_key'];

function freshDb() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of readdirSync('migrations').filter((f) => f.endsWith('.sql')).sort()) db.exec(readFileSync(`migrations/${f}`, 'utf8'));
  return db;
}
const tablesOf = (db: DatabaseSync) =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]).map((r) => r.name);
const dump = (db: DatabaseSync) => Object.fromEntries(BACKUP_TABLES.map((t) => [t, db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all()])) as Backup['tables'];
const columns = (db: DatabaseSync) =>
  new Map(BACKUP_TABLES.map((t) => [t, new Set((db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name))]));

test('every table with family data is in the backup', () => {
  const db = freshDb();
  const missing = tablesOf(db).filter((t) => !NOT_BACKED_UP.includes(t) && !(BACKUP_TABLES as readonly string[]).includes(t));
  assert.deepEqual(missing, [], 'add new tables to BACKUP_TABLES in shared/backup.ts (or to NOT_BACKED_UP here)');
});

test('export then restore into an empty database gives the same data', () => {
  const a = freshDb();
  const photo = '0b6c1a2e-4f5d-4c3b-9a8e-123456789abc.jpg';
  a.exec(`
    UPDATE caregivers SET name = 'Sam' WHERE role = 'a';
    UPDATE baby SET birth_date = '2026-10-01', birth_weight_g = 3401.9, birth_weight_unit = 'lb' WHERE id = 1;
    UPDATE settings SET value = 'ml' WHERE key = 'volume_unit';
    UPDATE settings SET value = '1' WHERE key = 'show_nursing';
    INSERT INTO devices (label, token_hash, caregiver_id) VALUES ('Sam’s iPhone', 'x', 1);
    INSERT INTO events (client_id, kind, started_at, tz_offset, caregiver_id, amount_ml, amount_unit, stash_cid)
      VALUES ('evt-bottle-0001', 'bottle', '2026-11-01T12:00:00Z', -300, 1, 88.72, 'oz', 'bag-000000001');
    INSERT INTO events (client_id, kind, started_at, ended_at, caregiver_id, left_ml, right_ml, pump_unit, deleted)
      VALUES ('evt-pump-00001', 'pump', '2026-11-01T13:00:00Z', '2026-11-01T13:20:00Z', 2, 60, 55.5, 'ml', 1);
    INSERT INTO events (client_id, kind, started_at, caregiver_id, wet, dirty, colour, consistency, note)
      VALUES ('evt-diaper-001', 'diaper', '2026-11-01T14:00:00Z', 2, 1, 1, 'yellow', 'seedy', 'big one');
    INSERT INTO stash (client_id, pump_cid, pumped_at, amount_ml, amount_unit, place, used_at, used_by_cid)
      VALUES ('bag-000000001', 'evt-pump-00001', '2026-10-30T10:00:00Z', 118.29, 'oz', 'freezer', '2026-11-01T12:00:00Z', 'evt-bottle-0001');
    INSERT INTO growth (client_id, measured_on, weight_g, weight_unit, source, caregiver_id) VALUES ('grw-000000001', '2026-11-10', 4200, 'kg', 'doctor', 1);
    INSERT INTO milestones (key, achieved_on, note, caregiver_id) VALUES ('smiles', '2026-11-30', 'At the park', 2);
    INSERT INTO milestone_photos (client_id, milestone_key, photo_key) VALUES ('pho-000000001', 'smiles', '${photo}');
  `);
  const backup: Backup = JSON.parse(JSON.stringify({ app: 'baby-tracker', version: 1, exported_at: '', tables: dump(a), photos: photoKeys(dump(a)) }));
  assert.deepEqual(backup.photos, [photo]);

  const b = freshDb();
  for (const s of restoreSql(backup, columns(b))) b.prepare(s.sql).run(...(s.args as any[]));
  assert.deepEqual(JSON.parse(JSON.stringify(dump(b))), backup.tables);
  // Secrets stay behind.
  assert.equal((b.prepare('SELECT COUNT(*) AS n FROM devices').get() as { n: number }).n, 0);
});

test('restore ignores columns the database doesn’t have', () => {
  const b = freshDb();
  const backup = { app: 'baby-tracker', version: 1, exported_at: '', photos: [], tables: { settings: [{ key: 'volume_unit', value: 'ml', made_up: 'x' }] } } as unknown as Backup;
  const stmts = restoreSql(backup, columns(b));
  assert.equal(stmts.length, 1);
  assert.doesNotMatch(stmts[0].sql, /made_up/);
});
