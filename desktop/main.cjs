'use strict';

const { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } = require('electron');
const { spawn } = require('node:child_process');
const { createServer } = require('node:http');
const { createReadStream, existsSync, readFileSync, statSync, writeFileSync } = require('node:fs');
const net = require('node:net');
const { extname, join, resolve, sep } = require('node:path');
const { createUpdater, registerUpdateIpc } = require('./updater.cjs');

const repoRoot = resolve(__dirname, '..');
const APP_ICON_PATH = process.platform === 'win32' ? join(__dirname, 'icon.ico') : join(__dirname, 'icon.png');

const DEEP_LINK_SCHEME = 'myapp';
const DEEP_LINK_PREFIX = `${DEEP_LINK_SCHEME}://`;
const DEFAULT_WS_PORT = 7801;
const DEFAULT_WS_TOKEN = 'dev-token';
const BACKEND_READY_TIMEOUT_MS = 45000;
const WINDOWS_TITLEBAR_HEIGHT = 40;
const TITLEBAR_OVERLAY_LIGHT = { color: '#ffffff', symbolColor: '#1f2328' };
const TITLEBAR_OVERLAY_DARK = { color: '#1f1f1f', symbolColor: '#e6edf3' };

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

const backendPort = Number(process.env.COPILOT_DESKTOP_PORT || process.env.BACKEND_PORT || process.env.PORT || DEFAULT_WS_PORT);
const wsToken = process.env.WS_TOKEN || DEFAULT_WS_TOKEN;
const SESSION_PARTITION = 'persist:copilot';
const frontendUrl = process.env.FRONTEND_URL || process.env.COPILOT_DESKTOP_FRONTEND_URL || '';

function resolveDbPath() {
  const override = process.env.DB_PATH;
  if (typeof override === 'string' && override.trim().length > 0) return override;
  return join(app.getPath('userData'), 'data', 'app.db');
}
const distDir = resolve(process.env.COPILOT_DESKTOP_DIST_DIR || join(repoRoot, 'frontend', 'dist'));

let mainWindow = null;
let lastLoadUrl = '';
let backendChild = null;
let staticServer = null;
let shuttingDown = false;
const pendingDeepLinks = [];

function log(message) {
  console.log(`[desktop] ${message}`);
}

function normalizeDeepLink(value) {
  if (typeof value !== 'string') return null;
  const candidate = value.trim().replace(/^["']|["']$/g, '');
  if (!candidate.toLowerCase().startsWith(DEEP_LINK_PREFIX)) return null;
  try {
    const parsed = new URL(candidate);
    if (`${parsed.protocol}`.toLowerCase() !== `${DEEP_LINK_SCHEME}:`) return null;
    return candidate;
  } catch {
    return null;
  }
}

function findDeepLink(argv) {
  if (!Array.isArray(argv)) return null;
  for (const entry of argv) {
    const link = normalizeDeepLink(entry);
    if (link) return link;
  }
  return null;
}

function dispatchDeepLink(url) {
  const link = normalizeDeepLink(url);
  if (!link) return;
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isLoading()) {
    mainWindow.webContents.send('copilot:deep-link', link);
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    return;
  }
  pendingDeepLinks.push(link);
}

function flushPendingDeepLinks() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  while (pendingDeepLinks.length > 0) {
    const link = pendingDeepLinks.shift();
    mainWindow.webContents.send('copilot:deep-link', link);
  }
}

function waitForPort(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolvePromise) => {
    const attempt = () => {
      const socket = net.connect({ host: '127.0.0.1', port });
      const done = (ok) => {
        socket.removeAllListeners();
        socket.destroy();
        if (ok) resolvePromise(true);
        else if (Date.now() >= deadline) resolvePromise(false);
        else setTimeout(attempt, 200);
      };
      socket.once('connect', () => done(true));
      socket.once('error', () => done(false));
      socket.setTimeout(1000, () => done(false));
    };
    attempt();
  });
}

