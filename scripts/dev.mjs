#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const flags = new Set(process.argv.slice(2));
const runBackend = !flags.has('--frontend-only');
const runFrontend = !flags.has('--backend-only');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const targets = [];
if (runBackend) targets.push({ label: 'backend', script: 'dev:backend' });
if (runFrontend) targets.push({ label: 'frontend', script: 'dev:frontend' });

if (targets.length === 0) {
  console.error('[dev] no target selected');
  process.exit(1);
}

let shuttingDown = false;
const children = [];

function shutdown(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.exitCode === null) child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 300);
}

for (const { label, script } of targets) {
  const child = spawn(npmCommand, ['run', script], {
    cwd: root,
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  const prefix = `[${label}] `;
  const forward = (source, target) => {
    source.on('data', (chunk) => {
      for (const line of chunk.toString().split(/\r?\n/)) {
        if (line.trim()) target.write(`${prefix}${line}\n`);
      }
    });
  };
  forward(child.stdout, process.stdout);
  forward(child.stderr, process.stderr);
  child.on('exit', (code) => {
    if (shuttingDown) return;
    console.error(`${prefix}exited with code ${code}`);
    shutdown(code ?? 1);
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
