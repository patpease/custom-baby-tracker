// The whole API in one catch-all route. Small enough that a hand-rolled router
// is clearer than a framework.
import type { Env } from '../../server/env';
import { deviceFromRequest, isBackupRequest, newPairCode, newShortcutKey, pair, type Device } from '../../server/auth';
import { quickLog, quickStatus } from '../../server/quick';
import { exportAll, restorePhoto, restoreTables } from '../../server/backup';
import { body, HttpError, json } from '../../server/http';
import { touch } from '../../server/changes';
import { getBaby, getUnits, listCaregivers, renameCaregiver, saveBaby, saveUnits } from '../../server/profile';
import { changedAreas } from '../../shared/areas';
import { deleteGrowth, listGrowth, saveGrowth } from '../../server/growth';
import { addMilestonePhoto, listMilestones, saveMilestone, setPhotoDeleted } from '../../server/milestones';
import { getPhoto, savePhoto } from '../../server/photos';
import { deletePush, getPush, savePush, testPush } from '../../server/push';
import { isCareTable, listCare, saveCare, setCareDeleted } from '../../server/care';
import { giveDose, listHealth, saveMedicine, setDoseDeleted, setMedicineDeleted, updateDose } from '../../server/health';
import { getRecap } from '../../server/recap';
import { createBag, createEvent, importEvents, listLog, stashState, setBagDeleted, setDeleted, timer, updateBag, updateEvent } from '../../server/log';

type Ctx = { req: Request; env: Env; url: URL; deviceId: number; device: Device; params: string[] };
type Handler = (c: Ctx) => Promise<unknown>;

const routes: [string, RegExp, Handler][] = [];
const on = (method: string, path: string, h: Handler) =>
  routes.push([method, new RegExp('^' + path.replace(/:id/g, '(\\d+)') + '$'), h]);

// ── live updates ────────────────────────────────────────────────────────────
// `since` is the last change id this phone has seen. With no `since`, the
// phone just learns the current cursor.
on('GET', '/api/changes', async ({ env, url }) => {
  const raw = url.searchParams.get('since');
  const since = raw === null || raw === '' ? NaN : Number(raw);
  const latest = await env.DB.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM changes').first<{ id: number }>();
  const cursor = latest!.id;
  if (!Number.isInteger(since) || since < 0 || since >= cursor) return { cursor, areas: [] };
  const rows = await env.DB.prepare('SELECT DISTINCT area FROM changes WHERE id > ?').bind(since).all<{ area: string }>();
  return { cursor, areas: changedAreas(rows.results) };
});

// ── baby, caregivers, units ─────────────────────────────────────────────────
on('GET', '/api/baby', async ({ env }) => ({ baby: await getBaby(env) }));
on('PUT', '/api/baby', async ({ req, env }) => ({ baby: await saveBaby(env, await body(req)) }));
on('GET', '/api/caregivers', async ({ env }) => ({ caregivers: await listCaregivers(env) }));
on('PATCH', '/api/caregivers/:id', async ({ req, env, params }) => {
  await renameCaregiver(env, Number(params[0]), (await body<{ name?: unknown }>(req)).name);
  return { ok: true };
});
on('GET', '/api/settings/units', async ({ env }) => ({ units: await getUnits(env) }));
on('PUT', '/api/settings/units', async ({ req, env }) => ({ units: await saveUnits(env, await body(req)) }));

// ── the log ─────────────────────────────────────────────────────────────────
// Entries and stash bags are addressed by the client_id the phone made.
const CID = '([A-Za-z0-9_-]{8,64})';
on('GET', '/api/log', async ({ env, url }) => listLog(env, url.searchParams.get('from') ?? '', url.searchParams.get('to') ?? ''));
on('POST', '/api/events', async ({ req, env, deviceId }) => createEvent(env, deviceId, await body(req)));
on('PATCH', `/api/events/${CID}`, async ({ req, env, params }) => updateEvent(env, params[0], await body(req)));
on('DELETE', `/api/events/${CID}`, async ({ env, params }) => setDeleted(env, params[0], 1));
on('POST', `/api/events/${CID}/restore`, async ({ env, params }) => setDeleted(env, params[0], 0));
on('POST', `/api/events/${CID}/timer`, async ({ req, env, params }) => timer(env, params[0], await body(req)));
on('POST', '/api/import', async ({ req, env, deviceId }) => importEvents(env, deviceId, await body(req)));
on('GET', '/api/stash', async ({ env }) => stashState(env));
// The monthly recap, built from the log each time.
on('GET', '/api/recap/:id', async ({ env, params }) => getRecap(env, Number(params[0])));
on('POST', '/api/stash', async ({ req, env }) => createBag(env, await body(req)));
on('PATCH', `/api/stash/${CID}`, async ({ req, env, params }) => updateBag(env, params[0], await body(req)));
on('DELETE', `/api/stash/${CID}`, async ({ env, params }) => setBagDeleted(env, params[0], 1));
on('POST', `/api/stash/${CID}/restore`, async ({ env, params }) => setBagDeleted(env, params[0], 0));

