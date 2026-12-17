// Renders icon groups to one PNG contact sheet, light and dark side by side,
// at reading size (48 px) and real tab/button size (24 px), for review.
// Usage: node scripts/contact-sheet.mjs out.png log actions [tabs …]
import { chromium } from 'playwright-core';
import { readdirSync, readFileSync } from 'node:fs';

const [out, ...groups] = process.argv.slice(2);
if (!out || !groups.length) throw new Error('usage: contact-sheet.mjs out.png group [group…]');

// Light and dark values of the tokens icons are drawn in (src/styles.css).
const THEMES = {
  light: { bg: '#f7f4fc', card: '#ffffff', ink: '#2e2a4a', soft: '#6a6488', icon: '#5b5683' },
  dark: { bg: '#17152a', card: '#24203e', ink: '#ece8fb', soft: '#aaa3cc', icon: '#d6d1f7' },
};

const cells = (group) =>
  readdirSync(`src/icons/${group}`).filter((f) => f.endsWith('.svg')).sort().map((f) => {
    const svg = readFileSync(`src/icons/${group}/${f}`, 'utf8');
    return `<figure><div class="big">${svg}</div><div class="small">${svg}</div><figcaption>${group}/${f.replace('.svg', '')}</figcaption></figure>`;
  }).join('');

const panel = (name, t) => `
  <section style="background:${t.bg};color:${t.ink}">
    <h1>${name}</h1>
    ${groups.map((g) => `<h2 style="color:${t.soft}">${g}</h2><div class="grid" style="--card:${t.card};--icon:${t.icon}">${cells(g)}</div>`).join('')}
  </section>`;

const html = `<style>
  body { margin: 0; font: 12px/1.3 system-ui, sans-serif; display: grid; grid-template-columns: 1fr 1fr; }
  section { padding: 20px; }
  h1 { font-size: 16px; margin: 0 0 8px; } h2 { font-size: 13px; margin: 16px 0 8px; text-transform: uppercase; letter-spacing: .06em; }
  .grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
  figure { margin: 0; background: var(--card); border-radius: 14px; padding: 12px 6px 8px; display: grid; justify-items: center; gap: 6px; color: var(--icon); }
  .big svg { width: 48px; height: 48px; display: block; } .small svg { width: 24px; height: 24px; display: block; }
  figcaption { font-size: 10.5px; opacity: .8; color: inherit; text-align: center; }
</style>${panel('Light', THEMES.light)}${panel('Dark', THEMES.dark)}`;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1100, height: 400 }, deviceScaleFactor: 2 });
await page.setContent(html);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log(`contact sheet written to ${out}`);
