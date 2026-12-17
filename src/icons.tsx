// The tracker's icon set (docs/ICONS.md, files in src/icons/).
// UI icons are single-colour SVGs inlined at build time so they take the
// text colour (and dark mode) from CSS. Avatars, illustrations, reactions and
// celebration pieces are full colour and load as images from our own origin.
import type { JSX } from 'preact';

const UI = import.meta.glob(
  ['./icons/tabs/*.svg', './icons/actions/*.svg', './icons/settings/*.svg', './icons/log/*.svg', './icons/options/*.svg'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

const ART = import.meta.glob(
  ['./icons/illustrations/*.svg', './icons/avatars/*.svg', './icons/celebrate/*.svg', './icons/stickers/*.svg', './icons/recap/*.svg'],
  { query: '?url', import: 'default', eager: true },
) as Record<string, string>;

const key = (p: string) => p.replace(/^\.\/icons\//, '').replace(/\.svg$/, '');
const ui = new Map(Object.entries(UI).map(([p, svg]) => [key(p), svg.replace('<svg ', '<svg focusable="false" ')]));
const art = new Map(Object.entries(ART).map(([p, url]) => [key(p), url]));

export const hasIcon = (name: string) => ui.has(name);

/**
 * A UI icon, e.g. <Icon name="tabs/today" />. Decorative unless given a
 * `label`. Falls back to `fallback` (usually the old emoji) if the file is missing.
 */
export function Icon({ name, label, class: cls = '', fallback }: { name: string; label?: string; class?: string; fallback?: string }) {
  const svg = ui.get(name);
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
 * Full-colour artwork: Ellie, the scenes, avatars, confetti. A scene
 * with a `-dark` twin (its night version) switches with the phone's theme.
 */
export function Art({ name, alt = '', class: cls = '', ...rest }: { name: string; alt?: string; class?: string } & Omit<JSX.HTMLAttributes<HTMLImageElement>, 'class'>) {
  const src = art.get(name);
  if (!src) return null;
  const img = <img class={`art ${cls}`} src={src} alt={alt} draggable={false} {...rest} />;
  const dark = art.get(`${name}-dark`);
  if (!dark) return img;
  return (
    <picture class="art-pic">
      <source srcset={dark} media="(prefers-color-scheme: dark)" />
      {img}
    </picture>
  );
}

export const artUrl = (name: string) => art.get(name) ?? null;

/** Caregiver avatar by role (avatars/a, avatars/b). */
export const avatarName = (role: 'a' | 'b') => `avatars/${role}`;
