// Push reminders: each phone's subscription and what it wants, a test
// notification, and the run the scheduled Worker (cron/index.ts) does every
// 5 minutes. The rules are in shared/reminders.ts, the sending in shared/push.ts.
import type { Env } from './env';
import { HttpError } from './http';
import { getUnits } from './profile';
import { themeOf } from '../shared/themes.ts';
import { EVENT_FIELDS, type LogEvent } from '../shared/log.ts';
import { isPushEndpoint, pushRequest, vapidPublicKey, type PushMessage, type PushSub } from '../shared/push.ts';
import { FEED_CHOICES, PUMP_CHOICES, dueReminders, type ReminderPrefs } from '../shared/reminders.ts';
import { dueMedReminder } from '../shared/health.ts';
import { dueRecap } from '../shared/recap.ts';
import { homeOffset, listDoses, listMedicines } from './health';

/** Who we are, for the push service (Apple wants an https URL or mailto): APP_URL from wrangler.toml [vars]. */
const subjectOf = (env: PushEnv) => (env.APP_URL?.startsWith('https://') ? env.APP_URL : 'mailto:reminders@example.com');

type PushEnv = Pick<Env, 'DB' | 'APP_URL'>;
interface SubRow extends PushSub, ReminderPrefs { device_id: number; med_alert: number; sent_med: string | null; recap_alert: number; sent_recap: string | null }

/** The server's push signing key, made on first use and kept in D1 (not in backups). */
async function vapidKey(env: PushEnv): Promise<JsonWebKey> {
  const row = await env.DB.prepare('SELECT jwk FROM push_key WHERE id = 1').first<{ jwk: string }>();
  if (row) return JSON.parse(row.jwk) as JsonWebKey;
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])) as CryptoKeyPair;
  const { kty, crv, x, y, d } = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
  // Two first uses at once: whichever lands first wins, and both read it back.
  await env.DB.prepare('INSERT INTO push_key (id, jwk) VALUES (1, ?) ON CONFLICT(id) DO NOTHING').bind(JSON.stringify({ kty, crv, x, y, d })).run();
  return vapidKey(env);
}

/** The public key phones subscribe with, and this phone's reminder settings. */
export async function getPush(env: Env, deviceId: number) {
  const row = await env.DB.prepare('SELECT endpoint, feed_minutes, pump_minutes, timer_alert, med_alert, recap_alert FROM push_subs WHERE device_id = ?').bind(deviceId).first();
  return { publicKey: vapidPublicKey(await vapidKey(env)), sub: row ?? null };
}

const choice = (list: readonly number[], v: unknown) => (v === null || v === undefined || v === '' ? null : list.includes(Number(v)) ? Number(v) : undefined);

