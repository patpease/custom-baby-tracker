// Baby profile, caregivers and shared settings.
import type { Env } from './env';
import { touch } from './changes';
import { HttpError } from './http';
import { BABY_FIELDS, validateBaby, ValidationError, type Baby } from '../shared/baby.ts';
import { DEFAULT_UNITS, isLengthUnit, isVolumeUnit, isWeightUnit, type Units } from '../shared/units.ts';
import { DEFAULT_NIGHT, isHour } from '../shared/sleep.ts';
import { TARGET_MAX_ML, TARGET_MIN_ML } from '../shared/target.ts';
import { DEFAULT_THEME, isTheme } from '../shared/themes.ts';

const hour = (v: string | undefined, fallback: number) => (v != null && v !== '' && isHour(Number(v)) ? Number(v) : fallback);

export async function getBaby(env: Env): Promise<Baby> {
  const row = await env.DB.prepare(`SELECT ${BABY_FIELDS.join(', ')} FROM baby WHERE id = 1`).first<Baby>();
  if (!row) throw new HttpError(500, 'The baby profile is missing');
  return row;
}

export async function saveBaby(env: Env, input: unknown): Promise<Baby> {
  let b: Baby;
  try {
    b = validateBaby(input);
  } catch (e) {
    if (e instanceof ValidationError) throw new HttpError(400, e.message);
    throw e;
  }
  await env.DB.batch([
    env.DB.prepare(`UPDATE baby SET ${BABY_FIELDS.map((f) => `${f} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = 1`)
      .bind(...BABY_FIELDS.map((f) => b[f])),
    touch(env, 'baby'),
  ]);
  return b;
}

/** Who pumping and nursing are tagged to: a caregiver slot, or 'any' to pick on each entry. */
export type FeedingParent = 'a' | 'b' | 'any';
export const isFeedingParent = (v: unknown): v is FeedingParent => v === 'a' || v === 'b' || v === 'any';

/** Units, nursing and sleep on/off, the night hours that decide nap or night (shared/sleep.ts), who pumps and nurses, and the picture theme (shared/themes.ts). */
export interface AppSettings extends Units { show_nursing: boolean; show_sleep: boolean; feed_target_ml: number | null; night_start: number; night_end: number; feeding_parent: FeedingParent; theme: string }

export async function getUnits(env: Env): Promise<AppSettings> {
  const r = await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('volume_unit', 'weight_unit', 'length_unit', 'show_nursing', 'show_sleep', 'feed_target_ml', 'night_start', 'night_end', 'feeding_parent', 'theme')").all<{ key: string; value: string }>();
  const m = Object.fromEntries(r.results.map((x) => [x.key, x.value]));
  return {
    volume_unit: isVolumeUnit(m.volume_unit) ? m.volume_unit : DEFAULT_UNITS.volume_unit,
    weight_unit: isWeightUnit(m.weight_unit) ? m.weight_unit : DEFAULT_UNITS.weight_unit,
    length_unit: isLengthUnit(m.length_unit) ? m.length_unit : DEFAULT_UNITS.length_unit,
    show_nursing: m.show_nursing === '1',
    show_sleep: m.show_sleep === '1',
    // Their own daily target (ml); none means the suggestion from their weight (shared/target.ts).
    feed_target_ml: Number(m.feed_target_ml) > 0 ? Number(m.feed_target_ml) : null,
    night_start: hour(m.night_start, DEFAULT_NIGHT.start),
    night_end: hour(m.night_end, DEFAULT_NIGHT.end),
    feeding_parent: isFeedingParent(m.feeding_parent) ? m.feeding_parent : 'a',
    theme: isTheme(m.theme) ? m.theme : DEFAULT_THEME,
  };
}

/** Saves whichever settings were sent (default units, nursing and sleep on/off, night hours, who pumps and nurses, theme); unknown values are refused. */
export async function saveUnits(env: Env, input: Record<string, unknown>): Promise<AppSettings> {
  const checks = { volume_unit: isVolumeUnit, weight_unit: isWeightUnit, length_unit: isLengthUnit } as const;
  const writes = [];
  for (const [key, ok] of Object.entries(checks)) {
    if (input[key] === undefined) continue;
    if (!ok(input[key])) throw new HttpError(400, `That ${key.replace('_unit', '')} unit isn’t one we know`);
    writes.push(env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, input[key]));
  }
  for (const key of ['show_nursing', 'show_sleep'] as const) {
    if (input[key] === undefined) continue;
    if (typeof input[key] !== 'boolean') throw new HttpError(400, `Send ${key}: true or false`);
    writes.push(env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, input[key] ? '1' : '0'));
  }
  if (input.feed_target_ml !== undefined) {
    const v = input.feed_target_ml;
    if (v !== null && !(typeof v === 'number' && v >= TARGET_MIN_ML - 0.01 && v <= TARGET_MAX_ML + 0.01)) throw new HttpError(400, 'A daily target is between 1 and 50 oz');
    writes.push(env.DB.prepare("INSERT INTO settings (key, value) VALUES ('feed_target_ml', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(v === null ? '' : String(v)));
  }
  for (const key of ['night_start', 'night_end'] as const) {
    if (input[key] === undefined) continue;
    if (!isHour(input[key])) throw new HttpError(400, 'Night hours are whole hours, 0 to 23');
    writes.push(env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, String(input[key])));
  }
  if (input.feeding_parent !== undefined) {
    if (!isFeedingParent(input.feeding_parent)) throw new HttpError(400, 'Pick who pumps and nurses');
    writes.push(env.DB.prepare("INSERT INTO settings (key, value) VALUES ('feeding_parent', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(input.feeding_parent));
  }
  if (input.theme !== undefined) {
    if (!isTheme(input.theme)) throw new HttpError(400, 'That theme isn’t one we have');
    writes.push(env.DB.prepare("INSERT INTO settings (key, value) VALUES ('theme', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(input.theme));
  }
  if (writes.length) await env.DB.batch([...writes, touch(env, 'settings')]);
  return getUnits(env);
}

export async function listCaregivers(env: Env) {
  const r = await env.DB.prepare('SELECT id, role, name FROM caregivers ORDER BY sort_order, id').all();
  return r.results;
}

export async function renameCaregiver(env: Env, id: number, name: unknown) {
  const n = String(name ?? '').trim();
  if (!n || n.length > 24) throw new HttpError(400, 'Use a name of 1 to 24 letters');
  const res = await env.DB.batch([
    env.DB.prepare('UPDATE caregivers SET name = ? WHERE id = ?').bind(n, id),
    touch(env, 'settings'),
  ]);
  if (!res[0].meta.changes) throw new HttpError(404, 'No one by that id');
}
