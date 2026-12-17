// The recap as a GIF, made on the phone: no outside service sees
// their data. Loaded only when Save GIF is tapped, so the app stays small.
// Tall 9:16 at 720 × 1280; each slide holds about 3 seconds, with a short
// two-step fade into the next, and the loop runs forever.
import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { H, W, paint, type Slide, type SlideCtx } from './slides';

export const HOLD_MS = 3000;
const FADE = [1 / 3, 2 / 3];
const FADE_MS = 120;
const SCALE = 2;

export async function makeGif(slides: Slide[], x: SlideCtx, onProgress?: (done: number) => void): Promise<Blob> {
  const w = W * SCALE;
  const h = H * SCALE;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  const gif = GIFEncoder();
  const total = slides.length * (1 + FADE.length);
  let done = 0;
  const frame = (delay: number) => {
    const { data } = g.getImageData(0, 0, w, h);
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), w, h, { palette, delay });
    onProgress?.(++done / total);
  };
  for (let i = 0; i < slides.length; i++) {
    g.globalAlpha = 1;
    paint(g, slides, i, x, SCALE);
    frame(HOLD_MS);
    await new Promise((r) => setTimeout(r, 0)); // let the progress show
    const next = (i + 1) % slides.length;
    for (const a of FADE) {
      g.globalAlpha = 1;
      paint(g, slides, i, x, SCALE);
      g.globalAlpha = a;
      paint(g, slides, next, x, SCALE);
      frame(FADE_MS);
    }
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}
