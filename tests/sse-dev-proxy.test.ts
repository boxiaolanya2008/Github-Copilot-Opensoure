import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('R8-25 Vite dev SSE proxy', () => {
  const config = read('frontend/vite.config.ts');

  it('keeps the /ws websocket proxy', () => {
    expect(config).toContain("'/ws'");
    expect(config).toContain('ws: true');
    expect(config).toContain('ws://127.0.0.1:${backendPort}');
  });

  it('proxies /events and /sse to the backend HTTP port', () => {
    expect(config).toContain("'/events': sseProxy");
    expect(config).toContain("'/sse': sseProxy");
    expect(config).toContain('target: `http://127.0.0.1:${backendPort}`');
  });

  it('disables compression and caching on SSE responses', () => {
    expect(config).toContain("proxyReq.setHeader('accept-encoding', 'identity')");
    expect(config).toContain("proxyRes.headers['cache-control'] = 'no-cache, no-transform'");
    expect(config).toContain("proxyRes.headers['x-accel-buffering'] = 'no'");
  });
});
