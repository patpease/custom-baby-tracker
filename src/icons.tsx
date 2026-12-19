// The tracker's icon set (docs/ICONS.md, files in src/icons/).
// UI icons are single-colour SVGs inlined at build time so they take the
// text colour (and dark mode) from CSS. Avatars, illustrations, reactions and
// celebration pieces are full colour and load as images from our own origin.
//
// Themes (shared/themes.ts): a theme other than the default keeps its own
// copies under src/icons/themes/<id>/<group>/. A name is looked up there
// first and falls back to src/icons/, so a theme only draws what it changes.
// The bow is the girl's: for a boy (or no sex set) the friend's pictures come
// from a no-bow/ folder first (shared/themes.ts, bowArt).
import type { JSX } from 'preact';
import { load, save } from './storage';
import { DEFAULT_THEME, isTheme, themeOf } from '../shared/themes.ts';

const UI = import.meta.glob(
  [
    './icons/tabs/*.svg', './icons/actions/*.svg', './icons/settings/*.svg', './icons/log/*.svg', './icons/options/*.svg',
    './icons/themes/*/tabs/*.svg', './icons/themes/*/actions/*.svg', './icons/themes/*/settings/*.svg', './icons/themes/*/log/*.svg', './icons/themes/*/options/*.svg',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

const ART = import.meta.glob(
  [
    './icons/illustrations/*.svg', './icons/avatars/*.svg', './icons/celebrate/*.svg', './icons/stickers/*.svg', './icons/recap/*.svg',
    './icons/themes/*/illustrations/*.svg', './icons/themes/*/avatars/*.svg', './icons/themes/*/celebrate/*.svg', './icons/themes/*/stickers/*.svg', './icons/themes/*/recap/*.svg',
    './icons/no-bow/*/*.svg', './icons/themes/*/no-bow/*/*.svg',
  ],
  { query: '?url', import: 'default', eager: true },
) as Record<string, string>;

const key = (p: string) => p.replace(/^\.\/icons\//, '').replace(/\.svg$/, '');
const ui = new Map(Object.entries(UI).map(([p, svg]) => [key(p), svg.replace('<svg ', '<svg focusable="false" ')]));
const art = new Map(Object.entries(ART).map(([p, url]) => [key(p), url]));

// The theme in use, and whether the friend wears a bow. Remembered on the
// phone (view preferences) so the right art and colours show before the
// settings and the profile arrive.
let theme = (() => {
  const t = load('ct.theme');
  return isTheme(t) ? t : DEFAULT_THEME;
})();
let bow = load('ct.bow') !== '0';

/** Where a name is looked for, first to last: this theme (bow-less first when there's no bow), then the shared files. */
const places = (t: string, b: boolean, name: string) =>
  b ? [`themes/${t}/${name}`, name] : [`themes/${t}/no-bow/${name}`, `themes/${t}/${name}`, `no-bow/${name}`, name];

const find = <T,>(m: Map<string, T>, t: string, b: boolean, name: string): T | undefined => {
  for (const k of places(t, b, name)) {
    const v = m.get(k);
    if (v !== undefined) return v;
  }
  return undefined;
};

/** The name as the current theme and bow draw it. */
const pick = <T,>(m: Map<string, T>, name: string): T | undefined => find(m, theme, bow, name);

export const currentTheme = () => theme;

/**
 * Switches the art, the colours (styles.css, :root[data-theme]) and the status
 * bar colour, and puts the friend's bow on or off (`withBow` undefined keeps
 * what's remembered, for before the profile loads). Safe to call on every
 * render; it only acts on a change.
 */
export function applyTheme(id: string, withBow?: boolean) {
  const t = isTheme(id) ? id : DEFAULT_THEME;
  if (t !== theme) {
    theme = t;
    save('ct.theme', t);
  }
  if (withBow !== undefined && withBow !== bow) {
    bow = withBow;
    save('ct.bow', bow ? '1' : '0');
  }
  const root = document.documentElement;
  const look = `${t}${bow ? '' : ' no-bow'}`;
  if (root.dataset.look === look) return;
  root.dataset.look = look;
  root.dataset.theme = t;
  // Fetch the scenes and avatars in use now, while online, so the offline
  // scene can show later (art that isn't in the bundle loads as files).
  for (const k of art.keys()) {
    if (!/^(illustrations|avatars)\//.test(k)) continue;
    const url = pick(art, k);
    if (url && !url.startsWith('data:')) new Image().src = url;
  }
  const [light, dark] = themeOf(t).bg;
  for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) m.content = m.media.includes('dark') ? dark : light;
}

if (typeof document !== 'undefined') applyTheme(theme);

export const hasIcon = (name: string) => !!pick(ui, name);

/**
 * A UI icon, e.g. <Icon name="tabs/today" />. Decorative unless given a
 * `label`. Falls back to `fallback` (usually the old emoji) if the file is missing.
 */
export function Icon({ name, label, class: cls = '', fallback }: { name: string; label?: string; class?: string; fallback?: string }) {
  const svg = pick(ui, name);
  if (!svg) return fallback ? <span class={`icon icon-emoji ${cls}`} aria-hidden={!label} aria-label={label}>{fallback}</span> : null;
  return (
    <span
      class={`icon ${cls}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/**
 * Full-colour artwork: the theme's friend, the scenes, avatars, confetti. A scene
 * with a `-dark` twin (its night version) switches with the phone's theme.
 */
export function Art({ name, alt = '', class: cls = '', ...rest }: { name: string; alt?: string; class?: string } & Omit<JSX.HTMLAttributes<HTMLImageElement>, 'class'>) {
  const src = pick(art, name);
  if (!src) return null;
  const img = <img class={`art ${cls}`} src={src} alt={alt} draggable={false} {...rest} />;
  const dark = pick(art, `${name}-dark`);
  if (!dark) return img;
  return (
    <picture class="art-pic">
      <source srcset={dark} media="(prefers-color-scheme: dark)" />
      {img}
    </picture>
  );
}

export const artUrl = (name: string) => pick(art, name) ?? null;

/** A piece of art as another theme draws it (the theme picker's previews). */
export const themeArtUrl = (id: string, name: string) => find(art, id, bow, name) ?? null;

/** Caregiver avatar by role (avatars/a, avatars/b). */
export const avatarName = (role: 'a' | 'b') => `avatars/${role}`;
