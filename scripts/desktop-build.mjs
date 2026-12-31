#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FRONTEND = path.join(ROOT, 'frontend');
const args = process.argv.slice(2);

const USAGE = `Usage: node scripts/desktop-build.mjs [options]

Builds the frontend for the Electron desktop shell (BUILD_TARGET=desktop,
Vite base './' by default) and verifies that the emitted dist/ can be loaded
from file:// or an app:// protocol root.

Options:
  --skip-build      Do not run vite build; only verify the existing dist.
  --if-stale        Only build when dist/index.html is missing or older than a
                    frontend/shared source file; otherwise verify the existing dist.
  --out <dir>       Write the build to <dir> instead of frontend/dist.
  --base <base>     Vite base for the desktop build: './' (default, file:// /
                    app://) or '/' (http static server with SPA fallback, e.g.
                    desktop/main.cjs serving dist on 127.0.0.1).
  --rewrite-css     Rewrite absolute url(/x) in dist CSS to relative ../x
                    (only when dist/x exists). Opt-in; does not touch sources.
  --strict          Exit 1 when absolute public asset references remain in CSS/JS.
  --help            Show this message.

Exit codes: 0 ok, 1 fatal path issue (or warnings under --strict), 2 usage error.`;

function fail(message) {
  console.error(`[desktop-build] ${message}`);
  process.exit(2);
}

if (args.includes('--help')) {
  console.log(USAGE);
  process.exit(0);
}

let skipBuild = false;
let ifStale = false;
let outDir = path.join(FRONTEND, 'dist');
let rewriteCss = false;
let strict = false;
let base = './';
for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--skip-build') skipBuild = true;
  else if (arg === '--if-stale') ifStale = true;
  else if (arg === '--rewrite-css') rewriteCss = true;
  else if (arg === '--strict') strict = true;
  else if (arg === '--out') {
    const value = args[i + 1];
    if (!value) fail('--out requires a directory');
    outDir = path.resolve(process.cwd(), value);
    i += 1;
  } else if (arg === '--base' || arg.startsWith('--base=')) {
    const value = arg === '--base' ? args[++i] : arg.slice('--base='.length);
    if (value !== './' && value !== '/') fail('--base must be "./" or "/"');
    base = value;
  } else fail(`unknown option: ${arg}`);
}

function runBuild() {
  const env = {
    ...process.env,
    BUILD_TARGET: 'desktop',
    ELECTRON: 'true',
    DESKTOP_OUT_DIR: outDir,
    DESKTOP_BASE: base,
  };
  console.log(`[desktop-build] building frontend for desktop -> ${path.relative(ROOT, outDir) || '.'}`);
  const result = spawnSync('npm run build -w frontend', {
    cwd: ROOT,
    env,
    stdio: 'inherit',
    shell: true,
  });
  if (result.status !== 0) {
    console.error(`[desktop-build] vite build failed with exit code ${result.status}`);
    process.exit(result.status ?? 1);
  }
}

const SOURCE_DIRS = [
  path.join(FRONTEND, 'src'),
  path.join(FRONTEND, 'public'),
  path.join(ROOT, 'shared', 'src'),
];
const SOURCE_FILES = [
  path.join(FRONTEND, 'index.html'),
  path.join(FRONTEND, 'vite.config.ts'),
  path.join(FRONTEND, 'package.json'),
  path.join(ROOT, 'shared', 'package.json'),
  path.join(ROOT, 'package.json'),
];

function newestSource() {
  let newest = { mtime: 0, file: null };
  const consider = (file) => {
    try {
      const mtime = fs.statSync(file).mtimeMs;
      if (mtime > newest.mtime) newest = { mtime, file };
    } catch {
      // Optional source entries may be absent.
    }
  };
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) consider(full);
    }
  };
  for (const dir of SOURCE_DIRS) walk(dir);
  for (const file of SOURCE_FILES) consider(file);
  return newest;
}

function distStaleReason() {
  const indexHtml = path.join(outDir, 'index.html');
  if (!fs.existsSync(indexHtml)) return `${rel(indexHtml)} is missing`;
  const newest = newestSource();
  if (newest.file && newest.mtime > fs.statSync(indexHtml).mtimeMs) {
    return `${rel(newest.file)} is newer than ${rel(indexHtml)}`;
  }
  return null;
}

if (!skipBuild && ifStale) {
  const reason = distStaleReason();
  if (reason) {
    console.log(`[desktop-build] rebuild needed: ${reason}`);
  } else {
    console.log(`[desktop-build] ${rel(path.join(outDir, 'index.html'))} is up to date; skipping build`);
    skipBuild = true;
  }
}

if (!skipBuild) runBuild();

if (!fs.existsSync(path.join(outDir, 'index.html'))) {
  console.error(`[desktop-build] dist/index.html not found under ${outDir}`);
  process.exit(1);
}

const errors = [];
const warnings = [];

function rel(file) {
  return path.relative(ROOT, file).replace(/\\/g, '/');
}

function walk(dir, filter, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, filter, found);
    else if (filter(full)) found.push(full);
  }
  return found;
}

