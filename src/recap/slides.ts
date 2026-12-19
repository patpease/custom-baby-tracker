// The monthly recap's slides, drawn on a canvas so the same
// picture plays in the app and goes into the GIF. Each slide is a bold flat
// field in one colour (the --recap-* tokens, the same in light and dark: the
// slides are pictures), big Fredoka numbers and the Ellie art.
import { artUrl } from '../icons';
import { G_PER_LB, G_PER_OZ, ML_PER_OZ, formatLength, formatVolume, trim, type Units } from '../../shared/units.ts';
import type { Recap, Role } from '../../shared/recap.ts';
import { say, type Pronouns } from '../../shared/pronouns.ts';

export const W = 360;
export const H = 640;
const M = 28; // side margin

export interface SlideCtx { recap: Recap; name: string; units: Units; art: Map<string, HTMLImageElement>; c: Record<string, string> }
export interface Slide { key: string; ground: string; ink: string; alt: string; draw: (g: CanvasRenderingContext2D, x: SlideCtx) => void }

const TOKENS = ['night', 'butter', 'honey', 'green', 'mint', 'lilac', 'violet', 'pink', 'cream', 'ink', 'white'] as const;
/** The slide colours, from the tokens in styles.css. */
export function recapColours(): Record<string, string> {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(TOKENS.map((t) => [t, css.getPropertyValue(`--recap-${t}`).trim()]));
}

export async function readyFonts() {
  try {
    await Promise.all(['600 40px Fredoka', '500 40px Fredoka', '700 20px Nunito', '800 20px Nunito'].map((f) => document.fonts.load(f)));
  } catch {
    /* the fallback font is fine */
  }
}

/** Loads the art as images a canvas can draw (an SVG needs a size of its own for Safari). */
export async function loadArt(names: string[]): Promise<Map<string, HTMLImageElement>> {
  const out = new Map<string, HTMLImageElement>();
  await Promise.all(names.map(async (name) => {
    const url = artUrl(name);
    if (!url) return;
    try {
      // Small files are inlined by the build as data: links, which the CSP won't let fetch() read.
      let svg = url.startsWith('data:image/svg+xml;base64,') ? atob(url.slice(url.indexOf(',') + 1))
        : url.startsWith('data:') ? decodeURIComponent(url.slice(url.indexOf(',') + 1))
        : await (await fetch(url)).text();
      const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
      if (vb && !/<svg[^>]*\swidth=/.test(svg)) svg = svg.replace('<svg ', `<svg width="${Number(vb[1]) * 4}" height="${Number(vb[2]) * 4}" `);
      const img = new Image();
      img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      await img.decode();
      out.set(name, img);
    } catch {
      /* a missing picture leaves a gap, nothing worse */
    }
  }));
  return out;
}

// ── drawing helpers ─────────────────────────────────────────────────────────
type Font = { size: number; head?: boolean; weight?: number };
const font = (f: Font) => `${f.weight ?? (f.head ? 600 : 800)} ${f.size}px ${f.head ? 'Fredoka' : 'Nunito'}, ui-rounded, system-ui, sans-serif`;

/** One line, shrunk to fit `max` if it must. Returns the size used. */
function line(g: CanvasRenderingContext2D, s: string, x: number, y: number, f: Font, color: string, align: CanvasTextAlign = 'left', max = W - 2 * M): number {
  let size = f.size;
  g.font = font({ ...f, size });
  while (g.measureText(s).width > max && size > 10) g.font = font({ ...f, size: --size });
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillText(s, x, y);
  return size;
}

