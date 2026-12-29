#!/usr/bin/env node
// Minimal CDP driver (Node 24 global WebSocket) for interactive round-2 QA captures.
// Usage: node docs/qa/round2/capture-interactive.mjs <baseUrl> <outDir>
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const baseUrl = process.argv[2] || 'http://localhost:5173';
const outDir = path.resolve(process.argv[3] || path.join(import.meta.dirname));
const edgeCandidates = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
const edge = edgeCandidates.find((p) => fs.existsSync(p));
if (!edge) {
  console.error('No Edge executable found');
  process.exit(1);
}
const port = 9333;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-cdp-'));
const child = spawn(
  edge,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--window-size=1600,1000',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getTarget() {
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(200);
  }
  throw new Error('CDP target not available');
}

const wsUrl = await getTarget();
const socket = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve);
  socket.addEventListener('error', reject);
});
let seq = 0;
const pending = new Map();
const logs = [];
socket.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    logs.push(`exception: ${d.text} ${d.exception?.description ?? ''}`.trim());
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    logs.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
  }
});
function send(method, params = {}) {
  seq += 1;
  const id = seq;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve) => pending.set(id, resolve));
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.text);
  return res.result?.result?.value;
}
async function navigate(url, waitMs = 4000) {
  logs.length = 0;
  await send('Page.navigate', { url });
  await sleep(waitMs);
}
async function shot(name) {
  const res = await send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(outDir, name);
  fs.writeFileSync(file, Buffer.from(res.result.data, 'base64'));
  console.log(`shot ${name} ${fs.statSync(file).size} bytes`);
}
async function click(selector) {
  const ok = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
  if (!ok) console.log(`click failed: ${selector}`);
  await sleep(400);
}
async function clickByText(selector, text) {
  const ok = await evaluate(`(() => { const els = [...document.querySelectorAll(${JSON.stringify(selector)})]; const el = els.find((e) => (e.textContent || '').trim().includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`);
  if (!ok) console.log(`clickByText failed: ${selector} ${text}`);
  await sleep(500);
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });

await navigate(`${baseUrl}/new`, 5000);
await click('[data-testid="composer-model-button"]');
await shot('composer-model-menu.png');
console.log('model menu rect', await evaluate(`(() => { const m = document.querySelector('[role="menu"]'); if (!m) return null; const r = m.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; })()`));
console.log('logs', JSON.stringify(logs));

await navigate(`${baseUrl}/new`, 5000);
await click('button[aria-label^="Workspace:"]');
await shot('composer-workspace-menu.png');
console.log('workspace menu rect', await evaluate(`(() => { const m = document.querySelector('[role="menu"]'); if (!m) return null; const r = m.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; })()`));

await navigate(`${baseUrl}/new`, 5000);
await click('button[aria-label="Add context & more"]');
await shot('composer-add-menu.png');
await navigate(`${baseUrl}/new`, 5000);
await click('button[aria-label^="Mode:"]');
await shot('composer-mode-menu.png');

await navigate(`${baseUrl}/settings`, 5000);
console.log('general scroll', await evaluate(`(() => { const s = document.querySelector('[data-settings-scroll]'); if (!s) return null; s.scrollTop = s.scrollHeight; return { scrollHeight: s.scrollHeight, clientHeight: s.clientHeight, scrollTop: s.scrollTop }; })()`));
await sleep(300);
await shot('settings-general-scrolled.png');
await clickByText('button', 'Model providers');
await sleep(1500);
await shot('settings-model-providers.png');
console.log('active model control', await evaluate(`(() => { const el = document.querySelector('#active-model-select'); return el ? { tag: el.tagName, role: el.getAttribute('role') } : null; })()`));

await navigate(`${baseUrl}/onboarding`, 9000);
await shot('onboarding.png');

console.log('final logs', JSON.stringify(logs));
socket.close();
child.kill();
