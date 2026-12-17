// The recap player: full screen, about 3 seconds a slide with a
// short fade; tap right for next, left for back, press and hold to pause.
// Under Reduce Motion there's no fade and no auto-advance: you tap through.
// Save GIF makes the GIF on the phone and opens the share sheet.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api';
import { useApp } from '../App';
import { Icon } from '../icons';
import { H, W, artFor, loadArt, paint, readyFonts, recapColours, slidesFor, type Slide, type SlideCtx } from './slides';
import type { Recap } from '../../shared/recap.ts';
import { pronounsOf } from '../../shared/pronouns.ts';

const HOLD_MS = 3200;
const FADE_MS = 320;

const reduced = () => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

export function RecapViewer({ n, onClose }: { n: number; onClose: () => void }) {
  const { units, toast, baby } = useApp();
  const [deck, setDeck] = useState<{ slides: Slide[]; x: SlideCtx } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [saving, setSaving] = useState<number | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef(0);
  const held = useRef<{ t: ReturnType<typeof setTimeout> | null; on: boolean }>({ t: null, on: false });
  const still = reduced();

  // Load the numbers, the fonts and the art, then build the slides.
  useEffect(() => {
    let stale = false;
    (async () => {
      try {
        const { recap, name } = await api<{ recap: Recap; name: string | null }>(`/api/recap/${n}`);
        const [art] = await Promise.all([loadArt(artFor(recap)), readyFonts()]);
        const c = recapColours();
        const who = name || 'Your baby';
        if (!stale) setDeck({ slides: slidesFor(recap, who, units, c, pronounsOf(baby)), x: { recap, name: who, units, art, c } });
      } catch (e) {
        if (!stale) setError((e as Error).message);
      }
    })();
    return () => {
      stale = true;
    };
  }, [n]);

  // The tab bar sits above the page, so hide it while the recap is open.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('recap-open');
    return () => root.classList.remove('recap-open');
  }, []);

  // Fit a 9:16 picture in the room between the top and bottom bars.
  useEffect(() => {
    const fit = () => {
      const maxW = Math.min(innerWidth - 32, 480);
      const maxH = innerHeight - 150;
      const w = Math.max(160, Math.min(maxW, (maxH * W) / H));
      setBox({ w: Math.floor(w), h: Math.floor((w * H) / W) });
    };
    fit();
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, []);

  // Draw the slide, fading in from the one before.
  useEffect(() => {
    const el = canvas.current;
    if (!deck || !el || !box.w) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    el.width = Math.round(box.w * dpr);
    el.height = Math.round(box.h * dpr);
    const g = el.getContext('2d')!;
    const scale = (box.w * dpr) / W;
    const from = shown.current;
    shown.current = i;
    if (still || from === i) {
      g.globalAlpha = 1;
      paint(g, deck.slides, i, deck.x, scale);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const a = Math.min(1, (t - t0) / FADE_MS);
      g.globalAlpha = 1;
      paint(g, deck.slides, from, deck.x, scale);
      g.globalAlpha = a;
      paint(g, deck.slides, i, deck.x, scale);
      if (a < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [deck, i, box]);

  // On to the next slide every few seconds; it stops on the last.
  useEffect(() => {
    if (!deck || still || paused || saving !== null || i >= deck.slides.length - 1) return;
    const t = setTimeout(() => setI(i + 1), HOLD_MS);
    return () => clearTimeout(t);
  }, [deck, i, paused, saving]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') back();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  const count = deck?.slides.length ?? 0;
  const next = () => setI((k) => (k >= count - 1 ? 0 : k + 1));
  const back = () => setI((k) => Math.max(0, k - 1));

  const down = () => {
    held.current.t = setTimeout(() => {
      held.current.on = true;
      setPaused(true);
    }, 250);
  };
  const up = (e: PointerEvent) => {
    if (held.current.t) clearTimeout(held.current.t);
    if (held.current.on) {
      held.current.on = false;
      setPaused(false);
      return;
    }
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (e.clientX - r.left < r.width / 3) back();
    else next();
  };

  async function saveGif() {
    if (!deck || saving !== null) return;
    setSaving(0);
    try {
      const { makeGif } = await import('./gif');
      const blob = await makeGif(deck.slides, deck.x, (p) => setSaving(p));
      const file = new File([blob], `${deck.x.name}-month-${n}-recap.gif`.replace(/\s+/g, '-'), { type: 'image/gif' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Month ${n} recap` }).catch((e) => {
          if ((e as Error).name !== 'AbortError') throw e;
        });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      }
    } catch (e) {
      toast(`Couldn’t make the GIF: ${(e as Error).message}`);
    } finally {
      setSaving(null);
    }
  }

  const slide = deck?.slides[i];
  return (
    <div class="recap" role="dialog" aria-modal="true" aria-label={`Month ${n} recap`} style={slide ? { background: slide.ground, color: slide.ink } : undefined}>
      <div class="recap-top">
        <button type="button" class="recap-close" onClick={onClose} aria-label="Close"><Icon name="actions/close" /></button>
      </div>
      <div class="recap-stage">
        {error ? <p class="recap-msg">{error}</p>
        : !deck ? <p class="recap-msg">Putting the month together…</p>
        : (
          <div class="recap-frame" style={{ width: `${box.w}px`, height: `${box.h}px` }}
            onPointerDown={down} onPointerUp={up} onPointerCancel={() => held.current.t && clearTimeout(held.current.t)}>
            <canvas ref={canvas} style={{ width: `${box.w}px`, height: `${box.h}px` }} role="img" aria-label={slide?.alt} />
          </div>
        )}
      </div>
      <p class="sr-only" aria-live="polite">{slide ? `Slide ${i + 1} of ${count}. ${slide.alt}` : ''}</p>
      <div class="recap-bottom">
        <button type="button" class="btn recap-save" onClick={saveGif} disabled={!deck || saving !== null} style={slide ? { background: slide.ink, color: slide.ground } : undefined}>
          {saving !== null ? `Making the GIF… ${Math.round(saving * 100)}%` : 'Save GIF'}
        </button>
        <p class="recap-hint">{still ? 'Tap right for next, left for back' : paused ? 'Paused' : 'Tap to skip · hold to pause'}</p>
      </div>
    </div>
  );
}
