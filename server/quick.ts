// Siri Shortcuts: log a bottle, pump or diaper "now", and a spoken status.
// Answers are plain text for "Speak Text". Rules are in shared/quick.ts.
import { pronounsOf, say, type Pronouns } from '../shared/pronouns.ts';
import type { Env } from './env';
import type { Device } from './auth';
import { HttpError } from './http';
import { createEvent, timer } from './log';
import { giveDose, homeOffset, listDoses, listMedicines } from './health';
import { getUnits } from './profile';
import { EVENT_FIELDS, LogError, newCid, type LogEvent } from '../shared/log.ts';
import { parseQuick, sleepWord, spoken, statusText } from '../shared/quick.ts';
import { matchMedicine } from '../shared/health.ts';
import { sleepTypeAt } from '../shared/sleep.ts';

const text = (s: string, status = 200) => new Response(s, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });


export async function quickLog(env: Env, device: Device, b: Record<string, unknown>): Promise<Response> {
  try {
    // "Log <medicine>": a dose of the medicine named, or the only daily one.
    const what = String(b?.what ?? '').trim().toLowerCase();
    if (['medicine', 'med', 'meds', 'dose', 'vitamin', 'vitamin d', 'drops'].includes(what)) {
      const med = matchMedicine(await listMedicines(env), b.name ?? (what.startsWith('vitamin') ? what : ''));
      if (!med) return text('Which medicine? Add its name in the Shortcut.', 400);
      await giveDose(env, device.id, { client_id: newCid(), medicine_id: med.id, given_at: new Date().toISOString(), tz_offset: await homeOffset(env), caregiver_id: device.caregiver_id });
      return text(`Logged ${med.name}${med.dose ? `, ${med.dose}` : ''}.`);
    }
    // "They're asleep" starts a sleep timer; "They woke up" stops it.
    const sleep = sleepWord(what);
    if (sleep) return text(await quickSleep(env, device, sleep));
    const units = await getUnits(env);
    const q = parseQuick(b ?? {}, units.volume_unit);
    const now = new Date().toISOString();
    await createEvent(env, device.id, {
      client_id: newCid(), kind: q.kind, started_at: now, ended_at: q.kind === 'pump' ? now : null,
      tz_offset: await homeOffset(env), caregiver_id: device.caregiver_id, ...q.fields,
    });
    return text(q.said);
  } catch (e) {
    if (e instanceof LogError || e instanceof HttpError) return text(e.message, 400);
    throw e;
  }
}

/** Pronoun text for Siri's answers, with the baby's pronouns (shared/pronouns.ts). */
async function babySay(env: Env, t: string): Promise<string> {
  const b = await env.DB.prepare('SELECT name, sex, pronouns FROM baby WHERE id = 1').first<{ name: string; sex: 'girl' | 'boy' | null; pronouns: Pronouns | null }>();
  return say(t, pronounsOf(b), b?.name);
}

async function quickSleep(env: Env, device: Device, step: 'asleep' | 'woke'): Promise<string> {
  const running = await env.DB.prepare("SELECT client_id, started_at FROM events WHERE kind = 'sleep' AND running = 1 AND deleted = 0 ORDER BY started_at DESC LIMIT 1")
    .first<{ client_id: string; started_at: string }>();
  const now = new Date().toISOString();
  if (step === 'woke') {
    if (!running) return 'No sleep timer is running.';
    await timer(env, running.client_id, { action: 'stop', at: now });
    return `Woke up. ${await babySay(env, '{They}')} slept ${spoken(Date.parse(now) - Date.parse(running.started_at))}.`;
  }
  if (running) return `${await babySay(env, '{They’re}')} already asleep: ${spoken(Date.parse(now) - Date.parse(running.started_at))} so far.`;
  const s = await getUnits(env);
  const tz = await homeOffset(env);
  await createEvent(env, device.id, {
    client_id: newCid(), kind: 'sleep', running: 1, started_at: now, tz_offset: tz, caregiver_id: device.caregiver_id,
    sleep_type: sleepTypeAt(now, tz, { start: s.night_start, end: s.night_end }),
  });
  return 'Sleep timer started. Sweet dreams.';
}

export async function quickStatus(env: Env): Promise<Response> {
  const now = Date.now();
  const cols = ['client_id', 'kind', ...EVENT_FIELDS, 'deleted'].join(', ');
  const [events, baby] = await env.DB.batch([
    env.DB.prepare(`SELECT ${cols} FROM events WHERE deleted = 0 AND (started_at >= ? OR running = 1)`).bind(new Date(now - 3 * 86_400_000).toISOString()),
    env.DB.prepare('SELECT name FROM baby WHERE id = 1'),
  ]);
  const units = await getUnits(env);
  const name = (baby.results[0] as { name?: string } | undefined)?.name || 'Your baby';
  const [meds, doses, tz] = await Promise.all([listMedicines(env), listDoses(env, new Date(now - 2 * 86_400_000).toISOString()), homeOffset(env)]);
  return text(statusText(events.results as unknown as LogEvent[], now, tz, { name, unit: units.volume_unit }, { meds, doses }));
}
