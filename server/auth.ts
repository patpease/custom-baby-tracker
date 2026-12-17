// Device pairing. Each phone holds a long random token; the database keeps only
// its SHA-256. New phones join with a short-lived 6-digit code issued by an
// already-paired phone (or, for the very first phone, the SETUP_CODE secret).
import type { Env } from './env';

export async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]!);
}

/** Constant-time string compare, so the setup code can't be guessed by timing. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface Device { id: number; kind: 'phone' | 'shortcut'; caregiver_id: number | null }

/** The phone (or Siri Shortcuts key) a request comes from, if its token is known. */
export async function deviceFromRequest(req: Request, env: Env): Promise<Device | null> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const row = await env.DB.prepare('SELECT id, kind, caregiver_id FROM devices WHERE token_hash = ?')
    .bind(await sha256(token))
    .first<Device>();
  if (!row) return null;
  await env.DB.prepare("UPDATE devices SET last_seen = datetime('now') WHERE id = ?").bind(row.id).run();
  return row;
}

/** A new Siri Shortcuts key for this phone's owner, replacing their old one. Shown once. */
export async function newShortcutKey(env: Env, deviceId: number): Promise<string> {
  const who = await env.DB.prepare('SELECT c.id, c.name FROM devices d JOIN caregivers c ON c.id = d.caregiver_id WHERE d.id = ?')
    .bind(deviceId)
    .first<{ id: number; name: string }>();
  const token = randomToken();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM devices WHERE kind = 'shortcut' AND caregiver_id IS ?").bind(who?.id ?? null),
    env.DB.prepare("INSERT INTO devices (label, token_hash, caregiver_id, kind) VALUES (?, ?, ?, 'shortcut')")
      .bind(`${who?.name ?? 'Family'}’s Siri Shortcuts`.slice(0, 40), await sha256(token), who?.id ?? null),
  ]);
  return token;
}

export function isBackupRequest(req: Request, env: Env): boolean {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  return !!env.BACKUP_TOKEN && safeEqual(token, env.BACKUP_TOKEN);
}

const MAX_FAILURES = 5;

/** Returns a new device token, or null if the code is wrong or expired.
 *  `role` says whose phone it is (caregiver slot a or b), so its entries are tagged. */
export async function pair(code: string, role: string, env: Env): Promise<string | null> {
  code = code.trim();
  // The setup code only bootstraps: it works while no phone is paired (first
  // install, or after a restore), then goes dormant.
  let ok = false;
  if (env.SETUP_CODE && code.length > 6 && safeEqual(code, env.SETUP_CODE)) {
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM devices WHERE kind = 'phone'").first<{ n: number }>();
    ok = n!.n === 0;
  }
  await env.DB.prepare("DELETE FROM pair_codes WHERE expires_at < datetime('now')").run();
  if (!ok && /^\d{6}$/.test(code)) {
    const hash = await sha256(code);
    const row = await env.DB.prepare('DELETE FROM pair_codes WHERE code_hash = ? RETURNING code_hash')
      .bind(hash)
      .first();
    ok = !!row;
  }
  if (!ok) {
    // Brute-force guard: every wrong guess counts against all live codes, and a
    // code that has absorbed five wrong guesses is thrown away.
    await env.DB.batch([
      env.DB.prepare('UPDATE pair_codes SET failures = failures + 1'),
      env.DB.prepare('DELETE FROM pair_codes WHERE failures >= ?').bind(MAX_FAILURES),
    ]);
    return null;
  }
  const who = await env.DB.prepare('SELECT id, name FROM caregivers WHERE role = ?')
    .bind(role === 'b' ? 'b' : 'a')
    .first<{ id: number; name: string }>();
  const token = randomToken();
  await env.DB.prepare('INSERT INTO devices (label, token_hash, caregiver_id) VALUES (?, ?, ?)')
    .bind(`${who?.name ?? 'Family'}’s iPhone`.slice(0, 40), await sha256(token), who?.id ?? null)
    .run();
  return token;
}

export async function newPairCode(env: Env): Promise<string> {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  const code = String(n).padStart(6, '0');
  await env.DB.prepare(
    "INSERT OR REPLACE INTO pair_codes (code_hash, expires_at) VALUES (?, datetime('now', '+10 minutes'))",
  )
    .bind(await sha256(code))
    .run();
  return code;
}