function pipeChildLogs(child, label) {
  const forward = (stream, target) => {
    if (!stream) return;
    stream.on('data', (chunk) => {
      for (const line of chunk.toString().split(/\r?\n/)) {
        if (line.trim()) target.write(`[${label}] ${line}\n`);
      }
    });
  };
  forward(child.stdout, process.stdout);
  forward(child.stderr, process.stderr);
}

function spawnBackend() {
  const dbPath = resolveDbPath();
  const env = { ...process.env, PORT: String(backendPort), WS_TOKEN: wsToken, DB_PATH: dbPath };
  const tsxCli = resolve(repoRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  if (existsSync(tsxCli)) {
    log(`starting backend via tsx on port ${backendPort} (db=${dbPath})`);
    return spawn(process.execPath, [tsxCli, resolve(repoRoot, 'backend', 'src', 'index.ts')], {
      cwd: repoRoot,
      env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
  }
  const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  log(`starting backend via npm workspace on port ${backendPort} (db=${dbPath})`);
  return spawn(npmCommand, ['run', 'start', '-w', 'backend'], {
    cwd: repoRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
    windowsHide: true,
  });
}

function stopBackend() {
  const child = backendChild;
  backendChild = null;
  if (!child || child.exitCode !== null || child.pid === undefined) return;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    } else {
      child.kill('SIGTERM');
    }
  } catch (error) {
    log(`failed to stop backend: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function ensureBackend() {
  if (process.env.COPILOT_DESKTOP_NO_BACKEND === '1') {
    log('backend autostart disabled (COPILOT_DESKTOP_NO_BACKEND=1)');
    return true;
  }
  if (await waitForPort(backendPort, 300)) {
    log(`reusing backend already listening on 127.0.0.1:${backendPort}`);
    return true;
  }
  backendChild = spawnBackend();
  pipeChildLogs(backendChild, 'backend');
  let exited = false;
  backendChild.once('exit', (code, signal) => {
    exited = true;
    backendChild = null;
    if (!shuttingDown) log(`backend exited (code=${code ?? 'null'} signal=${signal ?? 'null'})`);
    if (!shuttingDown && mainWindow && !mainWindow.isDestroyed()) {
      dialog.showErrorBox('Copilot backend stopped', 'The local backend process exited unexpectedly. Restart the app to continue.');
    }
  });
  const ready = await waitForPort(backendPort, BACKEND_READY_TIMEOUT_MS);
  if (!ready) {
    const reason = exited
      ? 'The backend process exited before opening its WebSocket port.'
      : `Timed out waiting for the backend on 127.0.0.1:${backendPort}.`;
    log(reason);
    dialog.showErrorBox('Copilot backend failed to start', reason);
    return false;
  }
  log(`backend ready on 127.0.0.1:${backendPort}`);
  return true;
}

function startStaticServer(rootDir) {
  const indexPath = join(rootDir, 'index.html');
  return new Promise((resolvePromise, rejectPromise) => {
    const server = createServer((request, response) => {
      let pathname = '/';
      try {
        pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname);
      } catch {
        response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Bad request');
        return;
      }
      const safePath = resolve(rootDir, `.${pathname}`);
      let filePath = safePath;
      const insideRoot = safePath === rootDir || safePath.startsWith(`${rootDir}${sep}`);
      if (!insideRoot) {
        response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Forbidden');
        return;
      }
      if (existsSync(filePath) && statSync(filePath).isDirectory()) filePath = join(filePath, 'index.html');
      if (!existsSync(filePath)) {
        if (extname(pathname)) {
          response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          response.end('Not found');
          return;
        }
        filePath = indexPath;
      }
      if (!existsSync(filePath)) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('frontend/dist/index.html is missing. Run "npm run build" first.');
        return;
      }
      response.writeHead(200, {
        'Content-Type': MIME_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': extname(filePath) === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      });
      createReadStream(filePath).pipe(response);
    });
    server.once('error', rejectPromise);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolvePromise({ server, port });
    });
  });
}

function resolveLoadUrl(uiPort) {
  const base = frontendUrl || `http://127.0.0.1:${uiPort}/`;
  const url = new URL(base);
  if (!url.searchParams.has('ws_port') && !url.searchParams.has('ws_url')) {
    url.searchParams.set('ws_port', String(backendPort));
    url.searchParams.set('ws_token', wsToken);
  }
  return url.toString();
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

function showStartupError(message) {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>GitHub Copilot</title></head><body style="font-family:Segoe UI,system-ui,sans-serif;padding:32px;color:#1f2328;background:#fff"><h1 style="font-size:18px">Desktop app could not start</h1><p>${escapeHtml(message)}</p></body></html>`;
  const url = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
  if (mainWindow && !mainWindow.isDestroyed()) void mainWindow.loadURL(url);
}

function applyTitleBarOverlay(win) {
  if (process.platform !== 'win32' || typeof win.setTitleBarOverlay !== 'function') return;
  const overlay = nativeTheme.shouldUseDarkColors ? TITLEBAR_OVERLAY_DARK : TITLEBAR_OVERLAY_LIGHT;
  try {
    win.setTitleBarOverlay({ ...overlay, height: WINDOWS_TITLEBAR_HEIGHT });
  } catch (error) {
    log(`failed to update title bar overlay: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function createMainWindow(loadUrl) {
  const isWindows = process.platform === 'win32';
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    title: 'GitHub Copilot',
    ...(existsSync(APP_ICON_PATH) ? { icon: APP_ICON_PATH } : {}),
    backgroundColor: '#ffffff',
    show: false,
    autoHideMenuBar: true,
    ...(isWindows
      ? {
          titleBarStyle: 'hidden',
          titleBarOverlay: { ...TITLEBAR_OVERLAY_LIGHT, height: WINDOWS_TITLEBAR_HEIGHT },
        }
      : process.platform === 'darwin'
        ? { titleBarStyle: 'hiddenInset' }
        : {}),
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      partition: SESSION_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      webSecurity: true,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });
  win.webContents.on('did-finish-load', () => {
    flushPendingDeepLinks();
  });
  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedUrl) => {
    log(`page failed to load (${errorCode} ${errorDescription}) ${validatedUrl}`);
  });

  const appOrigins = new Set();
  try {
    appOrigins.add(new URL(loadUrl).origin);
  } catch {
    // loadUrl is validated by resolveLoadUrl.
  }
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, targetUrl) => {
    let origin = '';
    try {
      origin = new URL(targetUrl).origin;
    } catch {
      return;
    }
    if (appOrigins.has(origin) || targetUrl.startsWith('file:')) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(targetUrl)) void shell.openExternal(targetUrl);
  });

  void win.loadURL(loadUrl);
  return win;
}

