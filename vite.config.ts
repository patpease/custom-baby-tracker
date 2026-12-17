import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

// The app's name (README → Make it yours). Generic unless APP_NAME is set.
const APP_NAME = process.env.APP_NAME || 'Baby Tracker';
const APP_SHORT_NAME = process.env.APP_SHORT_NAME || (APP_NAME.length > 12 ? APP_NAME.split(/\s+/)[0] : APP_NAME);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Puts the name in index.html and writes manifest.webmanifest with it. */
function appName(): Plugin {
  const manifest = {
    name: APP_NAME, short_name: APP_SHORT_NAME, start_url: '/', scope: '/', display: 'standalone', orientation: 'portrait',
    background_color: '#F7F4FC', theme_color: '#F7F4FC',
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
  };
}

export default defineConfig({
  plugins: [preact(), appName()],
  define: {
    'import.meta.env.VITE_APP_NAME': JSON.stringify(APP_NAME),
    'import.meta.env.VITE_APP_SHORT_NAME': JSON.stringify(APP_SHORT_NAME),
  },
  build: { target: 'safari16', assetsDir: 'assets' },
  server: {
    port: 5173,
    // `npm run pages:dev` serves the API on 8788; plain `vite` proxies to it.
    proxy: { '/api': 'http://localhost:8788' },
  },
});
