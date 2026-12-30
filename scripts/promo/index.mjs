#!/usr/bin/env node
// Promo video pipeline: demo env -> mock LLM -> real Electron desktop -> CDP record -> ffmpeg compose.

import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertRealDbUnchanged, createDemoEnv, snapshotRealDb } from './demo-env.mjs';
import { startMockLlm } from './mock-llm.mjs';
import { launchDesktop } from './launch-desktop.mjs';
import { connectCdp } from './cdp.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HELP = `Usage: node scripts/promo/index.mjs [options]

Record a promo video of the real Electron desktop app into promo-output/promo.mp4.

Options:
  --out <dir>       Output directory (default: <repo>/promo-output)
  --fps <n>         Output frame rate, 5-30 (default: 15)
  --port <n>        Backend WebSocket port (default: 7801; occupied -> +10 next free port)
  --keep-temp       Keep the temp demo env/logs/frames directory
  --no-audio        Skip TTS narration audio
  --no-download     Never download ffmpeg; use an existing binary only
  --headed          Visible Electron window (default; accepted for clarity)
  --help, -h        Show this help
`;

class CliError extends Error {}

export function parseArgs(argv) {
  const options = {
    out: path.join(repoRoot, 'promo-output'),
    fps: 15,
    port: 7801,
    keepTemp: false,
    noAudio: false,
    noDownload: false,
    headed: true,
    help: false,
  };
  const takeValue = (flag, index) => {
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) throw new CliError(`${flag} requires a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--keep-temp') options.keepTemp = true;
    else if (arg === '--no-audio') options.noAudio = true;
    else if (arg === '--no-download') options.noDownload = true;
    else if (arg === '--headed') options.headed = true;
    else if (arg === '--out') {
      options.out = path.resolve(takeValue(arg, i));
      i += 1;
    } else if (arg.startsWith('--out=')) {
      options.out = path.resolve(arg.slice('--out='.length));
    } else if (arg === '--fps') {
      const raw = takeValue(arg, i);
      options.fps = Number(raw);
      i += 1;
    } else if (arg.startsWith('--fps=')) {
      options.fps = Number(arg.slice('--fps='.length));
    } else if (arg === '--port') {
      options.port = Number(takeValue(arg, i));
      i += 1;
    } else if (arg.startsWith('--port=')) {
      options.port = Number(arg.slice('--port='.length));
    } else {
      throw new CliError(`Unknown argument: ${arg}`);
    }
  }
  if (!options.help) {
    if (!Number.isFinite(options.fps) || !Number.isInteger(options.fps) || options.fps < 5 || options.fps > 30) {
      throw new CliError(`--fps must be an integer between 5 and 30 (got ${options.fps})`);
    }
    if (!Number.isFinite(options.port) || !Number.isInteger(options.port) || options.port < 1 || options.port > 65535) {
      throw new CliError(`--port must be an integer between 1 and 65535 (got ${options.port})`);
    }
  }
  return options;
}

function log(message) {
  console.log(`[promo] ${message}`);
}