/** Wrapped text; returns the y after the last line. */
function para(g: CanvasRenderingContext2D, s: string, x: number, y: number, f: Font, color: string, lh = 1.2, max = W - 2 * M, align: CanvasTextAlign = 'left'): number {
  g.font = font(f);
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (g.measureText(next).width > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  for (const l of lines) {
    line(g, l, x, y, f, color, align, max);
    y += f.size * lh;
  }
  return y;
}

const label = (g: CanvasRenderingContext2D, s: string, y: number, color: string) => {
  g.save();
  g.globalAlpha = 0.85;
  g.letterSpacing = '1.5px';
  line(g, s.toUpperCase(), M, y, { size: 15 }, color);
  g.restore();
};

function art(g: CanvasRenderingContext2D, x: SlideCtx, name: string, cx: number, cy: number, w: number, rot = 0) {
  const img = x.art.get(name);
  if (!img) return;
  const h = (w * img.naturalHeight) / img.naturalWidth;
  g.save();
  g.translate(cx, cy);
  if (rot) g.rotate((rot * Math.PI) / 180);
  g.drawImage(img, -w / 2, -h / 2, w, h);
  g.restore();
}

/** Big soft circles behind everything: the ink at a low opacity, so no new colour. */
function blobs(g: CanvasRenderingContext2D, color: string, spots: [number, number, number][]) {
  g.save();
  g.fillStyle = color;
  g.globalAlpha = 0.08;
  for (const [x, y, r] of spots) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

const DATE = (k: string, o: Intl.DateTimeFormatOptions) => new Date(`${k}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
const dayName = (k: string) => DATE(k, { weekday: 'short', month: 'short', day: 'numeric' });
const short = (k: string) => DATE(k, { month: 'short', day: 'numeric' });
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];

/** A month's worth of milk, to the whole ounce (or ml, or litres past 1,000). */
export function bigVolume(ml: number, u: Units): string {
  if (u.volume_unit === 'oz') return `${Math.round(ml / ML_PER_OZ).toLocaleString('en-US')} oz`;
  return ml >= 1000 ? `${trim(ml / 1000, 1)} L` : `${Math.round(ml)} ml`;
}
/** A gain in weight: "1 lb 6 oz", "14 oz", "0.62 kg". */
export function gain(g: number, u: Units): string {
  if (u.weight_unit === 'kg') return `${trim(g / 1000, 2)} kg`;
  const lb = Math.floor(g / G_PER_LB);
  const oz = Math.round((g - lb * G_PER_LB) / G_PER_OZ);
  return lb ? `${lb} lb${oz ? ` ${oz} oz` : ''}` : `${oz} oz`;
}

/** The progress marks along the top, Wrapped-style: one per slide, filled up to this one. */
export function marks(g: CanvasRenderingContext2D, i: number, n: number, color: string) {
  const gap = 4;
  const w = (W - 2 * 16 - gap * (n - 1)) / n;
  g.save();
  g.fillStyle = color;
  for (let k = 0; k < n; k++) {
    g.globalAlpha = k <= i ? 0.9 : 0.25;
    g.beginPath();
    g.roundRect(16 + k * (w + gap), 14, w, 3, 1.5);
    g.fill();
  }
  g.restore();
}

// ── the slides ──────────────────────────────────────────────────────────────
export const ART_NAMES = ['illustrations/mascot', 'recap/crown', 'recap/bottles', 'recap/diapers', 'avatars/a', 'avatars/b', 'celebrate/star', 'celebrate/heart', 'celebrate/treat', 'celebrate/leaf'];
export const artFor = (r: Recap) => [...ART_NAMES, ...r.milestones.filter((m) => m.sticker).map((m) => `stickers/${m.key}`)];

export function slidesFor(r: Recap, name: string, u: Units, c: Record<string, string>, pron: Pronouns = 'they'): Slide[] {
  const sy = (t: string) => say(t, pron, name);
  const v = (ml: number) => formatVolume(ml, u.volume_unit);
  const s: Slide[] = [];
  const whose = `${name}’s`;
  const month = r.n <= ORDINAL.length ? `${ORDINAL[r.n - 1]} month` : `month ${r.n}`;

  s.push({
    key: 'cover', ground: c.night, ink: c.white,
    alt: `${whose} ${month}: ${short(r.start)} to ${short(r.end)}`,
    draw(g, x) {
      blobs(g, c.white, [[300, 120, 120], [40, 560, 140]]);
      for (const [px, py, w, rot] of [[60, 120, 28, 0], [300, 70, 20, 0], [326, 236, 22, 0], [44, 400, 16, 0]] as const) art(g, x, 'celebrate/star', px, py, w, rot);
      line(g, `Month ${r.n} recap`, M, 196, { size: 17 }, c.butter);
      let y = para(g, whose, M, 250, { size: 46, head: true }, c.white, 1.05);
      y = para(g, month, M, y, { size: 46, head: true }, c.white, 1.05);
      line(g, `${short(r.start)} – ${short(r.end)}`, M, y + 6, { size: 20, weight: 700 }, c.white);
      art(g, x, 'illustrations/mascot', W / 2, 500, 250);
    },
  });

  if (r.fed.ml > 0) {
    s.push({
      key: 'fed', ground: c.butter, ink: c.ink,
      alt: `${sy('{They}')} drank ${bigVolume(r.fed.ml, u)} in ${plural(r.fed.bottles, 'bottle')}, about ${v(r.fed.perDayMl)} a day.`,
      draw(g, x) {
        blobs(g, c.ink, [[330, 150, 110], [20, 610, 120]]);
        label(g, sy('This month {they} drank'), 110, c.ink);
        line(g, bigVolume(r.fed.ml, u), M, 200, { size: 86, head: true }, c.ink);
        let y = para(g, `in ${plural(r.fed.bottles, 'bottle')}`, M, 246, { size: 24, weight: 700 }, c.ink);
        y = para(g, `About ${v(r.fed.perDayMl)} a day`, M, y + 14, { size: 20, weight: 700 }, c.ink);
        if (r.fed.targetDays) para(g, `Target met on ${r.fed.targetMet} of ${plural(r.fed.targetDays, 'day')}`, M, y + 6, { size: 20, weight: 700 }, c.ink);
        art(g, x, 'recap/bottles', 222, 500, 250);
      },
    });
  }
  if (r.feedDay) {
    const d = r.feedDay;
    s.push({
      key: 'feed-day', ground: c.honey, ink: c.ink,
      alt: `Hungriest day: ${dayName(d.day)}, ${plural(d.bottles, 'bottle')}, ${v(d.ml)}.`,
      draw(g, x) {
        blobs(g, c.ink, [[60, 120, 90], [320, 560, 150]]);
        label(g, 'Hungriest day', 110, c.ink);
        line(g, dayName(d.day), M, 176, { size: 52, head: true }, c.ink);
        para(g, `${plural(d.bottles, 'bottle')} · ${v(d.ml)}`, M, 222, { size: 24, weight: 700 }, c.ink);
        art(g, x, 'recap/crown', 250, 330, 110, 12);
        art(g, x, 'recap/bottles', 160, 480, 220);
        for (const [px, py] of [[60, 360], [320, 430], [80, 590]] as const) art(g, x, 'celebrate/star', px, py, 22);
      },
    });
  }
  if (r.diapers.total > 0) {
    s.push({
      key: 'diapers', ground: c.green, ink: c.white,
      alt: `Diapers changed: ${r.diapers.total}, ${r.diapers.wet} wet and ${r.diapers.dirty} dirty.`,
      draw(g, x) {
        blobs(g, c.white, [[320, 130, 120], [40, 600, 120]]);
        label(g, 'Diapers changed', 110, c.white);
        line(g, r.diapers.total.toLocaleString('en-US'), M, 200, { size: 96, head: true }, c.white);
        let y = para(g, `${r.diapers.wet.toLocaleString('en-US')} wet · ${r.diapers.dirty.toLocaleString('en-US')} dirty`, M, 246, { size: 24, weight: 700 }, c.white);
        para(g, `About ${trim(r.diapers.total / r.days, 1)} a day`, M, y + 14, { size: 20, weight: 700 }, c.white);
        art(g, x, 'recap/diapers', W / 2, 480, 270);
      },
    });
  }
  if (r.diaperDay) {
    const d = r.diaperDay;
    s.push({
      key: 'diaper-day', ground: c.mint, ink: c.ink,
      alt: `Busiest diaper day: ${dayName(d.day)}, ${plural(d.count, 'diaper')}.`,
      draw(g, x) {
        blobs(g, c.ink, [[300, 120, 100], [30, 520, 130]]);
        label(g, 'Busiest diaper day', 110, c.ink);
        line(g, dayName(d.day), M, 176, { size: 52, head: true }, c.ink);
        para(g, `${plural(d.count, 'diaper')} in one day`, M, 222, { size: 24, weight: 700 }, c.ink);
        art(g, x, 'recap/diapers', 200, 440, 230, -4);
        for (const [px, py] of [[64, 330], [310, 300], [300, 590]] as const) art(g, x, 'celebrate/heart', px, py, 24);
      },
    });
  }

  const t = r.team;
  if (t.diapers.a + t.diapers.b + t.bottles.a + t.bottles.b > 0) {
    const win = (k: Record<Role, number>): Role | null => (k.a > k.b ? 'a' : k.b > k.a ? 'b' : null);
    const dw = win(t.diapers);
    const bw = win(t.bottles);
    const sayD = dw ? `Diaper champ: ${t.names[dw]}` : 'Diapers: a tie!';
    const sayB = bw ? `Bottle boss: ${t.names[bw]}` : 'Bottles: a tie!';
    s.push({
      key: 'team', ground: c.lilac, ink: c.ink,
      alt: `${t.names.a} and ${t.names.b}. Diapers: ${t.names.a} ${t.diapers.a}, ${t.names.b} ${t.diapers.b}. Bottles: ${t.names.a} ${t.bottles.a}, ${t.names.b} ${t.bottles.b}. ${sayD}. ${sayB}.`,
      draw(g, x) {
        blobs(g, c.ink, [[330, 600, 140]]);
        label(g, `Team ${name}`, 82, c.ink);
        line(g, 'Who did the most?', M, 124, { size: 32, head: true }, c.ink);
        const col = { a: 168, b: 278 };
        for (const role of ['a', 'b'] as const) {
          art(g, x, `avatars/${role}`, col[role], 186, 70);
          line(g, t.names[role], col[role], 244, { size: 18, weight: 800 }, c.ink, 'center', 100);
        }
        const row = (title: string, k: Record<Role, number>, w: Role | null, y: number) => {
          line(g, title, M, y, { size: 20, weight: 800 }, c.ink);
          for (const role of ['a', 'b'] as const) {
            if (w === role) art(g, x, 'recap/crown', col[role], y - 62, 44);
            line(g, k[role].toLocaleString('en-US'), col[role], y + 4, { size: 40, head: true }, c.ink, 'center', 100);
          }
        };
        row('Diapers', t.diapers, dw, 340);
        row('Bottles', t.bottles, bw, 446);
        g.save();
        g.fillStyle = c.ink;
        g.globalAlpha = 0.12;
        g.fillRect(M, 488, W - 2 * M, 2);
        g.restore();
        line(g, sayD, M, 536, { size: 22, head: true }, c.ink);
        line(g, sayB, M, 570, { size: 22, head: true }, c.ink);
      },
    });
  }

  if (r.pump.sessions > 0) {
    const p = r.pump;
    s.push({
      key: 'pump', ground: c.violet, ink: c.white,
      alt: `${p.by ?? 'Pumped'}${p.by ? ' pumped' : ''} ${bigVolume(p.ml, u)} in ${plural(p.sessions, 'session')}.${p.bestDay ? ` Best day ${dayName(p.bestDay.day)}, ${v(p.bestDay.ml)}.` : ''}${p.freezerMl > 0 ? ` ${v(p.freezerMl)} in the freezer at month’s end.` : ''}`,
      draw(g, x) {
        blobs(g, c.white, [[310, 140, 120], [50, 590, 110]]);
        label(g, p.by ? `${p.by} pumped` : 'Pumped', 110, c.white);
        line(g, bigVolume(p.ml, u), M, 200, { size: 86, head: true }, c.white);
        let y = para(g, `in ${plural(p.sessions, 'session')}`, M, 246, { size: 24, weight: 700 }, c.white);
        if (p.bestDay) y = para(g, `Best day: ${dayName(p.bestDay.day)} · ${v(p.bestDay.ml)}`, M, y + 14, { size: 20, weight: 700 }, c.white);
        if (p.freezerMl > 0) para(g, `${v(p.freezerMl)} in the freezer at month’s end`, M, y + 6, { size: 20, weight: 700 }, c.white);
        for (const [px, py, w] of [[90, 470, 56], [200, 520, 72], [290, 440, 44], [130, 580, 36]] as const) art(g, x, 'celebrate/heart', px, py, w);
      },
    });
  }

  const gr = r.growth;
  const wGain = gr?.weightToG != null && gr.weightFromG != null ? gr.weightToG - gr.weightFromG : null;
  const lGain = gr?.lengthToMm != null && gr.lengthFromMm != null ? gr.lengthToMm - gr.lengthFromMm : null;
  if ((wGain !== null && wGain > 0) || (lGain !== null && lGain > 0)) {
    const hero = wGain !== null && wGain > 0 ? `+${gain(wGain, u)}` : `+${formatLength(lGain!, u.length_unit)}`;
    const second = wGain !== null && wGain > 0 && lGain !== null && lGain > 0 ? `and ${formatLength(lGain, u.length_unit)} taller` : null;
    s.push({
      key: 'growth', ground: c.pink, ink: c.ink,
      alt: `${sy('{They}')} grew ${hero}${second ? ` ${second}` : ''}.`,
      draw(g, x) {
        blobs(g, c.ink, [[40, 130, 100], [320, 560, 140]]);
        label(g, sy('{They} grew'), 110, c.ink);
        line(g, hero, M, 196, { size: 72, head: true }, c.ink);
        if (second) para(g, second, M, 242, { size: 24, weight: 700 }, c.ink);
        art(g, x, 'illustrations/mascot', W / 2, 460, 240);
        for (const [px, py] of [[60, 330], [310, 320]] as const) art(g, x, 'celebrate/treat', px, py, 30);
      },
    });
  }

  const ms = r.milestones;
  s.push({
    key: 'milestones', ground: c.cream, ink: c.ink,
    alt: ms.length ? `${sy('{Their}')} firsts: ${ms.map((m) => `${sy(m.text)} (${short(m.on)})`).join('; ')}.` : 'Big things are coming.',
    draw(g, x) {
      blobs(g, c.ink, [[330, 120, 100]]);
      label(g, sy('{Their} firsts'), 110, c.ink);
      if (!ms.length) {
        para(g, 'Big things are coming', M, 168, { size: 40, head: true }, c.ink, 1.1);
        art(g, x, 'illustrations/mascot', W / 2, 430, 260);
        return;
      }
      line(g, ms.length === 1 ? '1 milestone' : `${ms.length} milestones`, M, 166, { size: 40, head: true }, c.ink);
      const shown = ms.slice(0, 6);
      const cols = shown.length === 1 ? 1 : 2;
      const cw = (W - 2 * M) / cols;
      shown.forEach((m, i) => {
        const cx = M + cw * (i % cols) + cw / 2;
        const top = 196 + Math.floor(i / cols) * 140;
        const size = cols === 1 ? 150 : 84;
        art(g, x, m.sticker ? `stickers/${m.key}` : 'celebrate/star', cx, top + size / 2, m.sticker ? size : size * 0.6);
        const y = para(g, sy(m.text), cx, top + size + 20, { size: 13, weight: 800 }, c.ink, 1.15, cw - 12, 'center');
        line(g, short(m.on), cx, Math.min(y + 2, top + 138), { size: 12, weight: 700 }, c.ink, 'center', cw - 12);
      });
      if (ms.length > shown.length) line(g, `and ${ms.length - shown.length} more`, W / 2, 620, { size: 14, weight: 800 }, c.ink, 'center');
    },
  });

  s.push({
    key: 'end', ground: c.night, ink: c.white,
    alt: `Here’s to Month ${r.n + 1}. Love, ${t.names.a} and ${t.names.b}.`,
    draw(g, x) {
      blobs(g, c.white, [[60, 140, 120], [320, 520, 120]]);
      for (const [px, py, w] of [[300, 110, 34], [326, 330, 28], [48, 420, 22], [120, 90, 20]] as const) art(g, x, 'celebrate/heart', px, py, w);
      let y = para(g, 'Here’s to', M, 200, { size: 46, head: true }, c.white, 1.05);
      y = para(g, `Month ${r.n + 1}`, M, y, { size: 46, head: true }, c.butter, 1.05);
      line(g, `Love, ${t.names.a} and ${t.names.b}`, M, y + 6, { size: 20, weight: 700 }, c.white);
      art(g, x, 'illustrations/mascot', W / 2, 500, 230);
    },
  });
  return s;
}

/** Draws slide i (with its progress marks) at `scale` × the 360 × 640 design. */
export function paint(g: CanvasRenderingContext2D, slides: Slide[], i: number, x: SlideCtx, scale: number) {
  const sl = slides[i];
  g.save();
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.fillStyle = sl.ground;
  g.fillRect(0, 0, W, H);
  marks(g, i, slides.length, sl.ink);
  sl.draw(g, x);
  g.restore();
}
