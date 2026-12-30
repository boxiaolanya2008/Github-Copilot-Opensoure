import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { spawn, spawnSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_CACHE_DIR = path.join(__dirname, '.cache');
const ASSETS_DIR = path.join(__dirname, 'assets');

const FFMPEG_STATIC_BASE = 'https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0';

const CJK_RE = /[\u3400-\u9fff]/;

function readJsonAsset(name) {
  try {
    return JSON.parse(fs.readFileSync(path.join(ASSETS_DIR, name), 'utf8'));
  } catch {
    return null;
  }
}

export function toPosix(p) {
  return String(p).replace(/\\/g, '/');
}

export function escapeFilterPath(p) {
  return toPosix(p).replace(/:/g, '\\:').replace(/'/g, "\\'");
}

export function escapeDrawtext(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]');
}

function verifyFfmpeg(bin) {
  try {
    const res = spawnSync(bin, ['-version'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
    if (res.error || res.status !== 0) return null;
    const out = `${res.stdout || ''}\n${res.stderr || ''}`;
    if (!out.includes('ffmpeg version')) return null;
    return out.split(/\r?\n/)[0].trim();
  } catch {
    return null;
  }
}

export async function findFfmpeg({ noDownload = false, cacheDir = DEFAULT_CACHE_DIR, log = () => {} } = {}) {
  if (process.env.FFMPEG_PATH) {
    const v = verifyFfmpeg(process.env.FFMPEG_PATH);
    if (v) return process.env.FFMPEG_PATH;
    throw new Error(`FFMPEG_PATH is set to "${process.env.FFMPEG_PATH}" but running it with -version failed`);
  }

  for (const name of process.platform === 'win32' ? ['ffmpeg.exe', 'ffmpeg'] : ['ffmpeg']) {
    const v = verifyFfmpeg(name);
    if (v) return name;
  }

  const cached = path.join(cacheDir, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  if (fs.existsSync(cached)) {
    const v = verifyFfmpeg(cached);
    if (v) return cached;
    log(`cached ffmpeg at ${cached} is unusable, will re-download`);
  }

  if (noDownload) {
    throw new Error(
      'ffmpeg not found. Set FFMPEG_PATH to an existing ffmpeg binary, put ffmpeg on PATH, ' +
        `or drop ${cached} in place (remove --no-download to allow automatic download).`,
    );
  }

  const platform = process.platform === 'win32' ? 'win32' : process.platform;
  const arch = process.arch;
  const url = `${FFMPEG_STATIC_BASE}/ffmpeg-${platform}-${arch}.gz`;
  const gzPath = `${cached}.gz`;
  const tmpGz = `${gzPath}.part`;
  fs.mkdirSync(cacheDir, { recursive: true });
  log(`downloading ffmpeg from ${url}`);

  try {
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmpGz));
    fs.renameSync(tmpGz, gzPath);
  } catch (err) {
    try {
      fs.rmSync(tmpGz, { force: true });
    } catch {}
    throw new Error(
      `Failed to download ffmpeg from ${url}: ${err.message}. ` +
        'Set FFMPEG_PATH to a local ffmpeg binary or run with --no-download once one is installed.',
    );
  }

  try {
    await pipeline(fs.createReadStream(gzPath), zlib.createGunzip(), fs.createWriteStream(cached));
    fs.chmodSync(cached, 0o755);
  } catch (err) {
    try {
      fs.rmSync(cached, { force: true });
    } catch {}
    throw new Error(
      `Failed to gunzip ffmpeg to ${cached}: ${err.message}. ` +
        'Set FFMPEG_PATH to a local ffmpeg binary.',
    );
  }

  const v = verifyFfmpeg(cached);
  if (!v) {
    throw new Error(
      `Downloaded ffmpeg at ${cached} failed verification (-version). ` +
        'Set FFMPEG_PATH to a working ffmpeg binary.',
    );
  }
  fs.rmSync(gzPath, { force: true });
  log(`ffmpeg ready: ${cached} (${v})`);
  return cached;
}

export function parseJpegSize(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error('not a JPEG (missing SOI marker)');
  }
  let off = 2;
  while (off + 3 < buf.length) {
    if (buf[off] !== 0xff) {
      off += 1;
      continue;
    }
    let marker = buf[off + 1];
    while (marker === 0xff && off + 2 < buf.length) {
      off += 1;
      marker = buf[off + 1];
    }
    off += 2;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd9 || marker === 0xda) break;
    if (off + 2 > buf.length) break;
    const segLen = buf.readUInt16BE(off);
    if (segLen < 2) break;
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      if (off + 7 > buf.length) break;
      const height = buf.readUInt16BE(off + 3);
      const width = buf.readUInt16BE(off + 5);
      return { width, height };
    }
    off += segLen;
  }
  throw new Error('JPEG SOF marker not found');
}