async function loadModule(relativePath) {
  const full = path.join(path.dirname(fileURLToPath(import.meta.url)), relativePath);
  return import(new URL(`./${relativePath}`, import.meta.url).href).catch((error) => {
    const missing = error && error.code === 'ERR_MODULE_NOT_FOUND';
    if (missing) return { __missing: full, __error: error };
    throw error;
  });
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    if (error instanceof CliError) {
      console.error(`[promo] ${error.message}`);
      console.error(HELP);
      return 2;
    }
    throw error;
  }
  if (options.help) {
    process.stdout.write(HELP);
    return 0;
  }

  log('计划:');
  log(`  输出目录: ${options.out}`);
  log(`  帧率: ${options.fps} fps`);
  log(`  后端端口: ${options.port}（占用时自动 +10 顺延）`);
  log(`  音频: ${options.noAudio ? '关闭' : '尝试生成 TTS 旁白（失败降级为无声）'}`);
  log(`  ffmpeg 下载: ${options.noDownload ? '禁止' : '允许（缓存到 scripts/promo/.cache）'}`);
  log(`  临时目录: ${options.keepTemp ? '保留' : '结束后清理'}`);

  const beforeRealDb = snapshotRealDb();
  let env = null;
  let mock = null;
  let desktop = null;
  let cdp = null;
  let exitCode = 0;
  let realDbError = null;

  const cleanup = async () => {
    if (cdp) {
      try {
        cdp.close();
      } catch {}
      cdp = null;
    }
    if (desktop) {
      try {
        await desktop.stop();
      } catch (error) {
        log(`停止桌面端失败: ${error?.message ?? error}`);
      }
      desktop = null;
    }
    if (mock) {
      try {
        await mock.close();
      } catch (error) {
        log(`关闭 mock LLM 失败: ${error?.message ?? error}`);
      }
      mock = null;
    }
    if (env) {
      try {
        assertRealDbUnchanged(beforeRealDb);
      } catch (error) {
        realDbError = error;
        log(`真实数据库校验失败: ${error?.message ?? error}`);
      }
      if (!options.keepTemp) env.cleanup();
      else log(`保留临时目录: ${env.root}`);
      env = null;
    }
  };

  const onSignal = () => {
    log('收到中断信号，清理中…');
    void cleanup().finally(() => process.exit(130));
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  try {
    const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '') + '-' + process.pid;
    const root = path.join(os.tmpdir(), `copilot-promo-${stamp}`);
    const workspaceDir = path.join(root, 'workspace');
    const mockLogFile = path.join(root, 'logs', 'mock-llm.jsonl');

    log('步骤 1/5: 准备演示环境（临时 SQLite + 示例工作区）');
    mock = await startMockLlm({ workspacePath: workspaceDir, logFile: mockLogFile });
    env = createDemoEnv({ rootDir: root, mockBaseUrl: mock.baseUrl });
    log(`  临时目录: ${env.root}`);
    log(`  mock LLM: ${mock.baseUrl}`);

    log('步骤 2/5: 启动真实 Electron 桌面端');
    desktop = await launchDesktop({
      dbPath: env.dbPath,
      userdataDir: env.userdataDir,
      backendPort: options.port,
      logsDir: env.logsDir,
      log,
    });

    log('步骤 3/5: 连接 CDP 并等待界面就绪');
    cdp = await connectCdp(desktop.wsUrl);
    const ready = await cdp.waitFor(
      `document.readyState === 'complete' && (Boolean(document.querySelector('[data-testid="sidebar-header-bar"]')) || Boolean(document.querySelector('[data-testid="session-workspace-tree"]')))`,
      90_000,
    );
    if (!ready) throw new Error(`等待应用界面就绪超时；日志: ${desktop.logs}`);
    log(`  界面已就绪: ${desktop.targetUrl}`);

    // Workspace groups start collapsed on a fresh userData; expand the seeded workspace so the sidebar lists both preset sessions.
    try {
      let expandState = 'missing';
      for (let attempt = 0; attempt < 25 && expandState === 'missing'; attempt += 1) {
        expandState = await cdp.evaluate(`(() => {
          if (document.querySelector('[data-testid="quick-chat-session-row"]')) return 'already';
          const rows = Array.from(document.querySelectorAll('[data-testid="repository-group-row"]'));
          const row = rows.find((el) => (el.getAttribute('data-repository') || '').includes('ws_promo')) || rows[0];
          if (row) {
            const content = row.querySelector('[id^="sidebar-group-"]') || row.firstElementChild;
            content?.click();
            return 'clicked';
          }
          const toggle = Array.from(document.querySelectorAll('button[aria-expanded="false"]')).find((el) => /^Sessions$/i.test((el.textContent || '').trim()));
          if (toggle) {
            toggle.click();
            return 'missing';
          }
          return 'missing';
        })()`);
        if (expandState === 'missing') await new Promise((resolve) => setTimeout(resolve, 200));
      }
      if (expandState === 'missing') log('  警告: 侧栏未找到 promo-workspace 分组');
      await cdp.waitFor(`document.querySelectorAll('[data-testid="quick-chat-session-row"]').length >= 2`, 5000);
    } catch (error) {
      log(`  展开侧栏工作区失败: ${error?.message ?? error}`);
    }

    log('步骤 4/5: 录制分镜');
    const storyboardModule = await loadModule('storyboard.mjs');
    const recordModule = await loadModule('record.mjs');
    if (recordModule.__missing) {
      throw new Error(`录制模块尚未就绪: ${recordModule.__missing}（由 T2 提供）`);
    }
    const { recordRun } = recordModule;
    if (typeof recordRun !== 'function') throw new Error('record.mjs 未导出 recordRun');
    const storyboard = storyboardModule?.DEFAULT_STORYBOARD;
    const recording = await recordRun({ cdp, env, fps: options.fps, storyboard, log });

    log('步骤 5/5: 合成成片');
    const composeModule = await loadModule('compose.mjs');
    if (composeModule.__missing || typeof composeModule.composeVideo !== 'function') {
      const hint = composeModule.__missing ?? path.join(path.dirname(fileURLToPath(import.meta.url)), 'compose.mjs');
      throw new Error(`合成模块尚未就绪: ${hint}（由 T3 提供）`);
    }
    const result = await composeModule.composeVideo({
      framesDir: recording.framesDir ?? env.framesDir,
      fps: options.fps,
      durationSec: recording.durationSec,
      steps: recording.steps,
      outDir: options.out,
      noAudio: options.noAudio,
      noDownload: options.noDownload,
      log,
    });

    log(`完成: ${result.mp4Path}`);
    log(`  元数据: ${result.jsonPath}`);
    log(`  规格: ${result.width}x${result.height}, ${result.durationSec}s @ ${options.fps}fps`);
    for (const warning of [...(recording.warnings ?? []), ...(result.warnings ?? [])]) log(`  警告: ${warning}`);
  } catch (error) {
    exitCode = 1;
    log(`失败: ${error?.message ?? error}`);
    if (env?.logsDir) log(`日志目录: ${env.logsDir}`);
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    await cleanup();
  }
  if (realDbError) exitCode = 1;
  return exitCode;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.error(`[promo] ${error?.message ?? error}`);
      process.exitCode = 1;
    });
}

export { main };