function registerIpcHandlers() {
  ipcMain.handle('copilot:open-external', async (_event, rawUrl) => {
    if (typeof rawUrl !== 'string') return false;
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return false;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    await shell.openExternal(parsed.toString());
    return true;
  });
  ipcMain.on('copilot:window-drag', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return;
    // Restoring a maximized window on mousedown would let the following dblclick maximize it again.
    if (win.isMaximized()) return;
    try {
      if (typeof win.startDragging === 'function') win.startDragging();
    } catch {
      // startDragging is unsupported on some Linux window managers.
    }
  });
  ipcMain.on('copilot:window-toggle-maximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });
  ipcMain.handle('copilot:get-deep-link-state', () => ({
    pending: pendingDeepLinks.slice(),
    platform: process.platform,
  }));
  ipcMain.handle('copilot:app-version', () => app.getVersion());
  ipcMain.handle('copilot:reveal-item', (_event, targetPath) => {
    if (typeof targetPath !== 'string' || targetPath.trim().length === 0) return false;
    shell.showItemInFolder(targetPath);
    return true;
  });
  ipcMain.handle('copilot:open-path', async (_event, targetPath) => {
    if (typeof targetPath !== 'string' || targetPath.trim().length === 0) return { ok: false, error: 'Path must be a non-empty string' };
    const error = await shell.openPath(targetPath);
    return error ? { ok: false, error } : { ok: true };
  });
  registerUpdateIpc(ipcMain, createUpdateController());
}

