// Records the real Electron window through CDP screencast and drives the storyboard actions.

import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_STORYBOARD, buildStoryboardTimeline, createActionContext, resampleFrames } from './storyboard.mjs';

const SCREENCAST_MIN_FRAMES = 5;
const FALLBACK_INTERVAL_MS = 100;
const FALLBACK_START_AFTER_MS = 800;
const STEP_END_GUARD_MS = 120;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

export function parseJpegSize(buffer) {
  if (!buffer || buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      offset += 2;
      continue;
    }
    const length = buffer.readUInt16BE(offset + 2);
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) {
      const height = buffer.readUInt16BE(offset + 5);
      const width = buffer.readUInt16BE(offset + 7);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (length < 2) return null;
    offset += 2 + length;
  }
  return null;
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms)}ms`)), Math.max(1, ms));
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function recordRun({ cdp, env, fps = 15, storyboard = DEFAULT_STORYBOARD, log } = {}) {
  const emit = typeof log === 'function' ? log : (message) => console.log(`[promo] ${message}`);
  const rate = Number(fps) > 0 ? Number(fps) : 15;
  const timeline = buildStoryboardTimeline(storyboard);
  const durationSec = timeline.totalDuration;

  if (!cdp) throw new Error('recordRun requires a cdp client');
  if (!env || !env.rawDir || !env.framesDir) throw new Error('recordRun requires env.rawDir and env.framesDir');
  await fs.promises.mkdir(env.rawDir, { recursive: true });
  await fs.promises.mkdir(env.framesDir, { recursive: true });

  const t0 = Date.now();
  const warnings = [];
  const steps = [];
  const addWarning = (message) => {
    warnings.push(message);
    emit(`警告: ${message}`);
  };

  let rawIndex = 0;
  const screencastFrames = [];
  const fallbackFrames = [];
  let writeChain = Promise.resolve();

  const enqueueFrame = (base64, bucket, prefix) => {
    if (!base64) return;
    const idx = rawIndex;
    rawIndex += 1;
    const file = path.join(env.rawDir, `${prefix}-${String(idx).padStart(5, '0')}.jpg`);
    const t = (Date.now() - t0) / 1000;
    bucket.push({ t, file });
    writeChain = writeChain
      .then(() => fs.promises.writeFile(file, Buffer.from(base64, 'base64')))
      .catch((error) => {
        addWarning(`frame write failed (${file}): ${error?.message ?? error}`);
      });
  };

  let screencastActive = false;
  try {
    await withTimeout(
      cdp.startScreencast({
        quality: 80,
        onFrame: (base64) => {
          screencastActive = true;
          enqueueFrame(base64, screencastFrames, 'sc');
        },
      }),
      3000,
      'startScreencast',
    );
  } catch (error) {
    addWarning(`screencast start failed: ${error?.message ?? error}`);
  }

  try {
    await withTimeout(cdp.injectCursor(), 2000, 'injectCursor');
  } catch (error) {
    addWarning(`injectCursor failed: ${error?.message ?? error}`);
  }

  let fallbackTimer = null;
  let fallbackSampling = false;
  let fallbackWarned = false;
  const sampleFallback = async () => {
    if (fallbackSampling) return;
    fallbackSampling = true;
    try {
      const shot = await withTimeout(cdp.screenshot({ format: 'jpeg', quality: 80 }), 1500, 'fallback screenshot');
      const data = typeof shot === 'string' ? shot : shot && typeof shot.data === 'string' ? shot.data : '';
      if (data) enqueueFrame(data, fallbackFrames, 'fb');
    } catch (error) {
      if (!fallbackWarned) addWarning(`fallback screenshot failed: ${error?.message ?? error}`);
    } finally {
      fallbackSampling = false;
    }
  };

  const monitor = setInterval(() => {
    if (Date.now() - t0 < FALLBACK_START_AFTER_MS) return;
    if (screencastFrames.length >= SCREENCAST_MIN_FRAMES) {
      if (fallbackTimer) {
        clearInterval(fallbackTimer);
        fallbackTimer = null;
      }
      return;
    }
    if (!fallbackTimer) {
      if (!fallbackWarned) {
        fallbackWarned = true;
        addWarning(`screencast produced fewer than 5 frames by ${FALLBACK_START_AFTER_MS}ms; sampling screenshots every ${FALLBACK_INTERVAL_MS}ms`);
      }
      fallbackTimer = setInterval(() => {
        void sampleFallback();
      }, FALLBACK_INTERVAL_MS);
    }
  }, 250);

  const ctx = createActionContext({ cdp, env, timeline, log: (message) => emit(String(message)), t0 });
  const totalGuardMs = durationSec * 1000 + 5000;

  try {
    for (let stepIndex = 0; stepIndex < timeline.steps.length; stepIndex += 1) {
      const step = timeline.steps[stepIndex];
      const sourceEntry = storyboard[stepIndex] ?? {};
      const stepStartMs = step.at * 1000;
      const stepEndMs = (step.at + step.duration) * 1000;

      const waitMs = stepStartMs - (Date.now() - t0);
      if (waitMs > 0) await sleep(waitMs);

      const record = {
        id: step.id,
        at: step.at,
        duration: step.duration,
        caption: step.caption ?? '',
        ok: true,
        warnings: [],
      };
      steps.push(record);

      const elapsed = Date.now() - t0;
      if (elapsed >= totalGuardMs) {
        record.ok = false;
        record.warnings.push('skipped: global recording timeout reached');
        addWarning(`全局超时，跳过 ${step.id}`);
        continue;
      }

      const action = typeof sourceEntry.action === 'function' ? sourceEntry.action : null;
      ctx.stepWarnings = [];
      ctx.deadline = stepEndMs - STEP_END_GUARD_MS;
      ctx.aborted = false;

      const stepRemainingMs = Math.max(50, stepEndMs - (Date.now() - t0) - STEP_END_GUARD_MS);
      let actionTimeout;
      const timeoutPromise = new Promise((_, reject) => {
        actionTimeout = setTimeout(() => {
          ctx.aborted = true;
          reject(new Error(`step ${step.id} exceeded its ${step.duration}s window`));
        }, stepRemainingMs);
      });

      try {
        const result = await Promise.race([
          Promise.resolve().then(() => (typeof action === 'function' ? action(ctx) : undefined)),
          timeoutPromise,
        ]);
        if (result && typeof result === 'object' && Array.isArray(result.warnings) && result.warnings.length > 0) {
          ctx.stepWarnings.push(...result.warnings.map(String));
        }
      } catch (error) {
        record.ok = false;
        const message = `${step.id}: ${error?.message ?? error}`;
        ctx.stepWarnings.push(message);
        addWarning(message);
      } finally {
        clearTimeout(actionTimeout);
      }

      if (ctx.stepWarnings.length > 0) {
        record.warnings.push(...ctx.stepWarnings);
        for (const warning of ctx.stepWarnings) {
          if (!warnings.includes(warning)) warnings.push(warning);
        }
      }
      ctx.aborted = false;
      ctx.deadline = Infinity;
    }

    // Keep the reel running until the declared duration so the last frame is not cut short.
    const endMs = durationSec * 1000;
    const tail = endMs - (Date.now() - t0);
    if (tail > 0) await sleep(tail);
  } finally {
    clearInterval(monitor);
    if (fallbackTimer) clearInterval(fallbackTimer);
    try {
      if (screencastActive || screencastFrames.length > 0) {
        await withTimeout(cdp.stopScreencast(), 2000, 'stopScreencast');
      }
    } catch (error) {
      addWarning(`stopScreencast failed: ${error?.message ?? error}`);
    }

    for (let i = 0; i < 20 && fallbackSampling; i += 1) await sleep(50);
    if (screencastFrames.length < SCREENCAST_MIN_FRAMES && fallbackFrames.length === 0) {
      await sampleFallback();
    }
    await writeChain;

    try {
      await withTimeout(cdp.removeCursor(), 1500, 'removeCursor');
    } catch {}
    try {
      await withTimeout(cdp.clearHighlight(), 1500, 'clearHighlight');
    } catch {}
  }

  // Drop frames whose write failed and pick the frame source.
  const usable = (frame) => fs.existsSync(frame.file);
  const useScreencast = screencastFrames.length >= SCREENCAST_MIN_FRAMES;
  if (!useScreencast && fallbackFrames.length === 0) {
    addWarning('no frames recorded from screencast or screenshot fallback');
  } else if (!useScreencast) {
    addWarning(`screencast had only ${screencastFrames.length} frame(s); resampling from ${fallbackFrames.length} fallback screenshot(s)`);
  }
  const rawFrames = (useScreencast ? screencastFrames : fallbackFrames)
    .filter(usable)
    .map(({ t, file }) => ({ t, file }))
    .sort((a, b) => a.t - b.t);

  const resampled = resampleFrames(rawFrames, { fps: rate, durationSec });
  const frameCount = resampled.length;
  let width;
  let height;
  let written = 0;
  for (let i = 0; i < frameCount; i += 1) {
    const source = resampled[i];
    if (!source) continue;
    const target = path.join(env.framesDir, `frame-${String(i + 1).padStart(5, '0')}.jpg`);
    try {
      await fs.promises.copyFile(source, target);
      written += 1;
      if (i === 0) {
        try {
          const head = Buffer.alloc(64 * 1024);
          const handle = await fs.promises.open(target, 'r');
          try {
            const { bytesRead } = await handle.read(head, 0, head.length, 0);
            const size = parseJpegSize(head.subarray(0, bytesRead));
            if (size) {
              width = size.width;
              height = size.height;
            }
          } finally {
            await handle.close();
          }
        } catch (error) {
          addWarning(`could not read first frame size: ${error?.message ?? error}`);
        }
      }
    } catch (error) {
      addWarning(`failed to write resampled frame ${target}: ${error?.message ?? error}`);
    }
  }

  emit(
    `record complete: raw=${rawFrames.length} resampled=${frameCount} duration=${durationSec}s fps=${rate}` +
      (width && height ? ` size=${width}x${height}` : ''),
  );

  return {
    framesDir: env.framesDir,
    frameCount: written,
    durationSec,
    width,
    height,
    steps,
    warnings,
    rawFrameCount: rawFrames.length,
  };
}
