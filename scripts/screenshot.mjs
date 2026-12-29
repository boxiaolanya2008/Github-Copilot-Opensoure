#!/usr/bin/env node
// Headless Edge screenshot + DOM dump for visual verification.
// Usage: node scripts/screenshot.mjs <url> <out.png> [out.html] [waitMs=6000]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [url, outPng, outHtml, waitArg] = process.argv.slice(2);
if (!url || !outPng) {
  console.error('usage: node scripts/screenshot.mjs <url> <out.png> [out.html] [waitMs]');
  process.exit(1);
}
const waitMs = Number(waitArg || 6000);
const edgeCandidates = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/microsoft-edge',
  '/usr/bin/google-chrome',
];
const edge = edgeCandidates.find((p) => fs.existsSync(p));
if (!edge) {
  console.error('No Edge/Chrome executable found');
  process.exit(1);
}
const profile = path.join(os.tmpdir(), `copilot-shot-${Date.now()}`);
fs.mkdirSync(path.dirname(path.resolve(outPng)), { recursive: true });

function run(args, captureStdout) {
  return new Promise((resolve) => {
    const child = spawn(edge, args, { stdio: ['ignore', captureStdout ? 'pipe' : 'ignore', 'ignore'] });
    let out = '';
    if (captureStdout) child.stdout.on('data', (d) => (out += d.toString()));
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      resolve(out);
    }, waitMs + 30000);
    child.on('exit', () => {
      clearTimeout(timer);
      resolve(out);
    });
  });
}

await run([
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--window-size=1600,1000',
  `--virtual-time-budget=${waitMs}`,
  `--user-data-dir=${profile}`,
  `--screenshot=${path.resolve(outPng)}`,
  url,
]);

if (outHtml) {
  const html = await run(['--headless=new', '--disable-gpu', `--virtual-time-budget=${waitMs}`, `--user-data-dir=${profile}`, '--dump-dom', url], true);
  fs.writeFileSync(outHtml, html);
  console.log(`dom ${outHtml} ${html.length} bytes`);
}
console.log(`shot ${outPng} ${fs.existsSync(outPng) ? fs.statSync(outPng).size + ' bytes' : 'MISSING'}`);
