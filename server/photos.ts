// Milestone photos in R2. The phone resizes them to about 1600 px before
// upload; the file's first bytes are checked so nothing else can pose as an
// image. Photos of the baby are private: they're only served to paired phones,
// which fetch them with their token (an <img> can't send one, so the app turns
// each into a blob URL).
import type { Env } from './env';
import { HttpError } from './http';
import { PHOTO_KEY_RE } from '../shared/backup.ts';

const MAX_BYTES = 8_000_000;
const TYPES: Record<string, 'jpg' | 'png' | 'webp'> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export { PHOTO_KEY_RE };

function sniff(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

export async function savePhoto(env: Env, data: ArrayBuffer): Promise<{ key: string }> {
  if (data.byteLength > MAX_BYTES) throw new HttpError(413, 'That photo is too large');
  if (data.byteLength < 100) throw new HttpError(400, 'That photo is empty');
  const type = sniff(new Uint8Array(data, 0, 16));
  if (!type) throw new HttpError(415, 'Photos need to be JPEG, PNG or WebP');
  const key = `${crypto.randomUUID()}.${TYPES[type]}`;
  await env.PHOTOS.put(key, data, { httpMetadata: { contentType: type } });
  return { key };
}

export async function getPhoto(env: Env, key: string): Promise<Response> {
  if (!PHOTO_KEY_RE.test(key)) throw new HttpError(404, 'Not found');
  const obj = await env.PHOTOS.get(key);
  if (!obj) throw new HttpError(404, 'That photo wasn’t found');
  return new Response(obj.body, {
    headers: { 'Content-Type': obj.httpMetadata?.contentType ?? 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
  });
}
