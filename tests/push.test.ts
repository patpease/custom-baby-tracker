// Web Push: encrypt as the server does, then decrypt as the phone would
// (RFC 8291), and check the VAPID signature with the public key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { b64u, encrypt, isPushEndpoint, pushRequest, unb64u, vapidAuth, vapidPublicKey } from '../shared/push.ts';

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}
const utf8 = (s: string) => new TextEncoder().encode(s);
const cat = (...p: Uint8Array[]) => Uint8Array.from(p.flatMap((x) => [...x]));

/** What the phone does with a push it receives. */
async function decrypt(body: Uint8Array, ua: CryptoKeyPair, auth: Uint8Array): Promise<string> {
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const sealed = body.slice(21 + idlen);
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey));
  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
  const ikm = await hkdf(auth, shared, cat(utf8('WebPush: info\0'), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, utf8('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, utf8('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, sealed));
  assert.equal(plain[plain.length - 1], 2, 'last-record delimiter');
  return new TextDecoder().decode(plain.slice(0, -1));
}

async function phone() {
  const ua = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const sub = { endpoint: 'https://web.push.apple.com/QAbc123', p256dh: b64u(await crypto.subtle.exportKey('raw', ua.publicKey)), auth: b64u(auth) };
  return { ua, auth, sub };
}

test('a push decrypts on the phone to the same message', async () => {
  const { ua, auth, sub } = await phone();
  const msg = JSON.stringify({ title: 'Time for a feed?', body: 'Ava last ate 3 h ago.' });
  const body = await encrypt(sub, utf8(msg));
  assert.equal(body.slice(16, 20).join(','), '0,0,16,0', 'record size 4096');
  assert.equal(await decrypt(body, ua, auth), msg);
});

test('VAPID: signed with our key, for the push service’s origin', async () => {
  const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  const header = await vapidAuth(jwk, 'https://web.push.apple.com/QAbc123', 'https://tracker.example.com', Date.parse('2026-11-20T00:00:00Z'));
  const m = header.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/)!;
  assert.ok(m);
  assert.equal(m[4], vapidPublicKey(jwk));
  assert.equal(unb64u(m[4]).length, 65);
  const claims = JSON.parse(new TextDecoder().decode(unb64u(m[2])));
  assert.deepEqual(claims, { aud: 'https://web.push.apple.com', exp: Date.parse('2026-11-20T12:00:00Z') / 1000, sub: 'https://tracker.example.com' });
  const pub = await crypto.subtle.importKey('raw', unb64u(m[4]), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, unb64u(m[3]), utf8(`${m[1]}.${m[2]}`)));
});

test('the request carries the encrypted body and the headers Apple needs', async () => {
  const { ua, auth, sub } = await phone();
  const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])) as CryptoKeyPair;
  const r = await pushRequest(sub, { title: 'Hi', body: 'Test', tag: 'feed' }, await crypto.subtle.exportKey('jwk', kp.privateKey), 'https://tracker.example.com');
  const h = r.init.headers as Record<string, string>;
  assert.equal(h['Content-Encoding'], 'aes128gcm');
  assert.equal(h.TTL, '3600');
  assert.equal(h.Topic, 'feed');
  assert.match(h.Authorization, /^vapid t=/);
  assert.deepEqual(JSON.parse(await decrypt(r.init.body as Uint8Array, ua, auth)), { title: 'Hi', body: 'Test', tag: 'feed' });
});

test('only real push services are accepted', () => {
  assert.ok(isPushEndpoint('https://web.push.apple.com/QAbc'));
  assert.ok(isPushEndpoint('https://fcm.googleapis.com/fcm/send/x'));
  assert.ok(!isPushEndpoint('http://web.push.apple.com/QAbc'));
  assert.ok(!isPushEndpoint('https://web.push.apple.com.evil.example/x'));
  assert.ok(!isPushEndpoint('https://169.254.169.254/latest'));
  assert.ok(!isPushEndpoint(42));
});
