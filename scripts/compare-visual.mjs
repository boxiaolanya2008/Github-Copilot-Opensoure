#!/usr/bin/env node
// Compares the original extracted bundle against the rebuilt app for one route:
// screenshots both sides via scripts/screenshot.mjs, then reports PNG size/pixel diff and DOM text/class diff.
// Usage: node scripts/compare-visual.mjs [route=/] [--original-url=...] [--new-url=...] [--out=dir] [--wait=ms]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

export function pngDimensions(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 24) return null;
  if (buffer.subarray(0, 8).toString('latin1') !== '\x89PNG\r\n\x1a\n') return null;
  if (buffer.subarray(12, 16).toString('latin1') !== 'IHDR') return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePng(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 33) throw new Error('not a PNG buffer');
  if (buffer.subarray(0, 8).toString('latin1') !== '\x89PNG\r\n\x1a\n') throw new Error('bad PNG signature');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString('latin1');
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  if (bitDepth !== 8) throw new Error(`unsupported PNG bit depth ${bitDepth}`);
  if (interlace !== 0) throw new Error('interlaced PNG is not supported');
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error(`unsupported PNG color type ${colorType}`);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  if (raw.length < height * (stride + 1)) throw new Error('truncated PNG image data');
  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const value = raw[src + x];
      const left = x >= channels ? pixels[dst + x - channels] : 0;
      const up = y > 0 ? pixels[dst - stride + x] : 0;
      const upLeft = y > 0 && x >= channels ? pixels[dst - stride + x - channels] : 0;
      let out;
      if (filter === 0) out = value;
      else if (filter === 1) out = value + left;
      else if (filter === 2) out = value + up;
      else if (filter === 3) out = value + ((left + up) >> 1);
      else if (filter === 4) out = value + paeth(left, up, upLeft);
      else throw new Error(`unsupported PNG filter ${filter}`);
      pixels[dst + x] = out & 0xff;
    }
  }
  return { width, height, channels, pixels };
}

export function comparePixels(pngA, pngB) {
  const dimsA = pngDimensions(pngA);
  const dimsB = pngDimensions(pngB);
  if (!dimsA || !dimsB) return { sameDimensions: false, dimensionsA: dimsA, dimensionsB: dimsB, error: 'could not read PNG dimensions' };
  if (dimsA.width !== dimsB.width || dimsA.height !== dimsB.height) {
    return { sameDimensions: false, dimensionsA: dimsA, dimensionsB: dimsB };
  }
  const a = decodePng(pngA);
  const b = decodePng(pngB);
  if (a.channels !== b.channels) {
    return { sameDimensions: true, dimensionsA: dimsA, dimensionsB: dimsB, error: `channel mismatch ${a.channels} vs ${b.channels}` };
  }
  const totalPixels = a.width * a.height;
  let differentPixels = 0;
  let channelDeltaSum = 0;
  for (let i = 0; i < totalPixels; i += 1) {
    const base = i * a.channels;
    let pixelDelta = 0;
    for (let c = 0; c < a.channels; c += 1) {
      const delta = Math.abs(a.pixels[base + c] - b.pixels[base + c]);
      pixelDelta += delta;
      channelDeltaSum += delta;
    }
    if (pixelDelta > 0) differentPixels += 1;
  }
  const totalChannels = totalPixels * a.channels;
  return {
    sameDimensions: true,
    dimensionsA: dimsA,
    dimensionsB: dimsB,
    totalPixels,
    differentPixels,
    diffRatio: totalPixels ? differentPixels / totalPixels : 0,
    meanAbsDiff: totalChannels ? channelDeltaSum / totalChannels / 255 : 0,
  };
}

const SCRIPT_STYLE_COMMENT = /<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi;

function tokenizeText(html) {
  const stripped = String(html).replace(SCRIPT_STYLE_COMMENT, ' ');
  const withoutTags = stripped.replace(/<[^>]+>/g, ' ');
  const decoded = withoutTags
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
  return decoded.split(/\s+/).map((t) => t.trim()).filter((t) => t.length > 0);
}