// ── growth ──────────────────────────────────────────────────────────────────
on('GET', '/api/growth', async ({ env }) => listGrowth(env));
on('PUT', '/api/growth', async ({ req, env }) => saveGrowth(env, await body(req)));
on('DELETE', `/api/growth/${CID}`, async ({ env, params }) => deleteGrowth(env, params[0], 1));
on('POST', `/api/growth/${CID}/restore`, async ({ env, params }) => deleteGrowth(env, params[0], 0));

// ── milestones and photos ───────────────────────────────────────────────────
const MKEY = '([a-z0-9-]{2,40})';
on('GET', '/api/milestones', async ({ env }) => listMilestones(env));
on('PUT', `/api/milestones/${MKEY}`, async ({ req, env, params, deviceId }) => saveMilestone(env, params[0], await body(req), deviceId));
on('POST', `/api/milestones/${MKEY}/photos`, async ({ req, env, params }) => addMilestonePhoto(env, params[0], await body(req)));
on('DELETE', `/api/milestone-photos/${CID}`, async ({ env, params }) => setPhotoDeleted(env, params[0], 1));
on('POST', `/api/milestone-photos/${CID}/restore`, async ({ env, params }) => setPhotoDeleted(env, params[0], 0));
on('PUT', '/api/photos', async ({ req, env }) => savePhoto(env, await req.arrayBuffer()));
on('GET', '/api/photos/([0-9a-f-]{36}\\.(?:jpg|png|webp))', async ({ env, params }) => getPhoto(env, params[0]));

// ── health: medicines and doses ─────────────────────────────────────────────
on('GET', '/api/health', async ({ env, url }) => listHealth(env, url.searchParams.get('since') ?? ''));
on('POST', '/api/medicines', async ({ req, env }) => saveMedicine(env, null, await body(req)));
on('PUT', '/api/medicines/:id', async ({ req, env, params }) => saveMedicine(env, Number(params[0]), await body(req)));
on('DELETE', '/api/medicines/:id', async ({ env, params }) => setMedicineDeleted(env, Number(params[0]), 1));
on('POST', '/api/medicines/:id/restore', async ({ env, params }) => setMedicineDeleted(env, Number(params[0]), 0));
on('POST', '/api/doses', async ({ req, env, deviceId }) => giveDose(env, deviceId, await body(req)));
on('PATCH', `/api/doses/${CID}`, async ({ req, env, params }) => updateDose(env, params[0], await body(req)));
on('DELETE', `/api/doses/${CID}`, async ({ env, params }) => setDoseDeleted(env, params[0], 1));
on('POST', `/api/doses/${CID}/restore`, async ({ env, params }) => setDoseDeleted(env, params[0], 0));

// Temperatures, doctor visits and vaccine doses (health part 2).
const CARE = '(temps|visits|vaccine_doses)';
on('GET', '/api/care', async ({ env }) => listCare(env));
on('PUT', `/api/care/${CARE}`, async ({ req, env, params, deviceId }) => (isCareTable(params[0]) ? saveCare(env, params[0], deviceId, await body(req)) : null));
on('DELETE', `/api/care/${CARE}/${CID}`, async ({ env, params }) => (isCareTable(params[0]) ? setCareDeleted(env, params[0], params[1], 1) : null));
on('POST', `/api/care/${CARE}/${CID}/restore`, async ({ env, params }) => (isCareTable(params[0]) ? setCareDeleted(env, params[0], params[1], 0) : null));

// ── push reminders (per phone) ──────────────────────────────────────────────
on('GET', '/api/push', async ({ env, deviceId }) => getPush(env, deviceId));
on('PUT', '/api/push', async ({ req, env, deviceId }) => savePush(env, deviceId, await body(req)));
on('DELETE', '/api/push', async ({ env, deviceId }) => deletePush(env, deviceId));
on('POST', '/api/push/test', async ({ env, deviceId }) => testPush(env, deviceId));

// ── backups ─────────────────────────────────────────────────────────────────
// "Download a backup" in Settings. (The nightly job uses the backup token,
// handled in the dispatch below.)
on('GET', '/api/export', async ({ env }) => exportAll(env));