export async function savePush(env: Env, deviceId: number, b: Record<string, any>) {
  const keys = b.keys ?? {};
  if (!isPushEndpoint(b.endpoint)) throw new HttpError(400, 'That isn’t a push subscription from this phone');
  if (typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string' || keys.p256dh.length > 200 || keys.auth.length > 100) throw new HttpError(400, 'The subscription is missing its keys');
  const feed = choice(FEED_CHOICES, b.feed_minutes);
  const pump = choice(PUMP_CHOICES, b.pump_minutes);
  if (feed === undefined || pump === undefined) throw new HttpError(400, 'Pick one of the reminder times');
  const timer = b.timer_alert === false || b.timer_alert === 0 ? 0 : 1;
  const med = b.med_alert === false || b.med_alert === 0 ? 0 : 1;
  const recap = b.recap_alert === false || b.recap_alert === 0 ? 0 : 1;
  // A changed setting starts fresh, so a reminder that's already due isn't lost.
  await env.DB.prepare(
    `INSERT INTO push_subs (device_id, endpoint, p256dh, auth, feed_minutes, pump_minutes, timer_alert, med_alert, recap_alert) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(device_id) DO UPDATE SET endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth,
       feed_minutes = excluded.feed_minutes, pump_minutes = excluded.pump_minutes, timer_alert = excluded.timer_alert,
       med_alert = excluded.med_alert, recap_alert = excluded.recap_alert, updated_at = datetime('now')`,
  ).bind(deviceId, b.endpoint, keys.p256dh, keys.auth, feed, pump, timer, med, recap).run();
  return { ok: true };
}

export async function deletePush(env: Env, deviceId: number) {
  await env.DB.prepare('DELETE FROM push_subs WHERE device_id = ?').bind(deviceId).run();
  return { ok: true };
}

/** Sends one push; a subscription the push service says is gone is removed. */
async function send(env: PushEnv, sub: SubRow, msg: PushMessage): Promise<number> {
  const { url, init } = await pushRequest(sub, msg, await vapidKey(env), subjectOf(env));
  const res = await fetch(url, init);
  if (res.status === 404 || res.status === 410) await env.DB.prepare('DELETE FROM push_subs WHERE device_id = ?').bind(sub.device_id).run();
  else if (!res.ok) console.error('push', res.status, await res.text().catch(() => ''));
  return res.status;
}

export async function testPush(env: Env, deviceId: number) {
  const sub = await env.DB.prepare('SELECT * FROM push_subs WHERE device_id = ?').bind(deviceId).first<SubRow>();
  if (!sub) throw new HttpError(404, 'Turn reminders on first');
  const status = await send(env, sub, { title: 'Reminders are on', body: `This is how they’ll look. ${themeOf((await getUnits(env)).theme).name} says hi.`, tag: 'test', url: '/#/settings' });
  if (status >= 300) throw new HttpError(502, status === 404 || status === 410 ? 'This phone’s subscription expired. Turn reminders off and on again.' : `The push service said no (${status}). Try again?`);
  return { ok: true };
}

/** The scheduled run: work out what's due for each phone and send it. */
export async function runReminders(env: PushEnv, now = Date.now()) {
  const subs = (await env.DB.prepare('SELECT * FROM push_subs WHERE feed_minutes IS NOT NULL OR pump_minutes IS NOT NULL OR timer_alert = 1 OR med_alert = 1 OR recap_alert = 1').all<SubRow>()).results;
  if (!subs.length) return { sent: 0 };
  const since = new Date(now - 2 * 86_400_000).toISOString();
  const cols = ['client_id', 'kind', ...EVENT_FIELDS, 'deleted'].join(', ');
  const [events, baby] = await env.DB.batch([
    env.DB.prepare(`SELECT ${cols} FROM events WHERE deleted = 0 AND (started_at >= ? OR running = 1)`).bind(since),
    env.DB.prepare('SELECT name, birth_date FROM baby WHERE id = 1'),
  ]);
  const units = await getUnits(env as Env);
  const b0 = baby.results[0] as { name?: string; birth_date?: string | null } | undefined;
  const ctx = { name: b0?.name || 'Your baby', unit: units.volume_unit };
  const [meds, doses, tz] = await Promise.all([listMedicines(env), listDoses(env, since), homeOffset(env)]);
  let sent = 0;
  for (const sub of subs) {
    const med = dueMedReminder(sub, meds, doses, now, tz, ctx.name);
    const recap = dueRecap(sub, b0?.birth_date, now, tz, ctx.name);
    const all = [...dueReminders(sub, events.results as unknown as LogEvent[], now, ctx), ...(med ? [{ kind: 'med' as const, ...med }] : []), ...(recap ? [{ kind: 'recap' as const, ...recap }] : [])];
    for (const due of all) {
      // Mark it first: a reminder that fails to send isn't retried every 5 minutes.
      await env.DB.prepare(`UPDATE push_subs SET sent_${due.kind} = ? WHERE device_id = ?`).bind(due.marker, sub.device_id).run();
      const status = await send(env, sub, due.msg).catch((e) => (console.error('push', e), 0));
      if (status >= 200 && status < 300) sent++;
      if (status === 404 || status === 410) break;
    }
  }
  return { sent };
}