function extractClasses(html) {
  const counts = new Map();
  const re = /\bclass\s*=\s*"([^"]*)"/g;
  const source = String(html).replace(SCRIPT_STYLE_COMMENT, ' ');
  let m;
  while ((m = re.exec(source))) {
    for (const cls of m[1].split(/\s+/)) {
      if (cls) counts.set(cls, (counts.get(cls) || 0) + 1);
    }
  }
  return counts;
}

function setSimilarity(setA, setB) {
  const union = new Set([...setA, ...setB]);
  if (union.size === 0) return 1;
  let shared = 0;
  for (const item of setA) if (setB.has(item)) shared += 1;
  return shared / union.size;
}

function entriesOf(collection) {
  return collection instanceof Map ? [...collection.entries()] : [...collection].map((key) => [key, 1]);
}

function diffCounts(original, rebuilt) {
  const missing = [];
  const extra = [];
  for (const [key, count] of entriesOf(original)) if (!rebuilt.has(key)) missing.push({ key, count });
  for (const [key, count] of entriesOf(rebuilt)) if (!original.has(key)) extra.push({ key, count });
  missing.sort((a, b) => b.count - a.count);
  extra.sort((a, b) => b.count - a.count);
  return { missing, extra };
}

export function compareDom(originalHtml, rebuiltHtml) {
  const originalText = tokenizeText(originalHtml);
  const rebuiltText = tokenizeText(rebuiltHtml);
  const originalTextSet = new Set(originalText);
  const rebuiltTextSet = new Set(rebuiltText);
  const originalClasses = extractClasses(originalHtml);
  const rebuiltClasses = extractClasses(rebuiltHtml);
  const textDiff = diffCounts(originalTextSet, rebuiltTextSet);
  const classDiff = diffCounts(originalClasses, rebuiltClasses);
  return {
    originalTextLength: originalText.length,
    rebuiltTextLength: rebuiltText.length,
    textSimilarity: setSimilarity(originalTextSet, rebuiltTextSet),
    missingText: textDiff.missing.slice(0, 40),
    extraText: textDiff.extra.slice(0, 40),
    originalClassCount: new Set(originalClasses.keys()).size,
    rebuiltClassCount: new Set(rebuiltClasses.keys()).size,
    classSimilarity: setSimilarity(new Set(originalClasses.keys()), new Set(rebuiltClasses.keys())),
    missingClasses: classDiff.missing.slice(0, 40),
    extraClasses: classDiff.extra.slice(0, 40),
  };
}

// Git Bash on Windows rewrites a bare "/" argument into "<msysRoot>/"; recover the app route from it.
function normalizeRoute(raw) {
  let route = raw.trim();
  const msysMatch = route.match(/^[A-Za-z]:[\\/][^\\/]+[\\/](.*)$/);
  if (msysMatch) route = `/${msysMatch[1]}`;
  if (!route.startsWith('/')) route = `/${route}`;
  return route.replace(/\\/g, '/');
}

export function parseArgs(argv) {
  const options = {
    route: '/',
    originalUrl: 'http://127.0.0.1:8766/__original-bootstrap.html',
    newUrl: '',
    outDir: path.join(root, 'artifacts', 'visual'),
    waitMs: 8000,
  };
  for (const arg of argv) {
    if (arg.startsWith('--original-url=')) options.originalUrl = arg.slice('--original-url='.length);
    else if (arg.startsWith('--new-url=')) options.newUrl = arg.slice('--new-url='.length);
    else if (arg.startsWith('--out=')) options.outDir = path.resolve(arg.slice('--out='.length));
    else if (arg.startsWith('--wait=')) options.waitMs = Number(arg.slice('--wait='.length)) || options.waitMs;
    else if (arg.startsWith('--route=')) options.route = normalizeRoute(arg.slice('--route='.length));
    else if (!arg.startsWith('--')) options.route = normalizeRoute(arg);
  }
  if (!options.newUrl) options.newUrl = `http://127.0.0.1:5173${options.route}`;
  return options;
}

function routeSlug(route) {
  const cleaned = route.replace(/^\/+|\/+$/g, '');
  return cleaned ? cleaned.replace(/[^a-zA-Z0-9]+/g, '-') : 'root';
}