// 1) index.html: no root-absolute src/href, every local reference resolves.
const indexHtml = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
const attrPattern = /\b(?:src|href)\s*=\s*"([^"]+)"/g;
let refCount = 0;
for (const match of indexHtml.matchAll(attrPattern)) {
  const value = match[1];
  if (/^(?:[a-z]+:|\/\/|#)/i.test(value)) continue;
  refCount += 1;
  if (value.startsWith('/')) {
    if (base !== '/') {
      errors.push(`index.html references root-absolute URL "${value}" (breaks file://)`);
      continue;
    }
    const absoluteTarget = path.join(outDir, value.split(/[?#]/)[0].replace(/^\//, ''));
    if (!fs.existsSync(absoluteTarget)) {
      errors.push(`index.html reference "${value}" does not exist in dist`);
    }
    continue;
  }
  const clean = value.split(/[?#]/)[0];
  if (!clean) continue;
  const target = path.resolve(outDir, clean);
  if (!fs.existsSync(target)) {
    errors.push(`index.html reference "${value}" does not exist in dist`);
  }
}
console.log(`[desktop-build] index.html: checked ${refCount} local reference(s)`);

// 2) CSS url(): root-absolute URLs are reported; --rewrite-css converts existing targets.
const cssFiles = walk(outDir, (file) => file.endsWith('.css'));
const PUBLIC_DIRS = 'app-icons|assets|canvas-icons|connector-icons|featured-assets|icons|images|mcp-icons|model-icons|universe-connectors';
const cssUrlPattern = /url\(\s*(['"]?)(\/[^'")\s]+)\1\s*\)/g;
let cssRefs = 0;
let cssRewritten = 0;
const missingPublic = new Set();
for (const file of cssFiles) {
  let source = fs.readFileSync(file, 'utf8');
  let changed = false;
  const before = source;
  const hits = [...source.matchAll(cssUrlPattern)];
  for (const match of hits) {
    const url = match[2];
    cssRefs += 1;
    const target = path.join(outDir, url.replace(/^\//, '').split(/[?#]/)[0]);
    if (!fs.existsSync(target)) {
      missingPublic.add(url);
      continue;
    }
    if (rewriteCss) {
      const relative = path.relative(path.dirname(file), target).replace(/\\/g, '/');
      source = source.replace(match[0], `url(${match[1]}${relative}${match[1]})`);
      cssRewritten += 1;
      changed = true;
    }
  }
  if (changed && before !== source) fs.writeFileSync(file, source);
}
console.log(`[desktop-build] css: ${cssFiles.length} file(s), ${cssRefs} root-absolute url() reference(s)`);
if (cssRefs > 0) {
  if (rewriteCss) {
    warnings.push(`rewrote ${cssRewritten} CSS url() reference(s) in dist to relative paths (${cssRefs - cssRewritten} could not be resolved)`);
  } else {
    warnings.push(`${cssRefs} CSS url() reference(s) start with "/" (e.g. fonts/icons); under file:// use --rewrite-css or serve dist via an app:// protocol`);
  }
}
for (const url of missingPublic) {
  warnings.push(`CSS references "${url}" but the file is not present in dist/public`);
}

// 3) JS runtime strings pointing at public assets by root-absolute path.
const jsFiles = walk(outDir, (file) => file.endsWith('.js'));
const runtimePattern = new RegExp(`["'\`]/(?:${PUBLIC_DIRS})/`, 'g');
let runtimeRefs = 0;
let runtimeFiles = 0;
for (const file of jsFiles) {
  const source = fs.readFileSync(file, 'utf8');
  const count = [...source.matchAll(runtimePattern)].length;
  if (count > 0) {
    runtimeRefs += count;
    runtimeFiles += 1;
  }
}
console.log(`[desktop-build] js: ${jsFiles.length} file(s), ${runtimeRefs} root-absolute public asset string(s) in ${runtimeFiles} file(s)`);
if (runtimeRefs > 0) {
  warnings.push(`runtime JS builds "/icons/..." style URLs; under file:// they resolve to the drive root. Use the Electron app:// protocol (FRONTEND_URL=app://...) or hydrate a base prefix in the shell`);
}

// 4) Public assets copied into dist root.
for (const dir of PUBLIC_DIRS.split('|')) {
  if (!fs.existsSync(path.join(outDir, dir))) {
    warnings.push(`public directory "${dir}" is absent from dist`);
  }
}

for (const line of warnings) console.warn(`[desktop-build] warn: ${line}`);
for (const line of errors) console.error(`[desktop-build] error: ${line}`);

if (errors.length > 0) {
  console.error(`[desktop-build] FAILED: ${errors.length} fatal issue(s)`);
  process.exit(1);
}
if (strict && warnings.length > 0) {
  console.error(`[desktop-build] FAILED (--strict): ${warnings.length} warning(s)`);
  process.exit(1);
}
console.log(`[desktop-build] OK: ${rel(outDir)} is ready for the desktop shell (${warnings.length} warning(s))`);