function dtPathOption(p) {
  return escapeFilterPath(p);
}

function buildFilter({ width, height, fontFile, captions, intro, outro, durationSec }) {
  const filters = [];
  const evenW = width - (width % 2);
  const evenH = height - (height % 2);
  if (evenW !== width || evenH !== height) {
    filters.push(`scale=${evenW}:${evenH}`);
  }
  const font = fontFile ? `fontfile='${dtPathOption(fontFile)}'` : '';
  const fontOpt = font ? `${font}:` : '';

  if (intro && Number(intro.durationSec) > 0) {
    const d = Number(intro.durationSec);
    const fadeIn = Math.min(0.5, d / 4);
    const fadeOut = 0.5;
    const alphaExpr =
      `if(lt(t,${fadeIn}),t/${fadeIn},if(lt(t,${d - fadeOut}),1,max(0,(${d}-t)/${fadeOut})))`;
    filters.push(`drawbox=x=0:y=0:w=iw:h=ih:color=0x0d1117:t=fill:enable='between(t,0,${d})'`);
    const title = intro.title || '';
    const subtitle = intro.subtitle || '';
    if (title) {
      const src = intro.titleFile
        ? `textfile='${dtPathOption(intro.titleFile)}'`
        : `text='${escapeDrawtext(title)}'`;
      filters.push(
        `drawtext=${fontOpt}${src}:expansion=none:fontsize=44:fontcolor=white:` +
          `x=(w-text_w)/2:y=(h/2)-70:alpha='${alphaExpr}':enable='between(t,0,${d})'`,
      );
    }
    if (subtitle) {
      const src = intro.subtitleFile
        ? `textfile='${dtPathOption(intro.subtitleFile)}'`
        : `text='${escapeDrawtext(subtitle)}'`;
      filters.push(
        `drawtext=${fontOpt}${src}:expansion=none:fontsize=26:fontcolor=0xc9d1d9:` +
          `x=(w-text_w)/2:y=(h/2)+10:alpha='${alphaExpr}':enable='between(t,0,${d})'`,
      );
    }
  }

  for (const cap of captions || []) {
    const start = Number(cap.start);
    const end = Number(cap.end);
    if (!(end > start)) continue;
    const hasText = Boolean(cap.file || cap.text);
    if (!hasText) continue;
    const src = cap.file
      ? `textfile='${dtPathOption(cap.file)}'`
      : `text='${escapeDrawtext(cap.text)}'`;
    const win = `between(t,${start},${end})`;
    filters.push(
      `drawbox=x=0:y=h-112:w=iw:h=64:color=black@0.62:t=fill:enable='${win}'`,
    );
    filters.push(
      `drawtext=${fontOpt}${src}:expansion=none:fontsize=30:fontcolor=white:` +
        `x=(w-text_w)/2:y=h-90:enable='${win}'`,
    );
  }

  if (outro && Number(outro.durationSec) > 0) {
    const d = Number(outro.durationSec);
    const start = Math.max(0, Number(durationSec) - d);
    const win = `between(t,${start},${Number(durationSec)})`;
    const fadeIn = Math.min(0.4, d / 4);
    const alphaExpr = `if(lt(t,${start + fadeIn}),(t-${start})/${fadeIn},1)`;
    filters.push(
      `drawbox=x=0:y=0:w=iw:h=ih:color=0x0d1117:t=fill:enable='${win}'`,
    );
    if (outro.headline) {
      const src = outro.headlineFile
        ? `textfile='${dtPathOption(outro.headlineFile)}'`
        : `text='${escapeDrawtext(outro.headline)}'`;
      filters.push(
        `drawtext=${fontOpt}${src}:expansion=none:fontsize=48:fontcolor=white:` +
          `x=(w-text_w)/2:y=(h/2)-90:alpha='${alphaExpr}':enable='${win}'`,
      );
    }
    if (outro.repo) {
      const src = outro.repoFile
        ? `textfile='${dtPathOption(outro.repoFile)}'`
        : `text='${escapeDrawtext(outro.repo)}'`;
      filters.push(
        `drawtext=${fontOpt}${src}:expansion=none:fontsize=26:fontcolor=0x58a6ff:` +
          `x=(w-text_w)/2:y=(h/2)+10:alpha='${alphaExpr}':enable='${win}'`,
      );
    }
    if (outro.license) {
      const src = outro.licenseFile
        ? `textfile='${dtPathOption(outro.licenseFile)}'`
        : `text='${escapeDrawtext(outro.license)}'`;
      filters.push(
        `drawtext=${fontOpt}${src}:expansion=none:fontsize=20:fontcolor=0x8b949e:` +
          `x=(w-text_w)/2:y=(h/2)+70:alpha='${alphaExpr}':enable='${win}'`,
      );
    }
  }

  return filters.join(',');
}

