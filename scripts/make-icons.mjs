// Renders public/icon.svg to the PNG sizes iOS and the manifest want.
// Uses the Chromium that Playwright already has; run with `npm run icons`.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

const svg = readFileSync('public/icon.svg', 'utf8');
const sizes = { 'apple-touch-icon.png': 180, 'icon-192.png': 192, 'icon-512.png': 512 };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
for (const [file, size] of Object.entries(sizes)) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  // iOS rounds the corners itself, so the touch icon is full-bleed (no rx).
  const full = svg.replace('rx="112"', file.startsWith('apple') ? 'rx="0"' : 'rx="112"');
  await page.setContent(`<style>html,body{margin:0;background:transparent}</style>${full.replace('<svg ', `<svg width="${size}" height="${size}" `)}`);
  await page.screenshot({ path: `public/${file}`, omitBackground: true });
  await page.close();
}
await browser.close();
console.log('icons written');
