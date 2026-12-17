import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { STICKERS } from '../shared/stickers.ts';

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

test('every icon named in the code has a file in src/icons', () => {
  const missing: string[] = [];
  for (const file of walk('src').filter((f) => f.endsWith('.tsx'))) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/name="([a-z-]+\/[a-z-]+)"/g)) if (!existsSync(`src/icons/${m[1]}.svg`)) missing.push(`${file}: ${m[1]}`);
    for (const m of src.matchAll(/name=\{`([a-z-]+)\//g)) if (!existsSync(`src/icons/${m[1]}`)) missing.push(`${file}: ${m[1]}/…`);
  }
  assert.deepEqual(missing, []);
});

test('the four tab icons exist', () => {
  for (const t of ['today', 'reports', 'baby', 'settings']) assert.ok(existsSync(`src/icons/tabs/${t}.svg`), t);
});

test('every file listed in docs/ICONS.md as done is present', () => {
  const doc = readFileSync('docs/ICONS.md', 'utf8');
  const missing = [...doc.matchAll(/^\| ✅ \| `([a-z-]+\/[a-z-]+)\.svg`/gm)].map((m) => m[1]).filter((n) => !existsSync(`src/icons/${n}.svg`));
  assert.deepEqual(missing, []);
});

test('UI icons are single-colour (currentColor) and contain nothing active', () => {
  for (const group of ['tabs', 'actions', 'settings', 'log', 'options']) {
    for (const f of readdirSync(`src/icons/${group}`)) {
      const s = readFileSync(`src/icons/${group}/${f}`, 'utf8');
      assert.match(s, /viewBox="0 0 24 24"/, `${group}/${f} canvas`);
      assert.match(s, /currentColor/, `${group}/${f} colour`);
      assert.doesNotMatch(s, /#[0-9a-f]{3,8}\b|<script|\son\w+=|href=/i, `${group}/${f}`);
    }
  }
});

test('full-colour art contains nothing active', () => {
  for (const group of ['illustrations', 'avatars', 'celebrate', 'stickers']) {
    for (const f of readdirSync(`src/icons/${group}`)) {
      assert.doesNotMatch(readFileSync(`src/icons/${group}/${f}`, 'utf8'), /<script|\son\w+=|href=|<image/i, `${group}/${f}`);
    }
  }
});

test('every scene has a night twin for dark mode, and nothing else is twinned by mistake', () => {
  const files = readdirSync('src/icons/illustrations').map((f) => f.replace('.svg', ''));
  for (const f of files.filter((n) => n.endsWith('-dark'))) assert.ok(files.includes(f.replace(/-dark$/, '')), `${f} has no day version`);
  for (const scene of ['pond', 'hilltop', 'platform', 'spilled-milk', 'home']) assert.ok(files.includes(`${scene}-dark`), `${scene} needs a -dark twin`);
});

test('every milestone sticker has its art, and there is no stray art', () => {
  const files = readdirSync('src/icons/stickers').map((f) => f.replace('.svg', '')).sort();
  assert.deepEqual(files, STICKERS.map((s) => s.key).sort());
  assert.equal(new Set(STICKERS.map((s) => s.key)).size, STICKERS.length);
});