// ── phones ──────────────────────────────────────────────────────────────────
on('GET', '/api/me', async ({ env, deviceId }) => {
  const row = await env.DB.prepare('SELECT caregiver_id FROM devices WHERE id = ?').bind(deviceId).first<{ caregiver_id: number | null }>();
  return { device_id: deviceId, caregiver_id: row?.caregiver_id ?? null };
});
// Whose phone this is (it tags every entry logged from it).
on('PUT', '/api/me', async ({ req, env, deviceId }) => {
  const id = Number((await body<{ caregiver_id?: unknown }>(req)).caregiver_id);
  const who = await env.DB.prepare('SELECT name FROM caregivers WHERE id = ?').bind(id).first<{ name: string }>();
  if (!who) throw new HttpError(400, 'Pick whose phone this is');
  await env.DB.batch([
    env.DB.prepare('UPDATE devices SET caregiver_id = ?, label = ? WHERE id = ?').bind(id, `${who.name}’s iPhone`.slice(0, 40), deviceId),
    touch(env, 'settings'),
  ]);
  return { ok: true };
});
// Siri Shortcuts (the same endpoints a Shortcuts key uses, so a phone can try them).
on('POST', '/api/quick', async ({ req, env, device }) => quickLog(env, device, await body(req)));
on('GET', '/api/quick', async ({ env }) => quickStatus(env));
on('POST', '/api/shortcut-key', async ({ env, deviceId }) => ({ key: await newShortcutKey(env, deviceId) }));
on('POST', '/api/pair-codes', async ({ env }) => ({ code: await newPairCode(env), expires_in: 600 }));
on('GET', '/api/devices', async ({ env }) => {
  const r = await env.DB.prepare(
    'SELECT d.id, d.label, d.kind, d.created_at, d.last_seen, d.caregiver_id, c.name AS caregiver, c.role AS role FROM devices d LEFT JOIN caregivers c ON c.id = d.caregiver_id ORDER BY d.id',
  ).all();
  return { devices: r.results };
});
on('DELETE', '/api/devices/:id', async ({ env, params }) => {
  await env.DB.prepare('DELETE FROM devices WHERE id = ?').bind(Number(params[0])).run();
  return { ok: true };
});

// ── dispatch ────────────────────────────────────────────────────────────────
export const onRequest: PagesFunction<Env> = async ({ request: req, env }) => {
  const url = new URL(req.url);
  try {
    // Unauthenticated: pairing a new phone.
    if (req.method === 'POST' && url.pathname === '/api/pair') {
      const b = await body<{ code?: string; role?: string }>(req);
      const token = await pair(String(b.code ?? ''), String(b.role ?? ''), env);
      return token ? json({ token }) : json({ error: 'That code didn’t work. Ask for a fresh one.' }, 401);
    }

    // The nightly backup job has its own token, which can only export (with
    // the photos) and restore into an empty tracker.
    if (isBackupRequest(req, env)) {
      if (req.method === 'GET' && url.pathname === '/api/export') return json(await exportAll(env));
      const get = url.pathname.match(/^\/api\/photos\/([^/]+)$/);
      if (req.method === 'GET' && get) return await getPhoto(env, get[1]);
      const put = url.pathname.match(/^\/api\/restore\/photos\/([^/]+)$/);
      if (req.method === 'PUT' && put) return json(await restorePhoto(req, env, put[1]));
      if (req.method === 'POST' && url.pathname === '/api/restore') return json(await restoreTables(req, env));
      return json({ error: 'The backup token can only export and restore' }, 403);
    }

    const device = await deviceFromRequest(req, env);
    if (!device) {
      if (url.pathname === '/api/quick') return new Response('That key doesn’t work any more. Make a new one in Settings, Siri Shortcuts.', { status: 401, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      return json({ error: 'This phone isn’t paired yet' }, 401);
    }
    // A Siri Shortcuts key can only log quick entries and hear the status.
    if (device.kind === 'shortcut') {
      if (url.pathname === '/api/quick' && req.method === 'POST') return await quickLog(env, device, await body(req).catch(() => ({})));
      if (url.pathname === '/api/quick' && req.method === 'GET') return await quickStatus(env);
      return json({ error: 'This key only works for Siri Shortcuts' }, 403);
    }
    const deviceId = device.id;

    for (const [method, re, handler] of routes) {
      const m = url.pathname.match(re);
      if (m && method === req.method) {
        const result = await handler({ req, env, url, deviceId, device, params: m.slice(1) });
        return result instanceof Response ? result : json(result);
      }
    }
    return json({ error: 'Not found' }, 404);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Something went wrong. Try again?' }, 500);
  }
};
