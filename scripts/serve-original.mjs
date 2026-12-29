#!/usr/bin/env node
// Fidelity reference: serves the ORIGINAL extracted bundle (github-app-no-soure/files/github-exe-extracted)
// and proxies WebSocket frames to the real Copilot backend (~/.copilot/run/ws.port|ws.token) when present.
// Usage: node scripts/serve-original.mjs [route=/] [port=8766]
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSET_ROOT = path.join(root, 'github-app-no-soure', 'files', 'github-exe-extracted');
const route = process.argv[2] || '/';
const port = Number(process.argv[3] || 8766);
const proxyPort = port + 1;

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.glb': 'model/gltf-binary',
  '.mp4': 'video/mp4',
};

function readRunFile(name) {
  try {
    return fs.readFileSync(path.join(os.homedir(), '.copilot', 'run', name), 'utf8').split(/\r?\n/)[0].trim();
  } catch {
    return '';
  }
}

const realPort = readRunFile('ws.port');
const realToken = readRunFile('ws.token');

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__original-bootstrap.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
      `<!doctype html><meta charset="utf-8"><script>localStorage.setItem('copilot-onboarding', JSON.stringify({state:{hasCompletedOnboarding:true},version:2}));location.replace(${JSON.stringify(route + '?ws_port=' + proxyPort + '&ws_token=proxy')});</script>`,
    );
    return;
  }
  try {
    let p = decodeURIComponent(u.pathname);
    if (p === '/') p = '/index.html';
    let file = path.join(ASSET_ROOT, p);
    if (!fs.existsSync(file) && !path.extname(p)) file = path.join(ASSET_ROOT, 'index.html');
    const data = fs.readFileSync(file);
    res.writeHead(200, { 'Content-Type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});

if (realPort) {
  const wss = new WebSocketServer({ port: proxyPort, host: '127.0.0.1' });
  wss.on('connection', (client) => {
    const upstream = new WebSocket(`ws://127.0.0.1:${realPort}?token=${encodeURIComponent(realToken)}`, {
      headers: { Origin: 'http://tauri.localhost' },
    });
    const pending = [];
    upstream.on('open', () => {
      for (const m of pending) upstream.send(m.data, { binary: m.binary });
      pending.length = 0;
    });
    upstream.on('message', (data, isBinary) => {
      if (client.readyState === 1) client.send(data, { binary: isBinary });
    });
    upstream.on('error', () => {});
    upstream.on('close', () => {
      try {
        client.close();
      } catch {}
    });
    client.on('message', (data, isBinary) => {
      if (upstream.readyState === 1) upstream.send(data, { binary: isBinary });
      else if (upstream.readyState === 0) pending.push({ data, binary: isBinary });
    });
    client.on('close', () => {
      try {
        upstream.close();
      } catch {}
    });
  });
  console.log(`original bundle: http://127.0.0.1:${port}/__original-bootstrap.html (ws proxy ${proxyPort} -> real backend ${realPort})`);
} else {
  console.log(`original bundle: http://127.0.0.1:${port}/ (no live backend found at ~/.copilot/run/ws.port)`);
}

server.listen(port, '127.0.0.1');