export function buildFfmpegArgs({
  framesPattern,
  fps = 15,
  durationSec,
  width = 1280,
  height = 800,
  fontFile = '',
  captions = [],
  intro = null,
  outro = null,
  audioArgs = [],
  outPath = 'promo.mp4',
  startNumber = 1,
}) {
  const hasAudio = Array.isArray(audioArgs) && audioArgs.length > 0;
  const vf = buildFilter({ width, height, fontFile, captions, intro, outro, durationSec });
  const args = [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-framerate', String(fps),
    '-start_number', String(startNumber),
    '-i', framesPattern,
  ];
  if (hasAudio) args.push(...audioArgs);
  if (vf) args.push('-vf', vf);
  args.push('-t', String(durationSec));
  if (hasAudio) args.push('-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '128k', '-shortest');
  else args.push('-an');
  args.push(
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-crf', '18',
    '-preset', 'medium',
    '-movflags', '+faststart',
    outPath,
  );
  return args;
}

function runCapture(cmd, args, { log = () => {}, cwd, timeoutMs = 0, env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, env, windowsHide: true });
    let stderrTail = [];
    let stdout = '';
    let stderr = '';
    let timer = null;
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {}
      }, timeoutMs);
    }
    child.stdout?.on('data', (d) => {
      const s = d.toString();
      stdout += s;
    });
    child.stderr?.on('data', (d) => {
      const s = d.toString();
      stderr += s;
      for (const line of s.split(/\r?\n/)) {
        if (line.trim()) {
          stderrTail.push(line.trim());
          if (stderrTail.length > 40) stderrTail.shift();
          log(line.trim());
        }
      }
    });
    child.on('error', (err) => {
      if (timer) clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else {
        const err = new Error(
          `${path.basename(cmd)} exited with code ${code}: ${stderrTail.slice(-12).join('\n')}`,
        );
        err.stderr = stderr;
        err.code = code;
        reject(err);
      }
    });
  });
}

function resolveFont(captions, intro, outro, fontFileOverride) {
  const allText = [
    ...captions.map((c) => c.text || ''),
    intro?.title || '',
    intro?.subtitle || '',
    outro?.headline || '',
    outro?.repo || '',
    outro?.license || '',
  ].join('\n');
  const hasCjk = CJK_RE.test(allText);
  const msyh = 'C:/Windows/Fonts/msyh.ttc';
  const segoe = 'C:/Windows/Fonts/segoeui.ttf';
  if (fontFileOverride && fs.existsSync(fontFileOverride)) {
    return { fontFile: toPosix(fontFileOverride), useEnglish: false, hasCjk };
  }
  if (fs.existsSync(msyh)) {
    return { fontFile: msyh, useEnglish: false, hasCjk };
  }
  if (fs.existsSync(segoe)) {
    return { fontFile: segoe, useEnglish: true, hasCjk };
  }
  return { fontFile: '', useEnglish: true, hasCjk };
}

function translateCaption(text, map) {
  if (!text) return text;
  if (map && map[text]) return map[text];
  if (!CJK_RE.test(text)) return text;
  return text.replace(/[\u3400-\u9fff]+/g, '').replace(/\s+/g, ' ').trim() || text;
}

