// Private photos: fetched with this phone's token and shown from a blob URL
// (an <img src> can't send the token). Kept in memory while the app is open.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../icons';
import { api, getToken } from '../api';
import { resizeImage } from '../image';

const cache = new Map<string, Promise<string>>();

function photoUrl(key: string): Promise<string> {
  let p = cache.get(key);
  if (!p) {
    p = fetch(`/api/photos/${key}`, { headers: { Authorization: `Bearer ${getToken() ?? ''}` } })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('Couldn’t load that photo'))))
      .then((b) => URL.createObjectURL(b));
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

export function Photo({ photoKey, alt = '', class: cls = '', onClick }: { photoKey: string; alt?: string; class?: string; onClick?: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    photoUrl(photoKey).then((u) => live && setSrc(u)).catch(() => live && setSrc(''));
    return () => {
      live = false;
    };
  }, [photoKey]);
  if (src === null) return <span class={`photo photo-loading ${cls}`} aria-label="Loading photo" />;
  if (!src) return <span class={`photo photo-missing ${cls}`}>Photo unavailable</span>;
  return onClick
    ? <button type="button" class="photo-btn" onClick={onClick}><img class={`photo ${cls}`} src={src} alt={alt} /></button>
    : <img class={`photo ${cls}`} src={src} alt={alt} />;
}

/**
 * A photo full screen. The page itself never zooms (src/noZoom.ts), so the
 * viewer zooms the photo: pinch, or double-tap it; scroll to look around.
 * Tap outside the photo, or the close button, to go back.
 */
export function PhotoViewer({ photoKey, onClose }: { photoKey: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const now = useRef(1);
  const fit = useRef({ w: 0, h: 0 }); // the photo's size at 1×
  const lastTap = useRef(0);
  const clamp = (v: number) => Math.min(4, Math.max(1, v));

  const zoomTo = (next: number) => {
    const el = box.current;
    if (!el) return;
    if (now.current === 1) {
      const img = el.querySelector('img');
      if (!img) return;
      fit.current = { w: img.clientWidth, h: img.clientHeight };
    }
    // Keep whatever is in the middle of the screen in the middle.
    const size = (s: number) => ({ w: Math.max(fit.current.w * s, el.clientWidth), h: Math.max(fit.current.h * s, el.clientHeight) });
    const before = size(now.current);
    const after = size(next);
    const cx = (el.scrollLeft + el.clientWidth / 2) / before.w;
    const cy = (el.scrollTop + el.clientHeight / 2) / before.h;
    now.current = next;
    setScale(next);
    requestAnimationFrame(() => {
      el.scrollLeft = cx * after.w - el.clientWidth / 2;
      el.scrollTop = cy * after.h - el.clientHeight / 2;
    });
  };

  useEffect(() => {
    const el = box.current!;
    let base = 1;
    const start = (e: Event) => { e.preventDefault(); base = now.current; };
    const change = (e: Event) => { e.preventDefault(); zoomTo(clamp(base * (e as Event & { scale: number }).scale)); };
    el.addEventListener('gesturestart', start, { passive: false });
    el.addEventListener('gesturechange', change, { passive: false });
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => {
      el.removeEventListener('gesturestart', start);
      el.removeEventListener('gesturechange', change);
      removeEventListener('keydown', esc);
    };
  }, []);

  function tapPhoto(e: Event) {
    e.stopPropagation();
    const t = Date.now();
    if (t - lastTap.current < 300) {
      zoomTo(now.current > 1 ? 1 : 2.5);
      lastTap.current = 0;
    } else lastTap.current = t;
  }

  const z = scale > 1;
  const w = fit.current.w * scale;
  const h = fit.current.h * scale;
  return (
    <div ref={box} class={`photo-viewer ${z ? 'is-zoomed' : ''}`} role="dialog" aria-label="Photo" onClick={onClose}>
      <button type="button" class="icon-btn photo-viewer-close" onClick={(e) => { e.stopPropagation(); onClose(); }} aria-label="Close"><Icon name="actions/close" /></button>
      <div class="photo-viewer-frame" onClick={tapPhoto}
        style={z ? { width: `max(100%, ${w}px)`, height: `max(100%, ${h}px)`, '--w': `${w}px`, '--h': `${h}px` } : undefined}>
        <Photo photoKey={photoKey} alt="" class="photo-full" />
      </div>
    </div>
  );
}

/** Resizes on the phone, uploads, and returns the new photo's key. */
export async function uploadPhoto(file: File): Promise<string> {
  const blob = await resizeImage(file);
  return (await api<{ key: string }>('/api/photos', { method: 'PUT', raw: blob })).key;
}
