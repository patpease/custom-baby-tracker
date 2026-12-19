// The tracker's icon set (docs/ICONS.md, files in src/icons/).
// UI icons are single-colour SVGs inlined at build time so they take the
// text colour (and dark mode) from CSS. Avatars, illustrations, reactions and
// celebration pieces are full colour and load as images from our own origin.
//
// Themes (shared/themes.ts): a theme other than the default keeps its own
// copies under src/icons/themes/<id>/<group>/. A name is looked up there
// first and falls back to src/icons/, so a theme only draws what it changes.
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
  ],
  { query: '?url', import: 'default', eager: true },
) as Record<string, string>;

const key = (p: string) => p.replace(/^\.\/icons\//, '').replace(/\.svg$/, '');
const ui = new Map(Object.entries(UI).map(([p, svg]) => [key(p), svg.replace('<svg ', '<svg focusable="false" ')]));
const art = new Map(Object.entries(ART).map(([p, url]) => [key(p), url]));

// The theme in use. Remembered on the phone (a view preference) so the right
// friend and colours show before the settings arrive.
let theme = (() => {
  const t = load('ct.theme');
  return isTheme(t) ? t : DEFAULT_THEME;
})();

/** The name in this theme's folder if it has one, else the shared file. */
const pick = <T,>(m: Map<string, T>, name: string): T | undefined => m.get(`themes/${theme}/${name}`) ?? m.get(name);

export const currentTheme = () => theme;

/**
 * Switches the art, the colours (styles.css, :root[data-theme]) and the status
 * bar colour. Safe to call on every render; it only acts on a change.
 */
export function applyTheme(id: string) {
  const t = isTheme(id) ? id : DEFAULT_THEME;
  if (t !== theme) {
    theme = t;
    save('ct.theme', t);
  }
  const root = document.documentElement;
  if (root.dataset.theme === t) return;
  root.dataset.theme = t;
  // Fetch this theme's scenes and avatars now, while online, so the offline
  // scene can show later (the default theme's art is in the bundle already).
  for (const [k, url] of art) if (k.startsWith(`themes/${t}/illustrations/`) || k.startsWith(`themes/${t}/avatars/`)) new Image().src = url;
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
export const themeArtUrl = (id: string, name: string) => art.get(`themes/${id}/${name}`) ?? art.get(name) ?? null;

/** Caregiver avatar by role (avatars/a, avatars/b). */
export const avatarName = (role: 'a' | 'b') => `avatars/${role}`;