function quotePs(s) {
  return `'${String(s).replace(/'/g, "''")}'`;
}

function generateTts({ ffmpeg, steps, tmpDir, durationSec, log, warnings }) {
  if (process.platform !== 'win32') {
    warnings.push('TTS skipped: System.Speech is only available on Windows');
    return null;
  }
  const ttsDir = path.join(tmpDir, 'tts');
  fs.mkdirSync(ttsDir, { recursive: true });
  const items = [];
  for (const step of steps || []) {
    const text = String(step.voice || step.caption || '').trim();
    if (!text) continue;
    const at = Number(step.at) || 0;
    if (at >= durationSec) continue;
    const id = String(step.id || `step${items.length}`).replace(/[^\w.-]/g, '_');
    const txtPath = path.join(ttsDir, `seg-${id}.txt`);
    const wavPath = path.join(ttsDir, `seg-${id}.wav`);
    fs.writeFileSync(txtPath, text, 'utf8');
    items.push({ id, at, txtPath, wavPath });
  }
  if (items.length === 0) return null;

  const psLines = [
    "Add-Type -AssemblyName System.Speech",
    "$ErrorActionPreference = 'Stop'",
    '$voice = $null',
    'try {',
    "  $probe = New-Object System.Speech.Synthesis.SpeechSynthesizer",
    "  $v = $probe.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -eq 'zh-CN' } | Select-Object -First 1",
    '  if ($v) { $voice = $v.VoiceInfo.Name }',
    '  $probe.Dispose()',
    '} catch {}',
    'if (-not $voice) {',
    "  Write-Error 'no zh-CN voice installed'",
    '  exit 3',
    '}',
    '$items = @(',
    ...items.map(
      (it) =>
        `  @{ t = ${quotePs(it.txtPath)}; o = ${quotePs(it.wavPath)} }`,
    ),
    ')',
    'foreach ($it in $items) {',
    '  try {',
    '    $s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
    '    $s.SelectVoice($voice)',
    "    $txt = Get-Content -LiteralPath $it.t -Raw -Encoding UTF8",
    '    $s.SetOutputToWaveFile($it.o)',
    '    $s.Speak($txt)',
    '    $s.Dispose()',
    '  } catch {',
    '    Write-Output ("TTS_FAIL " + $_.Exception.Message)',
    '  }',
    '}',
  ];
  const ps1Path = path.join(ttsDir, 'tts.ps1');
  fs.writeFileSync(ps1Path, '\uFEFF' + psLines.join('\r\n') + '\r\n', 'utf8');

  return new Promise((resolve) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1Path],
      { windowsHide: true },
    );
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
    }, 180000);
    child.stdout.on('data', (d) => (out += d.toString()));
    child.stderr.on('data', (d) => (err += d.toString()));
    child.on('error', (e) => {
      clearTimeout(timer);
      warnings.push(`TTS failed to start PowerShell: ${e.message}`);
      resolve(null);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        warnings.push(
          `TTS PowerShell exited with code ${code}: ${(err || out).trim().split(/\r?\n/).slice(-3).join(' | ')}`,
        );
      }
      for (const m of out.split(/\r?\n/)) {
        if (m.startsWith('TTS_FAIL')) warnings.push(`TTS step failed: ${m.slice(9).trim()}`);
      }
      const segs = [];
      for (const it of items) {
        if (fs.existsSync(it.wavPath) && fs.statSync(it.wavPath).size > 44) {
          segs.push({ file: it.wavPath, delayMs: Math.max(0, Math.round(it.at * 1000)), id: it.id });
        } else {
          warnings.push(`TTS missing audio for step "${it.id}"`);
        }
      }
      if (segs.length === 0) {
        warnings.push('TTS produced no audio; continuing without voice track');
        resolve(null);
        return;
      }
      const voicePath = path.join(ttsDir, 'voice.wav');
      const inputs = [];
      const chains = [];
      const labels = [];
      segs.forEach((seg, i) => {
        inputs.push('-i', seg.file);
        chains.push(
          `[${i}:a]aresample=44100,adelay=${seg.delayMs}:all=1[a${i}]`,
        );
        labels.push(`[a${i}]`);
      });
      const mix =
        segs.length === 1
          ? `${labels[0]}apad[aout]`
          : `${labels.join('')}amix=inputs=${segs.length}:normalize=0:duration=longest,apad[aout]`;
      const mixArgs = [
        '-y',
        '-hide_banner',
        '-loglevel', 'error',
        ...inputs,
        '-filter_complex',
        `${chains.join(';')};${mix}`,
        '-map', '[aout]',
        '-t', String(durationSec),
        '-c:a', 'pcm_s16le',
        voicePath,
      ];
      log(`mixing ${segs.length} TTS segments into voice.wav`);
      runCapture(ffmpeg, mixArgs, { log })
        .then(() => {
          if (fs.existsSync(voicePath) && fs.statSync(voicePath).size > 44) resolve(voicePath);
          else {
            warnings.push('TTS mix produced empty voice.wav');
            resolve(null);
          }
        })
        .catch((e) => {
          warnings.push(`TTS mix failed: ${e.message}`);
          resolve(null);
        });
    });
  });
}

