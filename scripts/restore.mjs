// Restores a backup (from the baby-tracker-data repo, or a file from
// Settings → Download a backup) into an EMPTY tracker.
//
//   BACKUP_TOKEN=… node scripts/restore.mjs ../baby-tracker-data [https://your-domain.example]
//   BACKUP_TOKEN=… node scripts/restore.mjs ~/Downloads/baby-tracker-2026-01-31.json
//
// The API refuses if there are already entries, stash bags, measurements or
// milestones, so this can never overwrite real data. Photos come from a
// `photos/` folder next to the JSON (the downloaded file has none).
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [src, base = 'https://your-domain.example'] = process.argv.slice(2);
const token = process.env.BACKUP_TOKEN;
if (!src || !token) {
  console.error('usage: BACKUP_TOKEN=… node scripts/restore.mjs <backup dir or .json> [base url]');
  process.exit(1);
}
const file = statSync(src).isDirectory() ? join(src, 'tracker.json') : src;
const dir = dirname(file);
const backup = JSON.parse(readFileSync(file, 'utf8'));
if (backup.app !== 'baby-tracker') throw new Error(`${file} isn't a backup from this app`);
const auth = { Authorization: `Bearer ${token}` };
const types = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

let n = 0;
for (const key of backup.photos ?? []) {
  const photo = join(dir, 'photos', key);
  if (!existsSync(photo)) {
    console.warn(`  missing photo ${key}, skipping`);
    continue;
  }
  const r = await fetch(`${base}/api/restore/photos/${key}`, {
    method: 'PUT',
    headers: { ...auth, 'Content-Type': types[key.split('.').pop()] ?? 'image/jpeg' },
    body: readFileSync(photo),
  });
  if (!r.ok) throw new Error(`photo ${key}: ${r.status} ${await r.text()}`);
  n++;
}
console.log(`photos restored: ${n}`);

const r = await fetch(`${base}/api/restore`, {
  method: 'POST',
  headers: { ...auth, 'Content-Type': 'application/json' },
  body: JSON.stringify(backup),
});
console.log(r.status, await r.text());
if (!r.ok) process.exit(1);
