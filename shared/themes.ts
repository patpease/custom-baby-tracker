// The picture themes (design/themes.py draws them; .claude/skills/new-theme
// explains how to add one). A theme is a friend who appears in the scenes,
// stickers and avatars, plus the app's colours (styles.css, [data-theme]).
// It's a family setting: both phones show the same one.

export interface Theme {
  id: string;
  /** What the app calls the friend: "Ellie's picture book". */
  name: string;
  animal: string;
  /** Their own confetti piece (celebrate/treat). */
  treat: string;
  /** The page background, light and dark, for the status bar (theme-color). */
  bg: [light: string, dark: string];
}

export const THEMES: readonly Theme[] = [
  { id: 'elephant', name: 'Ellie', animal: 'elephant', treat: 'Peanut', bg: ['#F7F4FC', '#17152A'] },
  { id: 'lion', name: 'Leo', animal: 'lion', treat: 'Paw print', bg: ['#F3F7FD', '#111A2C'] },
  { id: 'bear', name: 'Honey', animal: 'bear', treat: 'Honey pot', bg: ['#FDF9EE', '#1C170D'] },
];

export const DEFAULT_THEME = 'elephant';

export const isTheme = (v: unknown): v is string => typeof v === 'string' && THEMES.some((t) => t.id === v);

export const themeOf = (id: string | null | undefined): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];

/**
 * The pictures that show the friend, so wear the bow. The bow is the girl's:
 * each of these also has a twin without it under no-bow/ (src/icons/no-bow/
 * for the default theme, src/icons/themes/<id>/no-bow/ for the others), used
 * when the baby's profile says boy or isn't set (`wearsBow`).
 */
export function bowArt(stickerKeys: readonly string[]): string[] {
  const scenes = ['pond', 'hilltop', 'platform', 'spilled-milk', 'home'];
  return [
    'illustrations/mascot',
    ...scenes.flatMap((s) => [`illustrations/${s}`, `illustrations/${s}-dark`]),
    ...stickerKeys.map((k) => `stickers/${k}`),
  ];
}

/** The friend wears a bow only for a girl (Baby → Profile → Growth charts for). */
export const wearsBow = (sex: string | null | undefined) => sex === 'girl';

/**
 * The art every theme other than the default draws for itself, under
 * src/icons/themes/<id>/. Anything else (UI icons, star, heart and leaf
 * confetti, the recap pieces) is shared and comes from src/icons/.
 */
export function themedArt(stickerKeys: readonly string[]): string[] {
  const scenes = ['pond', 'hilltop', 'platform', 'spilled-milk', 'home'];
  return [
    'illustrations/mascot',
    ...scenes.flatMap((s) => [`illustrations/${s}`, `illustrations/${s}-dark`]),
    'avatars/a', 'avatars/b',
    'celebrate/treat',
    'tabs/today', 'settings/profile',
    ...stickerKeys.map((k) => `stickers/${k}`),
  ];
}