let updateController = null;

function updatePreferencesPath() {
  return join(app.getPath('userData'), 'updates.json');
}

function loadUpdatePreferences() {
  const file = updatePreferencesPath();
  if (!existsSync(file)) return {};
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    log(`could not read update preferences: ${error instanceof Error ? error.message : String(error)}`);
    return {};
  }
}

function saveUpdatePreferences(preferences) {
  try {
    writeFileSync(updatePreferencesPath(), JSON.stringify(preferences), 'utf8');
  } catch (error) {
    log(`could not save update preferences: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function createUpdateController() {
  if (updateController) return updateController;
  updateController = createUpdater({
    getCurrentVersion: () => app.getVersion(),
    getDownloadDir: () => join(app.getPath('userData'), 'updates'),
    loadPreferences: loadUpdatePreferences,
    savePreferences: saveUpdatePreferences,
    quit: () => app.quit(),
    log: (message) => log(`updater: ${message}`),
  });
  return updateController;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const link = findDeepLink(argv);
    if (link) dispatchDeepLink(link);
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.on('open-url', (event, url) => {
    event.preventDefault();
    dispatchDeepLink(url);
  });

  app.on('before-quit', () => {
    shuttingDown = true;
    stopBackend();
    if (staticServer) {
      staticServer.close();
      staticServer = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && lastLoadUrl) {
      mainWindow = createMainWindow(lastLoadUrl);
    }
  });

  app.whenReady().then(async () => {
    try {
      if (process.defaultApp && process.argv.length >= 2) {
        app.setAsDefaultProtocolClient(DEEP_LINK_SCHEME, process.execPath, [resolve(process.argv[1])]);
      } else {
        app.setAsDefaultProtocolClient(DEEP_LINK_SCHEME);
      }
    } catch (error) {
      log(`could not register ${DEEP_LINK_SCHEME}:// protocol handler: ${error instanceof Error ? error.message : String(error)}`);
    }

    registerIpcHandlers();
    nativeTheme.on('updated', () => {
      if (mainWindow && !mainWindow.isDestroyed()) applyTitleBarOverlay(mainWindow);
    });

    const initialLink = findDeepLink(process.argv);
    if (initialLink) pendingDeepLinks.push(initialLink);

    const backendOk = await ensureBackend();
    if (!backendOk) {
      app.quit();
      return;
    }

    let uiPort = 0;
    if (!frontendUrl) {
      if (!existsSync(join(distDir, 'index.html'))) {
        const hint = `frontend/dist/index.html was not found at ${distDir}. Run "npm run build" (or "npm run desktop" which builds automatically).`;
        log(hint);
        mainWindow = createMainWindow('about:blank');
        showStartupError(hint);
        return;
      }
      try {
        const started = await startStaticServer(distDir);
        staticServer = started.server;
        uiPort = started.port;
        log(`serving frontend/dist at http://127.0.0.1:${uiPort}/`);
      } catch (error) {
        const message = `Could not start the local frontend server: ${error instanceof Error ? error.message : String(error)}`;
        log(message);
        dialog.showErrorBox('Copilot failed to start', message);
        app.quit();
        return;
      }
    } else {
      log(`loading frontend from ${frontendUrl}`);
    }

    const loadUrl = resolveLoadUrl(uiPort);
    lastLoadUrl = loadUrl;
    mainWindow = createMainWindow(loadUrl);
    applyTitleBarOverlay(mainWindow);
    if (updateController) updateController.startAutoCheck();
  });
}
