// Starts the real Electron desktop app (npm start) isolated to the promo temp env and locates its CDP target.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CDP_READY_TIMEOUT_MS = 90_000;
const PORT_PROBE_ATTEMPTS = 5;
const PORT_STEP = 10;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isPortInUse(port, host = '127.0.0.1', timeoutMs = 800) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    let settled = false;
    const done = (inUse) => {
      if (settled) return;
      settled = true;
      socket.removeAllListeners();
      socket.destroy();
      resolve(inUse);
    };
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.setTimeout(timeoutMs, () => done(false));
  });
}

async function pickFreePort(startPort, label, log) {
  let port = startPort;
  for (let attempt = 0; attempt <= PORT_PROBE_ATTEMPTS; attempt += 1) {
    if (!(await isPortInUse(port))) return port;
    if (attempt === 0) {
      log(`${label} 端口 ${port} 已被占用（可能是用户已有后端/调试实例），顺延 +${PORT_STEP} 选空闲端口`);
    }
    port += PORT_STEP;
  }
  throw new Error(`${label} 端口 ${startPort} 及后续 ${PORT_PROBE_ATTEMPTS} 个候选端口均被占用`);
}

function killProcessTree(pid) {
  return new Promise((resolve) => {
    if (!pid) {
      resolve();
      return;
    }
    if (process.platform === 'win32') {
      const killer = spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      killer.once('exit', () => resolve());
      killer.once('error', () => resolve());
      return;
    }
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {}
    }
    resolve();
  });
}

async function waitForExit(child, timeoutMs) {
  if (child.exitCode !== null && child.exitCode !== undefined) return true;
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeoutMs);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

function tailLog(logPath, lines = 40) {
  try {
    const content = fs.readFileSync(logPath, 'utf8');
    return content.split(/\r?\n/).filter((line) => line.length > 0).slice(-lines).join('\n');
  } catch {
    return '';
  }
}

async function waitForCdpPage(cdpPort, timeoutMs, isExited, readTail) {
  const deadline = Date.now() + timeoutMs;
  let lastError = '';
  while (Date.now() < deadline) {
    if (isExited()) {
      throw new Error(`桌面端进程提前退出（Electron 单实例锁被拦截或启动失败）。\n日志尾部:\n${readTail()}`);
    }
    try {
      const response = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
      if (response.ok) {
        const targets = await response.json();
        if (Array.isArray(targets)) {
          const page = targets.find(
            (target) => target.type === 'page' && typeof target.url === 'string' && target.url.includes('127.0.0.1'),
          );
          if (page && page.webSocketDebuggerUrl) return page;
        }
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await sleep(300);
  }
  throw new Error(
    `等待 CDP 目标超时（${timeoutMs}ms，端口 ${cdpPort}）${lastError ? `：${lastError}` : ''}。\n日志尾部:\n${readTail()}`,
  );
}

export async function launchDesktop({ dbPath, userdataDir, backendPort, logsDir, cdpPort, log } = {}) {
  if (!dbPath || !userdataDir || !logsDir) throw new Error('launchDesktop requires dbPath, userdataDir and logsDir');
  const emit = typeof log === 'function' ? log : (message) => console.log(`[promo] ${message}`);
  fs.mkdirSync(logsDir, { recursive: true });
  const logPath = path.join(logsDir, 'desktop.log');

  const resolvedBackendPort = await pickFreePort(Number(backendPort) > 0 ? Number(backendPort) : 7801, '后端', emit);
  const baseCdpPort = Number(cdpPort) > 0 ? Number(cdpPort) : 9222;
  const resolvedCdpPort = await pickFreePort(baseCdpPort, 'CDP', emit);

  const logStream = fs.createWriteStream(logPath, { flags: 'w' });
  const writeLog = (chunk) => {
    try {
      logStream.write(chunk);
    } catch {}
  };

  const args = [
    'start',
    '--',
    '--no-build',
    '--',
    `--remote-debugging-port=${resolvedCdpPort}`,
    `--user-data-dir=${userdataDir}`,
  ];
  const env = {
    ...process.env,
    DB_PATH: dbPath,
    COPILOT_DESKTOP_PORT: String(resolvedBackendPort),
    WS_TOKEN: 'dev-token',
    ELECTRON_ENABLE_LOGGING: '1',
  };
  delete env.FRONTEND_URL;
  delete env.COPILOT_DESKTOP_FRONTEND_URL;

  emit(`启动桌面端: npm ${args.join(' ')} (backendPort=${resolvedBackendPort}, cdpPort=${resolvedCdpPort})`);
  const child = spawn('npm', args, {
    cwd: repoRoot,
    env,
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: false,
  });
  child.stdout?.on('data', writeLog);
  child.stderr?.on('data', writeLog);

  let exited = false;
  let exitInfo = '';
  child.once('exit', (code, signal) => {
    exited = true;
    exitInfo = `code=${code ?? 'null'} signal=${signal ?? 'null'}`;
  });
  child.once('error', (error) => {
    exited = true;
    exitInfo = error.message;
    writeLog(`\n[launch-desktop] spawn error: ${error.message}\n`);
  });

  const readTail = () => tailLog(logPath);

  let page;
  try {
    page = await waitForCdpPage(resolvedCdpPort, CDP_READY_TIMEOUT_MS, () => exited, readTail);
  } catch (error) {
    await killProcessTree(child.pid);
    logStream.end();
    throw error;
  }
  if (exited) {
    logStream.end();
    throw new Error(`桌面端进程提前退出（${exitInfo}）。\n日志尾部:\n${readTail()}`);
  }

  emit(`CDP 目标就绪: ${page.url}`);

  const stop = async () => {
    if (!exited) {
      await killProcessTree(child.pid);
      const stopped = await waitForExit(child, 5000);
      if (!stopped) {
        await killProcessTree(child.pid);
        await waitForExit(child, 3000);
      }
    }
    await new Promise((resolve) => logStream.end(resolve));
    exited = true;
  };

  return {
    child,
    cdpPort: resolvedCdpPort,
    backendPort: resolvedBackendPort,
    targetUrl: page.url,
    wsUrl: page.webSocketDebuggerUrl,
    logs: logPath,
    stop,
  };
}
