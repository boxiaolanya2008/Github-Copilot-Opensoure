import { defineConfig, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const backendPort = process.env.BACKEND_PORT || 7801;

// SSE streams must reach the browser unbuffered: no compression, no caching.
const sseProxy: ProxyOptions = {
  target: `http://127.0.0.1:${backendPort}`,
  changeOrigin: true,
  configure: (proxy) => {
    proxy.on('proxyReq', (proxyReq) => {
      proxyReq.setHeader('accept-encoding', 'identity');
    });
    proxy.on('proxyRes', (proxyRes) => {
      proxyRes.headers['cache-control'] = 'no-cache, no-transform';
      proxyRes.headers['x-accel-buffering'] = 'no';
    });
  },
};

// Desktop shell (Electron) sets BUILD_TARGET=desktop or ELECTRON=true.
// With base './' Vite rewrites index.html and chunk references to relative URLs
// so dist/ can be loaded from file:// or any custom app:// protocol root.
// Runtime absolute public paths (e.g. '/icons/...') and BrowserRouter still
// need an app:// protocol or hash routing in the shell; see docs/research/57-desktop-shell.md.
const isDesktopTarget =
  process.env.BUILD_TARGET === 'desktop' ||
  process.env.ELECTRON === 'true' ||
  process.env.ELECTRON === '1';

// Desktop builds default to './' (file:// / arbitrary root). When the shell
// serves dist over http with SPA fallback (desktop/main.cjs static server),
// pass --base / to scripts/desktop-build.mjs (DESKTOP_BASE=/) so deep-route
// reloads keep resolving /assets/*.
const desktopBase = process.env.DESKTOP_BASE || './';

export default defineConfig({
  base: isDesktopTarget ? desktopBase : '/',
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      '@shared': resolve(__dirname, '../shared/src'),
    },
  },
  build: {
    outDir: isDesktopTarget && process.env.DESKTOP_OUT_DIR ? process.env.DESKTOP_OUT_DIR : 'dist',
    assetsDir: 'assets',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/ws': {
        target: `ws://127.0.0.1:${backendPort}`,
        ws: true,
        changeOrigin: true,
      },
      '/events': sseProxy,
      '/sse': sseProxy,
    },
  },
});
