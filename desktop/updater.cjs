'use strict';

const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { createWriteStream, existsSync, mkdirSync, renameSync, unlinkSync } = require('node:fs');
const https = require('node:https');
const { basename, join } = require('node:path');
const { URL } = require('node:url');

const DEFAULT_OWNER = 'boxiaolanya2008';
const DEFAULT_REPO = 'github-app-opensoure';
const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com';
const RAW_BRANCHES = ['HEAD', 'main', 'master'];
const MANIFEST_ASSET_NAMES = ['update.json', 'latest.json', 'latest.yml'];
const REQUEST_TIMEOUT_MS = 15000;
const DOWNLOAD_TIMEOUT_MS = 30000;
const MAX_REDIRECTS = 5;
const MAX_RETRIES = 2;
const ALLOWED_CHANNELS = new Set(['stable', 'beta']);

const TRANSITIONS = {
  idle: ['checking'],
  checking: ['available', 'not-available', 'error'],
  available: ['downloading', 'checking', 'error'],
  'not-available': ['checking'],
  downloading: ['downloaded', 'error'],
  downloaded: ['installing', 'downloading', 'checking'],
  installing: ['idle', 'error'],
  error: ['checking', 'downloading', 'idle'],
};

function resolveRepo(config = {}) {
  const raw = String(config.repo || process.env.COPILOT_UPDATE_REPO || '').trim();
  if (/^[\w.-]+\/[\w.-]+$/.test(raw)) {
    const [owner, repo] = raw.split('/');
    return { owner, repo };
  }
  return { owner: config.owner || DEFAULT_OWNER, repo: config.repoName || DEFAULT_REPO };
}

function buildLatestReleaseApiUrl(owner, repo, apiBase = GITHUB_API_BASE) {
  return `${apiBase.replace(/\/+$/, '')}/repos/${owner}/${repo}/releases/latest`;
}

function buildReleasesApiUrl(owner, repo, apiBase = GITHUB_API_BASE) {
  return `${apiBase.replace(/\/+$/, '')}/repos/${owner}/${repo}/releases?per_page=20`;
}

function buildReleaseAssetUrl(owner, repo, tag, assetName) {
  return `https://github.com/${owner}/${repo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(assetName)}`;
}

function buildRawManifestUrls(owner, repo, rawBase = GITHUB_RAW_BASE) {
  return RAW_BRANCHES.map((branch) => `${rawBase.replace(/\/+$/, '')}/${owner}/${repo}/${branch}/update.json`);
}

function parseSemver(input) {
  if (typeof input !== 'string') return null;
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(input.trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

function compareVersions(left, right) {
  const a = parseSemver(left);
  const b = parseSemver(right);
  if (!a || !b) {
    if (a) return 1;
    if (b) return -1;
    return 0;
  }
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] > b[key] ? 1 : -1;
  }
  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0;
  if (a.prerelease.length === 0) return 1;
  if (b.prerelease.length === 0) return -1;
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let index = 0; index < length; index += 1) {
    const leftPart = a.prerelease[index];
    const rightPart = b.prerelease[index];
    if (leftPart === undefined) return -1;
    if (rightPart === undefined) return 1;
    const leftNumeric = /^\d+$/.test(leftPart);
    const rightNumeric = /^\d+$/.test(rightPart);
    if (leftNumeric && rightNumeric) {
      const diff = Number(leftPart) - Number(rightPart);
      if (diff !== 0) return diff > 0 ? 1 : -1;
    } else if (leftNumeric !== rightNumeric) {
      return leftNumeric ? -1 : 1;
    } else if (leftPart !== rightPart) {
      return leftPart > rightPart ? 1 : -1;
    }
  }
  return 0;
}

function normalizeChannel(raw) {
  return raw === 'beta' || raw === 'prerelease' || raw === 'nightly' ? 'beta' : 'stable';
}

function isUpdateAvailable(currentVersion, latestVersion, channel = 'stable') {
  const latest = parseSemver(latestVersion);
  if (!latest) return false;
  if (channel !== 'beta' && latest.prerelease.length > 0) return false;
  return compareVersions(latestVersion, currentVersion) > 0;
}

