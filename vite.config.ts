import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { copyFileSync, existsSync } from 'node:fs';
import { isTheme, themeOf } from './shared/themes.ts';

// The app's name (README → Make it yours). Generic unless APP_NAME is set.
const APP_NAME = process.env.APP_NAME || 'Baby Tracker';
const APP_SHORT_NAME = process.env.APP_SHORT_NAME || (APP_NAME.length > 12 ? APP_NAME.split(/\s+/)[0] : APP_NAME);
// The home-screen icon's friend (README → Themes). The in-app theme is a
// setting; the icon can't change after it's on the home screen, so it's chosen here.
const APP_ICON = process.env.APP_ICON || 'elephant';
if (!isTheme(APP_ICON)) throw new Error(`APP_ICON must be one of the themes in shared/themes.ts, not "${APP_ICON}"`);
const BG = themeOf(APP_ICON).bg[0];
// The bow is the girl's: APP_ICON_BOW=false builds the icon without it.
const APP_ICON_BOW = !/^(false|0|no)$/i.test(process.env.APP_ICON_BOW ?? '');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Art shown when there's no connection, so it must already be on the phone: it goes into the bundle. The rest is cached as it's seen. */
const OFFLINE_ART = /icons\/(illustrations\/(platform|spilled-milk)(-dark)?|avatars\/\w+|celebrate\/\w+)\.svg$/;

/** Puts the name in index.html and writes manifest.webmanifest with it. */
function appName(): Plugin {
  const manifest = {
    name: APP_NAME, short_name: APP_SHORT_NAME, start_url: '/', scope: '/', display: 'standalone', orientation: 'portrait',
    background_color: BG, theme_color: BG,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
  return {
    name: 'app-name',
    transformIndexHtml: (html) => html.replaceAll('%APP_NAME%', esc(APP_NAME)).replaceAll('%APP_SHORT_NAME%', esc(APP_SHORT_NAME)),
    configureServer(server) {
      server.middlewares.use('/manifest.webmanifest', (_req, res) => {
        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(JSON.stringify(manifest, null, 2));
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: `${JSON.stringify(manifest, null, 2)}\n` });
    },
    // public/ holds Ellie's icons; another friend's or a bow-less one (design/app-icons/<theme>/[no-bow/],
    // made by design/make_theme.py and npm run icons) replace them in dist.
    writeBundle(options) {
      if (APP_ICON === 'elephant' && APP_ICON_BOW) return;
      const from = `design/app-icons/${APP_ICON}${APP_ICON_BOW ? '' : '/no-bow'}`;
      const out = options.dir ?? 'dist';
      for (const [src, dest] of [['icon.svg', 'icon.svg'], ['icon.svg', 'favicon.svg'], ['apple-touch-icon.png', 'apple-touch-icon.png'], ['icon-192.png', 'icon-192.png'], ['icon-512.png', 'icon-512.png']]) {
        if (!existsSync(`${from}/${src}`)) throw new Error(`${from}/${src} is missing: run python3 design/make_theme.py ${APP_ICON} and npm run icons`);
        copyFileSync(`${from}/${src}`, `${out}/${dest}`);
      }
    },
  };
}

export default defineConfig({
  plugins: [preact(), appName()],
  define: {
    'import.meta.env.VITE_APP_NAME': JSON.stringify(APP_NAME),
    'import.meta.env.VITE_APP_SHORT_NAME': JSON.stringify(APP_SHORT_NAME),
  },
  build: {
    target: 'safari16',
    assetsDir: 'assets',
    // Small art and what's shown offline are inlined into the bundle, but only the default theme's with
    // the bow: other themes' and bow-less files load on their own (cached for good, see _headers),
    // so every family doesn't download every friend.
    assetsInlineLimit: (file) => (file.includes('/src/icons/themes/') || file.includes('/src/icons/no-bow/') ? false : OFFLINE_ART.test(file) ? true : undefined),
  },
  server: {
    port: 5173,
    // `npm run pages:dev` serves the API on 8788; plain `vite` proxies to it.
    proxy: { '/api': 'http://localhost:8788' },
  },
});
