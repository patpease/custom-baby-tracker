// Renders the app icons to the PNG sizes iOS and the manifest want: public/icon.svg
// (Ellie, the default) and each design/app-icons/<theme>/[no-bow/]icon.svg beside it.
// Uses the Chromium that Playwright already has; run with `npm run icons`.
// A build with APP_ICON=<theme> ships that theme's set (vite.config.ts).
import { chromium } from 'playwright-core';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const sizes = { 'apple-touch-icon.png': 180, 'icon-192.png': 192, 'icon-512.png': 512 };
const themes = existsSync('design/app-icons') ? readdirSync('design/app-icons').map((t) => `design/app-icons/${t}`) : [];
// Each theme's icon, and its no-bow twin (APP_ICON_BOW=false); Ellie's bowed one is public/.
const dirs = ['public', ...themes.flatMap((d) => [d, `${d}/no-bow`])].filter((d) => existsSync(`${d}/icon.svg`));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
for (const dir of dirs) {
  const svg = readFileSync(`${dir}/icon.svg`, 'utf8');
  for (const [file, size] of Object.entries(sizes)) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    // iOS rounds the corners itself, so the touch icon is full-bleed (no rx).
    const full = svg.replace('rx="112"', file.startsWith('apple') ? 'rx="0"' : 'rx="112"');
    await page.setContent(`<style>html,body{margin:0;background:transparent}</style>${full.replace('<svg ', `<svg width="${size}" height="${size}" `)}`);
    await page.screenshot({ path: `${dir}/${file}`, omitBackground: true });
    await page.close();
  }
}
await browser.close();
console.log(`icons written for ${dirs.join(', ')}`);