function normalizeDigest(input) {
  if (typeof input !== 'string') return null;
  const value = input.trim().toLowerCase().replace(/^sha(256|512)[:-]/, '');
  if (/^[0-9a-f]{64}$/.test(value) || /^[0-9a-f]{128}$/.test(value)) return value;
  return null;
}

function digestAlgorithm(expected) {
  return normalizeDigest(expected)?.length === 128 ? 'sha512' : 'sha256';
}

function sha256File(filePath) {
  return new Promise((resolvePromise, rejectPromise) => {
    const hash = crypto.createHash('sha256');
    const { createReadStream } = require('node:fs');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', rejectPromise);
    stream.on('end', () => resolvePromise(hash.digest('hex')));
  });
}

async function verifyDigest(filePath, expected) {
  const normalized = normalizeDigest(expected);
  if (!normalized) return { ok: true, skipped: true };
  const algorithm = digestAlgorithm(normalized);
  const actual = await new Promise((resolvePromise, rejectPromise) => {
    const hash = crypto.createHash(algorithm);
    const { createReadStream } = require('node:fs');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', rejectPromise);
    stream.on('end', () => resolvePromise(hash.digest('hex')));
  });
  return { ok: actual === normalized, algorithm, actual };
}

function parseYamlManifest(text) {
  const fields = {};
  const lines = String(text).split(/\r?\n/);
  for (const line of lines) {
    const match = /^\s*(version|path|url|sha512|sha256|releaseDate|publishedAt|notes|channel)\s*:\s*(.+?)\s*$/.exec(line);
    if (!match) continue;
    if (match[1] === 'url' && fields.url) continue;
    fields[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
  if (!fields.version) return null;
  return {
    version: fields.version.replace(/^v/, ''),
    url: fields.url || fields.path || '',
    sha512: fields.sha512,
    sha256: fields.sha256,
    notes: fields.notes,
    publishedAt: fields.publishedAt || fields.releaseDate,
    channel: fields.channel === 'beta' ? 'beta' : fields.channel === 'stable' ? 'stable' : undefined,
  };
}

function parseManifestText(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{')) {
    let data;
    try {
      data = JSON.parse(trimmed);
    } catch {
      return null;
    }
    const version = typeof data.version === 'string' ? data.version.replace(/^v/, '') : '';
    if (!version || !parseSemver(version)) return null;
    return {
      version,
      url: typeof data.url === 'string' ? data.url : typeof data.path === 'string' ? data.path : '',
      sha256: data.sha256,
      sha512: data.sha512,
      notes: typeof data.notes === 'string' ? data.notes : typeof data.releaseNotes === 'string' ? data.releaseNotes : undefined,
      publishedAt: typeof data.publishedAt === 'string' ? data.publishedAt : typeof data.releaseDate === 'string' ? data.releaseDate : undefined,
      channel: data.channel === 'beta' ? 'beta' : data.channel === 'stable' ? 'stable' : undefined,
    };
  }
  const parsed = parseYamlManifest(trimmed);
  if (!parsed) return null;
  return parsed;
}

function pickReleaseAsset(release, platform = process.platform) {
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const suffixByPlatform = platform === 'win32' ? ['.exe', '.msi'] : platform === 'darwin' ? ['.dmg', '.pkg', '.zip'] : ['.AppImage', '.deb', '.rpm'];
  for (const asset of assets) {
    const name = String(asset.name || '');
    if (MANIFEST_ASSET_NAMES.includes(name.toLowerCase())) {
      return { kind: 'manifest', asset };
    }
  }
  for (const suffix of suffixByPlatform) {
    const found = assets.find((asset) => String(asset.name || '').toLowerCase().endsWith(suffix.toLowerCase()));
    if (found) return { kind: 'installer', asset: found };
  }
  return null;
}

function resolveManifestUrl(manifestUrl, owner, repo, tag, manifest) {
  if (!manifest.url) return '';
  if (/^https?:\/\//i.test(manifest.url)) return manifest.url;
  if (manifest.url.startsWith('/')) return `https://github.com${manifest.url}`;
  return buildReleaseAssetUrl(owner, repo, tag, manifest.url);
}

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function requestText(url, options = {}) {
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const retries = options.retries ?? MAX_RETRIES;
  const redirects = options.redirects ?? MAX_REDIRECTS;
  const headers = {
    'User-Agent': options.userAgent || 'copilot-desktop-updater',
    Accept: 'application/vnd.github+json, application/json, text/plain, */*',
    ...(options.headers || {}),
  };
  return new Promise((resolvePromise, rejectPromise) => {
    if (!isHttpsUrl(url)) {
      rejectPromise(new Error(`Refusing non-HTTPS update URL: ${url}`));
      return;
    }
    const attempt = (remaining) => {
      const request = https.get(url, { headers }, (response) => {
        const status = response.statusCode || 0;
        if (status >= 300 && status < 400 && response.headers.location && redirects > 0) {
          response.resume();
          let next;
          try {
            next = new URL(response.headers.location, url).toString();
          } catch {
            rejectPromise(new Error(`Invalid redirect from ${url}`));
            return;
          }
          requestText(next, { ...options, redirects: redirects - 1 }).then(resolvePromise, rejectPromise);
          return;
        }
        if (status >= 500 && remaining > 0) {
          response.resume();
          setTimeout(() => attempt(remaining - 1), 400);
          return;
        }
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          if (status >= 200 && status < 300) {
            resolvePromise({ status, body, url });
          } else {
            const error = new Error(`HTTP ${status} for ${url}`);
            error.status = status;
            rejectPromise(error);
          }
        });
      });
      request.setTimeout(timeoutMs, () => {
        request.destroy(new Error(`Request timed out after ${timeoutMs}ms: ${url}`));
      });
      request.on('error', (error) => {
        if (remaining > 0) {
          setTimeout(() => attempt(remaining - 1), 400);
          return;
        }
        rejectPromise(error);
      });
    };
    attempt(retries);
  });
}

function downloadFile(url, destination, options = {}) {
  const timeoutMs = options.timeoutMs ?? DOWNLOAD_TIMEOUT_MS;
  const redirects = options.redirects ?? MAX_REDIRECTS;
  return new Promise((resolvePromise, rejectPromise) => {
    if (!isHttpsUrl(url)) {
      rejectPromise(new Error(`Refusing non-HTTPS download URL: ${url}`));
      return;
    }
    const request = https.get(url, { headers: { 'User-Agent': options.userAgent || 'copilot-desktop-updater' } }, (response) => {
      const status = response.statusCode || 0;
      if (status >= 300 && status < 400 && response.headers.location && redirects > 0) {
        response.resume();
        let next;
        try {
          next = new URL(response.headers.location, url).toString();
        } catch {
          rejectPromise(new Error(`Invalid redirect from ${url}`));
          return;
        }
        downloadFile(next, destination, { ...options, redirects: redirects - 1 }).then(resolvePromise, rejectPromise);
        return;
      }
      if (status < 200 || status >= 300) {
        response.resume();
        rejectPromise(new Error(`HTTP ${status} while downloading ${url}`));
        return;
      }
      const total = Number(response.headers['content-length'] || 0);
      let received = 0;
      const tempPath = `${destination}.part`;
      const file = createWriteStream(tempPath);
      response.on('data', (chunk) => {
        received += chunk.length;
        if (total > 0 && typeof options.onProgress === 'function') {
          options.onProgress(Math.min(100, Math.round((received / total) * 100)));
        }
      });
      response.pipe(file);
      file.on('finish', () => {
        file.close(() => {
          try {
            if (existsSync(destination)) unlinkSync(destination);
            renameSync(tempPath, destination);
            resolvePromise({ filePath: destination, bytes: received });
          } catch (error) {
            rejectPromise(error);
          }
        });
      });
      file.on('error', (error) => {
        try {
          if (existsSync(tempPath)) unlinkSync(tempPath);
        } catch {
          // temp cleanup is best effort
        }
        rejectPromise(error);
      });
    });
    request.setTimeout(timeoutMs, () => {
      request.destroy(new Error(`Download timed out after ${timeoutMs}ms: ${url}`));
    });
    request.on('error', rejectPromise);
  });
}

function createUpdater(options = {}) {
  const ownerRepo = resolveRepo(options);
  const owner = ownerRepo.owner;
  const repo = ownerRepo.repo;
  const platform = options.platform || process.platform;
  const apiBase = options.apiBase || GITHUB_API_BASE;
  const rawBase = options.rawBase || GITHUB_RAW_BASE;
  const getCurrentVersion = () => (typeof options.getCurrentVersion === 'function' ? options.getCurrentVersion() : options.currentVersion || '0.0.0');
  const loadPreferences = options.loadPreferences || (() => ({}));
  const savePreferences = options.savePreferences || (() => {});
  let preferences = { autoUpdate: true, channel: normalizeChannel(options.channel) };
  try {
    const stored = loadPreferences();
    if (stored && typeof stored === 'object') {
      preferences = {
        autoUpdate: stored.autoUpdate !== false,
        channel: normalizeChannel(stored.channel),
      };
    }
  } catch {
    // unreadable preferences fall back to defaults
  }
  const getChannel = () => normalizeChannel(preferences.channel);
  const getDownloadDir = () => (typeof options.getDownloadDir === 'function' ? options.getDownloadDir() : options.downloadDir || join(process.cwd(), 'updates'));
  const fetcher = options.requestText || requestText;
  const downloader = options.downloadFile || downloadFile;
  const runner = options.spawn || spawn;
  const quit = options.quit || (() => {});
  const log = options.log || (() => {});
  const autoCheckDelayMs = options.autoCheckDelayMs ?? 3000;
  let autoCheckTimer = null;

  let status = { state: 'idle', currentVersion: getCurrentVersion() };
  const listeners = new Set();

  function setPreferences(next = {}) {
    if (typeof next.autoUpdate === 'boolean') preferences.autoUpdate = next.autoUpdate;
    if (typeof next.channel === 'string') preferences.channel = normalizeChannel(next.channel);
    try {
      savePreferences({ ...preferences });
    } catch (error) {
      log(`could not persist update preferences: ${error instanceof Error ? error.message : String(error)}`);
    }
    return { ...preferences };
  }

  function getPreferences() {
    return { ...preferences };
  }

  function emit(next) {
    status = { ...status, ...next };
    for (const listener of listeners) {
      try {
        listener(status);
      } catch {
        // listener errors must not break the updater
      }
    }
    return status;
  }

  function transition(nextState, patch = {}) {
    const from = status.state;
    if (!TRANSITIONS[from]?.includes(nextState) && from !== nextState) {
      log(`ignoring transition ${from} -> ${nextState}`);
    }
    return emit({ ...patch, state: nextState });
  }

  function onStatus(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  async function fetchReleaseManifest() {
    const releaseUrl = buildLatestReleaseApiUrl(owner, repo, apiBase);
    let release;
    try {
      const response = await fetcher(releaseUrl, { timeoutMs: options.timeoutMs });
      release = JSON.parse(response.body);
    } catch (error) {
      if (error && error.status === 404) return null;
      throw error;
    }
    if (!release || release.draft || !release.tag_name) return null;
    const tag = String(release.tag_name);
    const version = tag.replace(/^v/, '');
    const isPrerelease = Boolean(release.prerelease);
    const picked = pickReleaseAsset(release, platform);
    if (picked && picked.kind === 'manifest' && picked.asset.browser_download_url) {
      const manifestResponse = await fetcher(picked.asset.browser_download_url, { timeoutMs: options.timeoutMs });
      const manifest = parseManifestText(manifestResponse.body);
      if (manifest) {
        return {
          ...manifest,
          version: manifest.version || version,
          url: resolveManifestUrl(manifest.url, owner, repo, tag, manifest),
          notes: manifest.notes ?? release.body ?? undefined,
          publishedAt: manifest.publishedAt ?? release.published_at ?? undefined,
          releaseUrl: release.html_url,
          prerelease: isPrerelease,
          tag,
        };
      }
    }
    if (picked && picked.kind === 'installer' && picked.asset.browser_download_url) {
      return {
        version,
        url: picked.asset.browser_download_url,
        notes: release.body ?? undefined,
        publishedAt: release.published_at ?? undefined,
        releaseUrl: release.html_url,
        prerelease: isPrerelease,
        tag,
      };
    }
    return null;
  }

  async function fetchRawManifest() {
    for (const url of buildRawManifestUrls(owner, repo, rawBase)) {
      try {
        const response = await fetcher(url, { timeoutMs: options.timeoutMs });
        const manifest = parseManifestText(response.body);
        if (manifest) {
          return {
            ...manifest,
            version: manifest.version,
            url: resolveManifestUrl(manifest.url, owner, repo, `v${manifest.version}`, manifest),
            releaseUrl: `https://github.com/${owner}/${repo}/releases/tag/v${manifest.version}`,
          };
        }
      } catch (error) {
        if (error && error.status === 404) continue;
        log(`raw manifest failed: ${url} (${error instanceof Error ? error.message : String(error)})`);
      }
    }
    return null;
  }

  async function check(options = {}) {
    const currentVersion = getCurrentVersion();
    const channel = options && typeof options.channel === 'string' ? normalizeChannel(options.channel) : getChannel();
    transition('checking', { currentVersion, channel, error: undefined, message: undefined, checkedAt: new Date().toISOString() });
    try {
      let manifest = await fetchReleaseManifest();
      if (!manifest) manifest = await fetchRawManifest();
      if (!manifest) {
        return transition('not-available', { currentVersion, channel, latestVersion: undefined, manifest: undefined, message: `No update manifest found in ${owner}/${repo}` });
      }
      const manifestChannel = manifest.channel || (manifest.prerelease ? 'beta' : 'stable');
      if (channel === 'stable' && manifestChannel === 'beta') {
        return transition('not-available', { currentVersion, channel, latestVersion: manifest.version, manifest, message: 'Latest build is on the beta channel' });
      }
      if (!isUpdateAvailable(currentVersion, manifest.version, channel)) {
        return transition('not-available', { currentVersion, channel, latestVersion: manifest.version, manifest, message: 'You are on the latest version' });
      }
      return transition('available', { currentVersion, channel, latestVersion: manifest.version, manifest, error: undefined });
    } catch (error) {
      return transition('error', { currentVersion, channel, error: error instanceof Error ? error.message : String(error) });
    }
  }

  async function download() {
    if (status.state !== 'available' && status.state !== 'error' && status.state !== 'downloaded') {
      return emit({ state: 'error', error: 'No update is available to download' });
    }
    const manifest = status.manifest;
    if (!manifest || !manifest.url) {
      return transition('error', { error: 'Update manifest has no download URL' });
    }
    if (!isHttpsUrl(manifest.url)) {
      return transition('error', { error: `Update URL must use HTTPS: ${manifest.url}` });
    }
    const dir = getDownloadDir();
    mkdirSync(dir, { recursive: true });
    const fileName = basename(new URL(manifest.url).pathname) || `copilot-${manifest.version}`;
    const destination = join(dir, manifest.version, fileName);
    mkdirSync(join(dir, manifest.version), { recursive: true });
    transition('downloading', { progress: 0, error: undefined });
    try {
      const result = await downloader(manifest.url, destination, {
        timeoutMs: options.downloadTimeoutMs,
        onProgress: (progress) => emit({ state: 'downloading', progress }),
      });
      const expected = manifest.sha256 || manifest.sha512;
      if (expected) {
        const verdict = await verifyDigest(result.filePath, expected);
        if (!verdict.ok) {
          try {
            unlinkSync(result.filePath);
          } catch {
            // failed checksum file removal is best effort
          }
          return transition('error', { error: 'Downloaded update failed checksum verification', filePath: undefined });
        }
      }
      return transition('downloaded', { filePath: result.filePath, progress: 100 });
    } catch (error) {
      return transition('error', { error: error instanceof Error ? error.message : String(error) });
    }
  }

  async function install() {
    if (status.state !== 'downloaded' || !status.filePath) {
      return emit({ state: 'error', error: 'No downloaded update to install' });
    }
    const filePath = status.filePath;
    const lower = filePath.toLowerCase();
    transition('installing');
    try {
      if (platform === 'win32') {
        if (!lower.endsWith('.exe') && !lower.endsWith('.msi')) {
          return transition('error', { error: `Unsupported Windows installer: ${basename(filePath)}` });
        }
        const args = lower.endsWith('.msi') ? ['/i', filePath, '/passive'] : ['/S', '--updated'];
        const command = lower.endsWith('.msi') ? 'msiexec' : filePath;
        const child = runner(command, args, { detached: true, stdio: 'ignore', windowsHide: false });
        if (child && typeof child.unref === 'function') child.unref();
        setTimeout(() => quit(), 150);
        return emit({ state: 'installing', message: 'Installer launched' });
      }
      if (platform === 'darwin') {
        if (!lower.endsWith('.dmg') && !lower.endsWith('.pkg') && !lower.endsWith('.zip')) {
          return transition('error', { error: `Unsupported macOS installer: ${basename(filePath)}` });
        }
        const child = runner('open', [filePath], { detached: true, stdio: 'ignore' });
        if (child && typeof child.unref === 'function') child.unref();
        return emit({ state: 'installing', message: 'Installer opened' });
      }
      if (lower.endsWith('.appimage')) {
        const child = runner(filePath, [], { detached: true, stdio: 'ignore' });
        if (child && typeof child.unref === 'function') child.unref();
        setTimeout(() => quit(), 150);
        return emit({ state: 'installing', message: 'AppImage launched' });
      }
      if (lower.endsWith('.deb') || lower.endsWith('.rpm')) {
        const child = runner('xdg-open', [filePath], { detached: true, stdio: 'ignore' });
        if (child && typeof child.unref === 'function') child.unref();
        return emit({ state: 'installing', message: 'Package installer opened' });
      }
      return transition('error', { error: `Unsupported Linux installer: ${basename(filePath)}` });
    } catch (error) {
      return transition('error', { error: error instanceof Error ? error.message : String(error) });
    }
  }

  function startAutoCheck(delayMs = autoCheckDelayMs) {
    if (autoCheckTimer) clearTimeout(autoCheckTimer);
    autoCheckTimer = setTimeout(() => {
      autoCheckTimer = null;
      if (preferences.autoUpdate === false) return;
      if (status.state !== 'idle' && status.state !== 'not-available') return;
      check()
        .then((result) => {
          if (result && result.state === 'error') log(`auto check failed: ${result.error}`);
        })
        .catch((error) => log(`auto check failed: ${error instanceof Error ? error.message : String(error)}`));
    }, delayMs);
    if (autoCheckTimer && typeof autoCheckTimer.unref === 'function') autoCheckTimer.unref();
    return autoCheckTimer;
  }

  return {
    owner,
    repo,
    getStatus: () => status,
    onStatus,
    check,
    download,
    install,
    setPreferences,
    getChannel,
    getPreferences,
    startAutoCheck,
    reset: () => emit({ state: 'idle', error: undefined, progress: undefined }),
  };
}

function registerUpdateIpc(ipcMain, updater) {
  const broadcast = (status) => {
    for (const window of require('electron').BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) window.webContents.send('copilot:update-status', status);
    }
  };
  updater.onStatus(broadcast);
  ipcMain.handle('copilot:update-check', (_event, options) => updater.check(options && typeof options === 'object' ? options : {}));
  ipcMain.handle('copilot:update-download', () => updater.download());
  ipcMain.handle('copilot:update-install', () => updater.install());
  ipcMain.handle('copilot:update-status', () => updater.getStatus());
  ipcMain.handle('copilot:update-preferences', (_event, next) => {
    if (next && typeof next === 'object') updater.setPreferences(next);
    return updater.getPreferences();
  });
  return broadcast;
}

module.exports = {
  DEFAULT_OWNER,
  DEFAULT_REPO,
  buildLatestReleaseApiUrl,
  buildReleasesApiUrl,
  buildReleaseAssetUrl,
  buildRawManifestUrls,
  parseSemver,
  compareVersions,
  normalizeChannel,
  isUpdateAvailable,
  normalizeDigest,
  digestAlgorithm,
  sha256File,
  verifyDigest,
  parseManifestText,
  pickReleaseAsset,
  resolveManifestUrl,
  requestText,
  downloadFile,
  createUpdater,
  registerUpdateIpc,
};
