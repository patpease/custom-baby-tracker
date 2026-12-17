// What a backup holds, and how one is loaded back (shared so it can be tested;
// server/backup.ts does the reading and writing).

/** Photo keys in R2: a UUID and the image type. */
export const PHOTO_KEY_RE = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

/** In insert order, so foreign keys are satisfied on restore. */
export const BACKUP_TABLES = ['caregivers', 'baby', 'settings', 'events', 'stash', 'growth', 'milestones', 'milestone_photos', 'medicines', 'doses', 'temps', 'visits', 'vaccine_doses'] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

/** Rows a fresh database already has (from the migrations): restore updates
 *  these in place instead of inserting, keyed on this column. */
const UPSERT_ON: Partial<Record<BackupTable, string>> = { caregivers: 'id', baby: 'id', settings: 'key', medicines: 'id' };

export const BACKUP_VERSION = 1;

export interface Backup {
  app: 'baby-tracker';
  version: number;
  exported_at: string;
  tables: Record<BackupTable, Record<string, unknown>[]>;
  photos: string[];
}

/** Every photo a row points at, including soft-deleted ones (Undo can bring them back). */
export function photoKeys(tables: Partial<Backup['tables']>): string[] {
  const keys = new Set<string>();
  for (const r of tables.milestone_photos ?? []) if (typeof r.photo_key === 'string' && PHOTO_KEY_RE.test(r.photo_key)) keys.add(r.photo_key);
  return [...keys].sort();
}

/** The statements that load a backup, given the columns each table really has. */
export function restoreSql(data: Backup, cols: Map<string, Set<string>>): { sql: string; args: unknown[] }[] {
  const out: { sql: string; args: unknown[] }[] = [];
  for (const t of BACKUP_TABLES) {
    const key = UPSERT_ON[t];
    for (const row of data.tables[t] ?? []) {
      const names = Object.keys(row).filter((k) => cols.get(t)?.has(k));
      if (!names.length) continue;
      const set = names.filter((n) => n !== key).map((n) => `${n} = excluded.${n}`);
      const upsert = key && names.includes(key) ? (set.length ? ` ON CONFLICT(${key}) DO UPDATE SET ${set.join(', ')}` : ' ON CONFLICT DO NOTHING') : '';
      out.push({ sql: `INSERT INTO ${t} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})${upsert}`, args: names.map((n) => row[n] ?? null) });
    }
  }
  return out;
}
