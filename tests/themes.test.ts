import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_THEME, THEMES, bowArt, isTheme, themeOf, themedArt, wearsBow } from '../shared/themes.ts';
import { STICKERS } from '../shared/stickers.ts';

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const others = THEMES.filter((t) => t.id !== DEFAULT_THEME);
const css = readFileSync('src/styles.css', 'utf8');
const darkAt = css.indexOf('@media (prefers-color-scheme: dark)');

/** The custom properties set in the block that starts at `selector` (light) or in the dark media block. */
function tokens(selector: string, dark: boolean): Map<string, string> {
  const from = dark ? css.indexOf(selector, darkAt) : css.indexOf(selector);
  assert.ok(from >= 0 && (dark ? true : from < darkAt), `styles.css needs ${dark ? 'a dark' : 'a light'} ${selector} block`);
  const body = css.slice(css.indexOf('{', from) + 1, css.indexOf('}', from));
  return new Map([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

test('themes: ids are unique, the default comes first, unknown ids fall back to it', () => {
  assert.equal(new Set(THEMES.map((t) => t.id)).size, THEMES.length);
  assert.equal(THEMES[0].id, DEFAULT_THEME);
  assert.equal(themeOf('nope').id, DEFAULT_THEME);
  assert.equal(themeOf(null).id, DEFAULT_THEME);
  assert.ok(isTheme('lion') && isTheme('bear') && !isTheme('LION') && !isTheme(3));
});

const keys = STICKERS.map((s) => s.key);
const bowless = bowArt(keys).map((n) => `no-bow/${n}`);
const list = (dir: string) => walk(dir).map((f) => f.slice(dir.length + 1).replace(/\.svg$/, '')).sort();

test('every theme draws its whole set of art, and nothing else', () => {
  const want = [...themedArt(keys), ...bowless].sort();
  for (const name of want) assert.ok(existsSync(`src/icons/${name}.svg`), `the default theme needs ${name}`);
  for (const t of others) {
    const dir = `src/icons/themes/${t.id}`;
    assert.deepEqual(list(dir), want, `${t.id}: run python3 design/make_theme.py ${t.id}`);
  }
  // No folder for a theme the app doesn't know.
  for (const d of readdirSync('src/icons/themes')) assert.ok(isTheme(d) && d !== DEFAULT_THEME, `src/icons/themes/${d}`);
});

test('the bow is the girl\'s: every picture of the friend has a twin without it', () => {
  assert.ok(wearsBow('girl') && !wearsBow('boy') && !wearsBow(null));
  // The default theme's bow-less twins live in src/icons/no-bow/.
  assert.deepEqual(list('src/icons/no-bow'), bowArt(keys).sort(), 'run python3 design/make_theme.py');
  const BOW = 'stroke="#B8336A"';    // the bow's knot and outline (design/themes.py, bow_svg)
  for (const t of THEMES) {
    const root = t.id === DEFAULT_THEME ? 'src/icons' : `src/icons/themes/${t.id}`;
    for (const name of bowArt(keys)) {
      assert.ok(readFileSync(`${root}/${name}.svg`, 'utf8').includes(BOW), `${t.id} ${name} should wear the bow`);
      const plain = readFileSync(`${root}/no-bow/${name}.svg`, 'utf8');
      assert.ok(!plain.includes(BOW) && !plain.includes('#D9487F'), `${t.id} no-bow/${name} still has a bow`);
      assert.doesNotMatch(plain, /<script|\son\w+=|href=|<image|<text/i, `${t.id} no-bow/${name}`);
    }
  }
});

test('theme art follows the icon rules: UI icons one colour, art nothing active', () => {
  for (const t of others) {
    for (const f of walk(`src/icons/themes/${t.id}`)) {
      const s = readFileSync(f, 'utf8');
      assert.doesNotMatch(s, /<script|\son\w+=|href=|<image|<text/i, f);
      if (/\/(tabs|settings|actions|log|options)\//.test(f)) {
        assert.match(s, /viewBox="0 0 24 24"/, `${f} canvas`);
        assert.match(s, /currentColor/, `${f} colour`);
        assert.doesNotMatch(s, /#[0-9a-f]{3,8}\b/i, `${f} has a fixed colour`);
      }
    }
  }
});

test('every theme has its app icons for APP_ICON builds', () => {
  for (const t of others) {
    for (const f of ['icon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png']) {
      assert.ok(existsSync(`design/app-icons/${t.id}/${f}`), `design/app-icons/${t.id}/${f} (npm run icons)`);
    }
  }
  // Every theme, Ellie too, has a bow-less icon for APP_ICON_BOW=false.
  for (const t of THEMES) {
    for (const f of ['icon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png']) {
      assert.ok(existsSync(`design/app-icons/${t.id}/no-bow/${f}`), `design/app-icons/${t.id}/no-bow/${f} (npm run icons)`);
    }
  }
});

test('every theme has light and dark colours, the dark block covering every token the light one sets', () => {
  const root = tokens(':root {', false);
  for (const t of others) {
    const light = tokens(`:root[data-theme='${t.id}']`, false);
    const dark = tokens(`:root[data-theme='${t.id}']`, true);
    for (const k of light.keys()) {
      assert.ok(root.has(k), `${t.id} sets ${k}, which :root doesn't define`);
      assert.ok(dark.has(k), `${t.id}'s dark block must set ${k} too, or the light value wins in dark mode`);
      assert.ok(!k.startsWith('--k-') && !k.startsWith('--recap-'), `${t.id} must not change ${k}`);
    }
    // The status bar colour (shared/themes.ts) matches the page.
    assert.equal(light.get('--bg')?.toLowerCase(), t.bg[0].toLowerCase(), `${t.id} light --bg`);
    assert.equal(dark.get('--bg')?.toLowerCase(), t.bg[1].toLowerCase(), `${t.id} dark --bg`);
  }
  assert.equal(root.get('--bg')?.toLowerCase(), themeOf(DEFAULT_THEME).bg[0].toLowerCase());
  assert.equal(tokens(':root {', true).get('--bg')?.toLowerCase(), themeOf(DEFAULT_THEME).bg[1].toLowerCase());
});