function takeScreenshot(url, outPng, outHtml, waitMs) {
  const script = path.join(here, 'screenshot.mjs');
  const result = spawnSync(process.execPath, [script, url, outPng, outHtml, String(waitMs)], {
    cwd: root,
    encoding: 'utf8',
    timeout: waitMs + 60000,
  });
  return { ok: result.status === 0 && fs.existsSync(outPng), stdout: result.stdout || '', stderr: result.stderr || '' };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const slug = routeSlug(options.route);
  fs.mkdirSync(options.outDir, { recursive: true });
  const originalPng = path.join(options.outDir, `${slug}-original.png`);
  const originalHtml = path.join(options.outDir, `${slug}-original.html`);
  const rebuiltPng = path.join(options.outDir, `${slug}-rebuilt.png`);
  const rebuiltHtml = path.join(options.outDir, `${slug}-rebuilt.html`);

  const originalShot = takeScreenshot(options.originalUrl, originalPng, originalHtml, options.waitMs);
  const rebuiltShot = takeScreenshot(options.newUrl, rebuiltPng, rebuiltHtml, options.waitMs);

  const report = {
    route: options.route,
    originalUrl: options.originalUrl,
    newUrl: options.newUrl,
    screenshots: { original: originalPng, rebuilt: rebuiltPng },
    domDumps: { original: originalHtml, rebuilt: rebuiltHtml },
    originalCaptured: originalShot.ok,
    rebuiltCaptured: rebuiltShot.ok,
    pixel: null,
    dom: null,
    errors: [],
  };
  if (!originalShot.ok) report.errors.push(`original screenshot failed: ${originalShot.stderr.trim() || 'no output'}`);
  if (!rebuiltShot.ok) report.errors.push(`rebuilt screenshot failed: ${rebuiltShot.stderr.trim() || 'no output'}`);

  if (originalShot.ok && rebuiltShot.ok) {
    try {
      report.pixel = comparePixels(fs.readFileSync(originalPng), fs.readFileSync(rebuiltPng));
    } catch (err) {
      report.errors.push(`pixel compare failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (fs.existsSync(originalHtml) && fs.existsSync(rebuiltHtml) && fs.statSync(originalHtml).size > 0 && fs.statSync(rebuiltHtml).size > 0) {
    report.dom = compareDom(fs.readFileSync(originalHtml, 'utf8'), fs.readFileSync(rebuiltHtml, 'utf8'));
  }

  const reportPath = path.join(options.outDir, `${slug}-report.json`);
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  console.log(`route: ${options.route}`);
  console.log(`original: ${options.originalUrl} -> ${originalPng} (${originalShot.ok ? 'ok' : 'FAILED'})`);
  console.log(`rebuilt:  ${options.newUrl} -> ${rebuiltPng} (${rebuiltShot.ok ? 'ok' : 'FAILED'})`);
  if (report.pixel) {
    const px = report.pixel;
    if (px.sameDimensions) {
      console.log(
        `pixels: ${px.dimensionsA.width}x${px.dimensionsA.height} diffRatio=${(px.diffRatio * 100).toFixed(2)}% meanAbsDiff=${px.meanAbsDiff.toFixed(4)}`,
      );
    } else {
      console.log(
        `pixels: size mismatch original=${px.dimensionsA?.width}x${px.dimensionsA?.height} rebuilt=${px.dimensionsB?.width}x${px.dimensionsB?.height}`,
      );
    }
  }
  if (report.dom) {
    const dom = report.dom;
    console.log(`dom text: similarity=${(dom.textSimilarity * 100).toFixed(1)}% missing=${dom.missingText.length} extra=${dom.extraText.length}`);
    console.log(`dom class: similarity=${(dom.classSimilarity * 100).toFixed(1)}% missing=${dom.missingClasses.length} extra=${dom.extraClasses.length}`);
    if (dom.missingText.length) console.log(`missing text sample: ${dom.missingText.slice(0, 12).map((t) => JSON.stringify(t.key)).join(', ')}`);
    if (dom.missingClasses.length) console.log(`missing class sample: ${dom.missingClasses.slice(0, 12).map((c) => c.key).join(', ')}`);
  }
  for (const error of report.errors) console.log(`error: ${error}`);
  console.log(`report: ${reportPath}`);
  process.exit(originalShot.ok && rebuiltShot.ok ? 0 : 1);
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
