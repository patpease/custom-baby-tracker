import { load, save } from './storage';
import type { Baby } from '../shared/baby.ts';
import type { Units } from '../shared/units.ts';

const TOKEN_KEY = 'ct.token';

export const getToken = () => load(TOKEN_KEY);
export const setToken = (t: string | null) => save(TOKEN_KEY, t);

export class ApiError extends Error {
  constructor(public status: number, message: string, public data: any = {}) {
    super(message);
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; raw?: Blob } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (opts.raw) {
    body = opts.raw;
    headers['Content-Type'] = opts.raw.type || 'image/jpeg';
  } else if (opts.body !== undefined) {
    body = JSON.stringify(opts.body);
    headers['Content-Type'] = 'application/json';
  }
  let res: Response;
  try {
    res = await fetch(path, { method: opts.method ?? (body ? 'POST' : 'GET'), headers, body });
  } catch {
    throw new ApiError(0, 'No connection. Check your signal and try again.');
  }
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== '/api/pair') window.dispatchEvent(new Event('ct:unpaired'));
    throw new ApiError(res.status, data.error ?? 'Something went wrong', data);
  }
  return data as T;
}

// ── shared types ────────────────────────────────────────────────────────────
export type { Baby, Units };
export interface AppSettings extends Units { show_nursing: boolean; show_sleep: boolean; feed_target_ml: number | null; night_start: number; night_end: number; feeding_parent: 'a' | 'b' | 'any'; theme: string }
export interface Caregiver { id: number; role: 'a' | 'b'; name: string }
export interface Device { id: number; label: string; kind: 'phone' | 'shortcut'; created_at: string; last_seen: string | null; caregiver_id: number | null; caregiver: string | null; role: 'a' | 'b' | null }