function findFirstFrame(framesDir) {
  const candidates = ['frame-00001.jpg', 'frame-00000.jpg'];
  for (const name of candidates) {
    const p = path.join(framesDir, name);
    if (fs.existsSync(p)) return { file: p, startNumber: name.includes('00001') ? 1 : 0 };
  }
  let entries = [];
  try {
    entries = fs.readdirSync(framesDir).filter((f) => /^frame-\d+\.jpe?g$/i.test(f)).sort();
  } catch {}
  if (entries.length === 0) throw new Error(`no frames found in ${framesDir}`);
  const first = entries[0];
  const m = first.match(/(\d+)\.jpe?g$/i);
  return { file: path.join(framesDir, first), startNumber: m ? parseInt(m[1], 10) : 1 };
}

function gitCommit() {
  try {
    return execSync('git rev-parse HEAD', { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

export async function composeVideo({
  framesDir,
  fps = 15,
  durationSec,
  steps = [],
  outDir,
  noAudio = false,
  noDownload = false,
  log = () => {},
  fontFile: fontOverride,
}) {
  if (!framesDir) throw new Error('composeVideo: framesDir required');
  if (!outDir) throw new Error('composeVideo: outDir required');
  fs.mkdirSync(outDir, { recursive: true });
  const warnings = [];
  const ffmpeg = await findFfmpeg({ noDownload, log });

  const { file: firstFrame, startNumber } = findFirstFrame(framesDir);
  let width = 1280;
  let height = 800;
  try {
    const size = parseJpegSize(fs.readFileSync(firstFrame));
    width = size.width;
    height = size.height;
  } catch (e) {
    warnings.push(`could not parse first frame size (${e.message}); assuming 1280x800`);
  }

  if (!Number.isFinite(Number(durationSec)) || Number(durationSec) <= 0) {
    const frames = fs.readdirSync(framesDir).filter((f) => /^frame-\d+\.jpe?g$/i.test(f));
    durationSec = frames.length / fps;
  }
  durationSec = Number(durationSec);

  const introOutro = readJsonAsset('intro-outro.json') || { zh: {}, en: {} };
  const captionsEn = readJsonAsset('captions-en.json') || {};

  let rawSteps = (steps || []).map((s) => ({
    id: s.id,
    at: Number(s.at) || 0,
    duration: Number(s.duration) || 0,
    caption: s.caption || '',
    voice: s.voice || '',
    ok: s.ok !== undefined ? s.ok : true,
    warnings: s.warnings || [],
  }));

  const baseCaptions = rawSteps
    .filter((s) => s.caption && !(s.id === 'intro' || s.id === 'outro'))
    .map((s) => ({ start: s.at, end: s.at + (s.duration || 2), text: s.caption }));

  const fontInfo = resolveFont(
    baseCaptions,
    introOutro.zh?.intro,
    introOutro.zh?.outro,
    fontOverride,
  );
  const langKey = fontInfo.useEnglish ? 'en' : 'zh';
  if (fontInfo.useEnglish && fontInfo.hasCjk) {
    warnings.push(
      'Chinese font (C:/Windows/Fonts/msyh.ttc) unavailable; captions/intro/outro switched to English',
    );
  }
  const texts = introOutro[langKey] || introOutro.zh || {};

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-promo-compose-'));
  const captionsDir = path.join(tmpDir, 'captions');
  fs.mkdirSync(captionsDir, { recursive: true });

  try {
    const captionFiles = [];
    const captionsOut = [];
    baseCaptions.forEach((cap, idx) => {
      const displayText = fontInfo.useEnglish ? translateCaption(cap.text, captionsEn) : cap.text;
      const file = path.join(captionsDir, `cap-${String(idx + 1).padStart(2, '0')}.txt`);
      fs.writeFileSync(file, displayText, 'utf8');
      captionFiles.push({ start: cap.start, end: cap.end, file, text: displayText });
      captionsOut.push({ start: cap.start, end: cap.end, text: displayText });
    });

    const writeTextFile = (name, text) => {
      if (!text) return null;
      const file = path.join(tmpDir, `${name}.txt`);
      fs.writeFileSync(file, text, 'utf8');
      return file;
    };

    const introCfg = texts.intro || {};
    const intro = introCfg.durationSec
      ? {
          title: introCfg.title,
          subtitle: introCfg.subtitle,
          titleFile: writeTextFile('intro-title', introCfg.title),
          subtitleFile: writeTextFile('intro-subtitle', introCfg.subtitle),
          durationSec: Number(introCfg.durationSec),
        }
      : null;
    const outroCfg = texts.outro || {};
    const outro = outroCfg.durationSec
      ? {
          headline: outroCfg.headline,
          repo: outroCfg.repo,
          license: outroCfg.license,
          headlineFile: writeTextFile('outro-headline', outroCfg.headline),
          repoFile: writeTextFile('outro-repo', outroCfg.repo),
          licenseFile: writeTextFile('outro-license', outroCfg.license),
          durationSec: Math.min(Number(outroCfg.durationSec), durationSec),
        }
      : null;

    let voicePath = null;
    if (!noAudio) {
      try {
        voicePath = await generateTts({
          ffmpeg,
          steps: rawSteps,
          tmpDir,
          durationSec,
          log,
          warnings,
        });
      } catch (e) {
        warnings.push(`TTS generation crashed: ${e.message}`);
        voicePath = null;
      }
    }

    const mp4Path = path.join(outDir, 'promo.mp4');
    const jsonPath = path.join(outDir, 'promo.json');
    const framesPattern = path.join(framesDir, 'frame-%05d.jpg');
    const baseArgs = {
      framesPattern,
      fps,
      durationSec,
      width,
      height,
      fontFile: fontInfo.fontFile,
      captions: captionFiles,
      intro,
      outro,
      outPath: mp4Path,
      startNumber,
    };

    log(
      `encoding ${width}x${height} @ ${fps}fps, ${durationSec}s, ` +
        `${captionFiles.length} captions, ${voicePath ? 'with voice track' : 'no audio'} -> ${mp4Path}`,
    );

    let usedAudio = false;
    if (voicePath) {
      try {
        const args = buildFfmpegArgs({ ...baseArgs, audioArgs: ['-i', voicePath] });
        await runCapture(ffmpeg, args, { log });
        usedAudio = true;
      } catch (e) {
        warnings.push(`audio mux failed, retrying without audio: ${e.message.split('\n')[0]}`);
        log(`audio mux failed, retrying video-only: ${e.message}`);
      }
    }
    if (!usedAudio) {
      const args = buildFfmpegArgs({ ...baseArgs, audioArgs: [] });
      await runCapture(ffmpeg, args, { log });
    }

    if (!fs.existsSync(mp4Path)) throw new Error(`ffmpeg finished but ${mp4Path} is missing`);

    const frameCount = Math.floor(durationSec * fps);
    const meta = {
      generatedAt: new Date().toISOString(),
      commit: gitCommit(),
      fps,
      width,
      height,
      durationSec,
      frames: frameCount,
      captions: captionsOut,
      steps: rawSteps,
      warnings,
      audio: usedAudio,
      ffmpeg,
      out: mp4Path,
    };
    fs.writeFileSync(jsonPath, JSON.stringify(meta, null, 2) + '\n', 'utf8');
    for (const w of warnings) log(`warning: ${w}`);
    return { mp4Path, jsonPath, width, height, durationSec, warnings };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
}
