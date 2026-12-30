import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_UPDATE_REPO,
  UPDATE_CHANNELS,
  UPDATE_IPC,
  UPDATE_REPOSITORY,
  buildLatestReleaseApiUrl,
  buildRawManifestUrls,
  buildReleaseAssetUrl,
  buildReleasesApiUrl,
  canTransition,
  compareVersions,
  digestsMatch,
  isUpdateAvailable,
  normalizeDigest,
  resolveUpdateChannel,
  updateStatusText,
  type UpdateStatus,
} from '@shared/domain/updates';
import { coerceSettingValue } from '@shared/domain/settings';

const require = createRequire(import.meta.url);
const ROOT = fileURLToPath(new URL('../', import.meta.url));

function read(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n');
}

const updater = require('../desktop/updater.cjs') as Record<string, any>;

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'r17-update-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  }
});

describe('update source constants and URLs', () => {
  it('defaults to the GitHub release repository', () => {
    expect(UPDATE_REPOSITORY).toEqual({ owner: 'boxiaolanya2008', repo: 'github-app-opensoure' });
    expect(DEFAULT_UPDATE_REPO).toBe('boxiaolanya2008/github-app-opensoure');
    expect(UPDATE_CHANNELS).toEqual(['stable', 'beta']);
    expect(updater.DEFAULT_OWNER).toBe('boxiaolanya2008');
    expect(updater.DEFAULT_REPO).toBe('github-app-opensoure');
  });

  it('builds GitHub release API, asset and raw manifest URLs', () => {
    expect(buildLatestReleaseApiUrl('boxiaolanya2008', 'github-app-opensoure')).toBe(
      'https://api.github.com/repos/boxiaolanya2008/github-app-opensoure/releases/latest',
    );
    expect(buildReleasesApiUrl('boxiaolanya2008', 'github-app-opensoure')).toBe(
      'https://api.github.com/repos/boxiaolanya2008/github-app-opensoure/releases?per_page=20',
    );
    expect(buildReleaseAssetUrl('boxiaolanya2008', 'github-app-opensoure', 'v3.9.0', 'latest.yml')).toBe(
      'https://github.com/boxiaolanya2008/github-app-opensoure/releases/download/v3.9.0/latest.yml',
    );
    expect(buildRawManifestUrls('boxiaolanya2008', 'github-app-opensoure')).toEqual([
      'https://raw.githubusercontent.com/boxiaolanya2008/github-app-opensoure/HEAD/update.json',
      'https://raw.githubusercontent.com/boxiaolanya2008/github-app-opensoure/main/update.json',
      'https://raw.githubusercontent.com/boxiaolanya2008/github-app-opensoure/master/update.json',
    ]);
    expect(updater.buildLatestReleaseApiUrl('a', 'b')).toBe(buildLatestReleaseApiUrl('a', 'b'));
    expect(updater.buildRawManifestUrls('a', 'b')).toEqual(buildRawManifestUrls('a', 'b'));
  });

  it('resolves relative manifest URLs against the release asset URL', () => {
    expect(updater.resolveManifestUrl('x', 'o', 'r', 'v1.2.3', { url: 'Copilot-Setup.exe' })).toBe(
      'https://github.com/o/r/releases/download/v1.2.3/Copilot-Setup.exe',
    );
    expect(updater.resolveManifestUrl('x', 'o', 'r', 'v1.2.3', { url: 'https://cdn.example.com/app.exe' })).toBe(
      'https://cdn.example.com/app.exe',
    );
  });

  it('parses JSON and YAML manifests', () => {
    const json = updater.parseManifestText(
      JSON.stringify({ version: 'v3.9.0', url: 'https://example.com/app.exe', sha256: 'a'.repeat(64), notes: 'Notes', publishedAt: '2026-01-01' }),
    );
    expect(json).toMatchObject({ version: '3.9.0', url: 'https://example.com/app.exe', notes: 'Notes' });
    const yaml = updater.parseManifestText(
      ['version: 3.9.0', 'path: Copilot-Setup.exe', 'sha512: ' + 'b'.repeat(128), 'releaseDate: 2026-01-01', 'notes: Fixes'].join('\n'),
    );
    expect(yaml).toMatchObject({ version: '3.9.0', url: 'Copilot-Setup.exe', sha512: 'b'.repeat(128), notes: 'Fixes' });
    expect(updater.parseManifestText('not a manifest')).toBeNull();
  });
});

describe('semver comparison and availability', () => {
  it('compares versions including prereleases', () => {
    expect(compareVersions('3.9.0', '3.8.0')).toBe(1);
    expect(compareVersions('3.8.0', '3.8.0')).toBe(0);
    expect(compareVersions('3.8.0', '3.8.1')).toBe(-1);
    expect(compareVersions('v3.9.0', '3.8.9')).toBe(1);
    expect(compareVersions('3.9.0-beta.1', '3.9.0')).toBe(-1);
    expect(compareVersions('3.9.0-beta.2', '3.9.0-beta.1')).toBe(1);
    expect(compareVersions('3.9.0-alpha', '3.9.0-beta')).toBe(-1);
    expect(updater.compareVersions('3.9.0', '3.8.0')).toBe(1);
  });

  it('only reports an update when the latest version is higher', () => {
    expect(isUpdateAvailable('3.8.0', '3.9.0')).toBe(true);
    expect(isUpdateAvailable('3.9.0', '3.9.0')).toBe(false);
    expect(isUpdateAvailable('3.9.0', '3.8.0')).toBe(false);
    expect(isUpdateAvailable('3.9.0', 'garbage')).toBe(false);
    expect(updater.isUpdateAvailable('3.8.0', '3.9.0', 'stable')).toBe(true);
  });

  it('hides prerelease builds from the stable channel', () => {
    expect(isUpdateAvailable('3.8.0', '3.9.0-beta.1', 'stable')).toBe(false);
    expect(isUpdateAvailable('3.8.0', '3.9.0-beta.1', 'beta')).toBe(true);
    expect(updater.isUpdateAvailable('3.8.0', '3.9.0-beta.1', 'stable')).toBe(false);
    expect(updater.isUpdateAvailable('3.8.0', '3.9.0-beta.1', 'beta')).toBe(true);
  });

  it('maps persisted channel settings to stable or beta', () => {
    expect(resolveUpdateChannel('stable')).toBe('stable');
    expect(resolveUpdateChannel('prerelease')).toBe('beta');
    expect(resolveUpdateChannel('nightly')).toBe('beta');
    expect(resolveUpdateChannel(undefined)).toBe('stable');
  });
});

describe('update state machine and status text', () => {
  it('allows only valid transitions', () => {
    expect(canTransition('idle', 'checking')).toBe(true);
    expect(canTransition('checking', 'available')).toBe(true);
    expect(canTransition('checking', 'not-available')).toBe(true);
    expect(canTransition('available', 'downloading')).toBe(true);
    expect(canTransition('downloading', 'downloaded')).toBe(true);
    expect(canTransition('downloaded', 'installing')).toBe(true);
    expect(canTransition('idle', 'installing')).toBe(false);
    expect(canTransition('not-available', 'downloading')).toBe(false);
  });

  it('renders status copy for every state', () => {
    const base = { currentVersion: '3.8.0' };
    expect(updateStatusText({ ...base, state: 'checking' })).toBe('Checking for updates…');
    expect(updateStatusText({ ...base, state: 'available', latestVersion: '3.9.0' })).toBe('Update available v3.9.0');
    expect(updateStatusText({ ...base, state: 'not-available' })).toBe("You're up to date");
    expect(updateStatusText({ ...base, state: 'downloading' })).toBe('Downloading…');
    expect(updateStatusText({ ...base, state: 'downloading', progress: 42 })).toBe('Downloading… 42%');
    expect(updateStatusText({ ...base, state: 'downloaded' })).toBe('Restart to install');
    expect(updateStatusText({ ...base, state: 'error', error: 'offline' })).toBe('Update failed');
  });
});

describe('sha256 verification', () => {
  it('normalizes sha256/sha512 digests and compares them', () => {
    const digest = 'c'.repeat(64);
    expect(normalizeDigest(digest)).toBe(digest);
    expect(normalizeDigest(`sha256:${digest}`)).toBe(digest);
    expect(normalizeDigest('not-a-digest')).toBeNull();
    expect(digestsMatch(digest, digest)).toBe(true);
    expect(digestsMatch(digest, 'd'.repeat(64))).toBe(false);
    expect(updater.digestAlgorithm('b'.repeat(128))).toBe('sha512');
  });

  it('verifies a downloaded file against its expected digest', async () => {
    const dir = makeTempDir();
    const file = join(dir, 'installer.exe');
    writeFileSync(file, 'copilot-update-payload');
    const digest = createHash('sha256').update('copilot-update-payload').digest('hex');
    await expect(updater.verifyDigest(file, digest)).resolves.toMatchObject({ ok: true });
    await expect(updater.verifyDigest(file, '0'.repeat(64))).resolves.toMatchObject({ ok: false });
    await expect(updater.verifyDigest(file, undefined)).resolves.toMatchObject({ ok: true, skipped: true });
  });
});

describe('updater controller state machine', () => {
  const manifest = { version: '3.9.0', url: 'https://github.com/o/r/releases/download/v3.9.0/app.exe', notes: 'New' };

  it('checks via the GitHub release API and reports an available update', async () => {
    const requested: string[] = [];
    const controller = updater.createUpdater({
      currentVersion: '3.8.0',
      requestText: async (url: string) => {
        requested.push(url);
        return {
          status: 200,
          body: JSON.stringify({
            tag_name: 'v3.9.0',
            body: 'New',
            html_url: 'https://github.com/o/r/releases/tag/v3.9.0',
            assets: [{ name: 'app.exe', browser_download_url: manifest.url }],
          }),
        };
      },
    });
    const states: string[] = [];
    controller.onStatus((status: UpdateStatus) => states.push(status.state));
    const result = await controller.check();
    expect(requested[0]).toBe('https://api.github.com/repos/boxiaolanya2008/github-app-opensoure/releases/latest');
    expect(result.state).toBe('available');
    expect(result.latestVersion).toBe('3.9.0');
    expect(result.manifest.notes).toBe('New');
    expect(states).toEqual(['checking', 'available']);
  });

  it('reports up to date when the latest release is not newer', async () => {
    const controller = updater.createUpdater({
      currentVersion: '3.9.0',
      requestText: async () => ({
        status: 200,
        body: JSON.stringify({ tag_name: 'v3.9.0', assets: [{ name: 'app.exe', browser_download_url: manifest.url }] }),
      }),
    });
    const result = await controller.check();
    expect(result.state).toBe('not-available');
  });

  it('falls back to raw update.json when no release exists', async () => {
    const requested: string[] = [];
    const controller = updater.createUpdater({
      currentVersion: '3.8.0',
      requestText: async (url: string) => {
        requested.push(url);
        if (url.includes('api.github.com')) {
          const error: any = new Error('HTTP 404');
          error.status = 404;
          throw error;
        }
        if (url.includes('/HEAD/')) {
          return { status: 200, body: JSON.stringify(manifest) };
        }
        throw Object.assign(new Error('HTTP 404'), { status: 404 });
      },
    });
    const result = await controller.check();
    expect(result.state).toBe('available');
    expect(requested.some((url) => url.includes('raw.githubusercontent.com') && url.endsWith('/HEAD/update.json'))).toBe(true);
  });

  it('transitions to error with a message on network failure', async () => {
    const controller = updater.createUpdater({
      currentVersion: '3.8.0',
      requestText: async () => {
        throw new Error('getaddrinfo ENOTFOUND api.github.com');
      },
    });
    const result = await controller.check();
    expect(result.state).toBe('error');
    expect(result.error).toContain('ENOTFOUND');
  });

  function releaseWithManifest(manifestBody: Record<string, unknown>) {
    return async (url: string) => {
      if (url.endsWith('/update.json')) {
        return { status: 200, body: JSON.stringify(manifestBody) };
      }
      return {
        status: 200,
        body: JSON.stringify({
          tag_name: 'v3.9.0',
          assets: [
            { name: 'update.json', browser_download_url: 'https://github.com/o/r/releases/download/v3.9.0/update.json' },
          ],
        }),
      };
    };
  }

  it('downloads, verifies sha256 and installs the downloaded installer', async () => {
    const dir = makeTempDir();
    const payload = Buffer.from('installer-bytes');
    const sha = createHash('sha256').update(payload).digest('hex');
    const spawned: Array<{ command: string; args: string[] }> = [];
    let quitCalled = false;
    const controller = updater.createUpdater({
      currentVersion: '3.8.0',
      platform: 'win32',
      downloadDir: dir,
      requestText: releaseWithManifest({ version: '3.9.0', url: 'https://github.com/o/r/releases/download/v3.9.0/app.exe', sha256: sha }),
      downloadFile: async (_url: string, destination: string) => {
        writeFileSync(destination, payload);
        return { filePath: destination, bytes: payload.length };
      },
      spawn: (command: string, args: string[]) => {
        spawned.push({ command, args });
        return { unref: () => {} };
      },
      quit: () => {
        quitCalled = true;
      },
    });
    const checked = await controller.check();
    expect(checked.state).toBe('available');
    expect(checked.manifest.sha256).toBe(sha);
    const downloadResult = await controller.download();
    expect(downloadResult.state).toBe('downloaded');
    expect(downloadResult.filePath).toBe(join(dir, '3.9.0', 'app.exe'));
    const installResult = await controller.install();
    expect(installResult.state).toBe('installing');
    expect(spawned[0].command).toBe(downloadResult.filePath);
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 220));
    expect(quitCalled).toBe(true);
  });

  it('rejects a download whose sha256 does not match', async () => {
    const dir = makeTempDir();
    const controller = updater.createUpdater({
      currentVersion: '3.8.0',
      downloadDir: dir,
      requestText: releaseWithManifest({
        version: '3.9.0',
        url: 'https://github.com/o/r/releases/download/v3.9.0/app.exe',
        sha256: '0'.repeat(64),
      }),
      downloadFile: async (_url: string, destination: string) => {
        writeFileSync(destination, 'tampered');
        return { filePath: destination, bytes: 8 };
      },
    });
    await controller.check();
    const result = await controller.download();
    expect(result.state).toBe('error');
    expect(result.error).toContain('checksum');
    expect(existsSync(join(dir, '3.9.0', 'app.exe'))).toBe(false);
  });

  it('refuses non-HTTPS update URLs', async () => {
    const controller = updater.createUpdater({
      currentVersion: '3.8.0',
      requestText: releaseWithManifest({ version: '3.9.0', url: 'http://insecure.example.com/app.exe' }),
    });
    await controller.check();
    const result = await controller.download();
    expect(result.state).toBe('error');
    expect(result.error).toContain('HTTPS');
  });

  it('honours the channel passed to check and the saved channel preference', async () => {
    const prerelease = { version: '3.10.0-beta.1', url: 'https://github.com/o/r/releases/download/v3.10.0-beta.1/app.exe' };
    const controller = updater.createUpdater({
      currentVersion: '3.8.0',
      requestText: releaseWithManifest(prerelease),
    });
    const stableResult = await controller.check({ channel: 'stable' });
    expect(stableResult.state).toBe('not-available');
    expect(stableResult.channel).toBe('stable');
    controller.reset();
    const betaResult = await controller.check({ channel: 'beta' });
    expect(betaResult.state).toBe('available');
    expect(betaResult.channel).toBe('beta');
    controller.reset();
    const prereleaseSetting = await controller.check({ channel: 'prerelease' });
    expect(prereleaseSetting.state).toBe('available');

    const saved = updater.createUpdater({
      currentVersion: '3.8.0',
      loadPreferences: () => ({ autoUpdate: true, channel: 'prerelease' }),
      requestText: releaseWithManifest(prerelease),
    });
    expect(saved.getChannel()).toBe('beta');
    expect((await saved.check()).state).toBe('available');
  });

  it('persists preferences and skips the startup check when autoUpdate is off', async () => {
    let stored: Record<string, unknown> = {};
    let requests = 0;
    const controller = updater.createUpdater({
      currentVersion: '3.8.0',
      loadPreferences: () => stored,
      savePreferences: (next: Record<string, unknown>) => {
        stored = next;
      },
      autoCheckDelayMs: 5,
      requestText: async () => {
        requests += 1;
        return {
          status: 200,
          body: JSON.stringify({ tag_name: 'v3.8.0', assets: [{ name: 'app.exe', browser_download_url: 'https://github.com/o/r/releases/download/v3.8.0/app.exe' }] }),
        };
      },
    });
    expect(controller.setPreferences({ autoUpdate: false, channel: 'prerelease' })).toEqual({ autoUpdate: false, channel: 'beta' });
    expect(stored).toEqual({ autoUpdate: false, channel: 'beta' });
    controller.startAutoCheck();
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 30));
    expect(requests).toBe(0);

    controller.setPreferences({ autoUpdate: true });
    controller.startAutoCheck();
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 40));
    expect(requests).toBe(1);
    expect(controller.getStatus().state).toBe('not-available');
  });
});

describe('desktop main and preload wiring', () => {
  it('registers update IPC channels in the main process', () => {
    const main = read('desktop/main.cjs');
    expect(main).toContain("require('./updater.cjs')");
    expect(main).toContain('registerUpdateIpc(ipcMain, createUpdateController())');
    expect(main).toContain("ipcMain.handle('copilot:app-version'");
    expect(main).toContain("getDownloadDir: () => join(app.getPath('userData'), 'updates')");
    expect(UPDATE_IPC.check).toBe('copilot:update-check');
    expect(UPDATE_IPC.download).toBe('copilot:update-download');
    expect(UPDATE_IPC.install).toBe('copilot:update-install');
    expect(UPDATE_IPC.status).toBe('copilot:update-status');
  });

  it('exposes the update API through copilotDesktop in preload', () => {
    const preload = read('desktop/preload.cjs');
    for (const name of [
      'checkForUpdates',
      'downloadUpdate',
      'installUpdate',
      'getUpdateStatus',
      'getAppVersion',
      'onUpdateStatus',
      'offUpdateStatus',
    ]) {
      expect(preload, `preload must expose ${name}`).toContain(name);
    }
    expect(preload).toContain("ipcRenderer.invoke('copilot:update-check'");
    expect(preload).toContain("ipcRenderer.invoke('copilot:update-download')");
    expect(preload).toContain("ipcRenderer.invoke('copilot:update-install')");
    expect(preload).toContain("ipcRenderer.invoke('copilot:update-preferences'");
    expect(preload).toContain("ipcRenderer.on('copilot:update-status'");
    expect(preload).toContain('setUpdatePreferences');
  });

  it('exposes reveal-item and open-path bridge for workspace/session menus', () => {
    const main = read('desktop/main.cjs');
    const preload = read('desktop/preload.cjs');
    expect(main).toContain("ipcMain.handle('copilot:reveal-item'");
    expect(main).toContain('shell.showItemInFolder(targetPath)');
    expect(main).toContain("ipcMain.handle('copilot:open-path'");
    expect(main).toContain('shell.openPath(targetPath)');
    expect(main).toContain("typeof targetPath !== 'string' || targetPath.trim().length === 0");
    expect(preload).toContain('function revealItem(targetPath)');
    expect(preload).toContain("ipcRenderer.invoke('copilot:reveal-item', targetPath)");
    expect(preload).toContain('function openPath(targetPath)');
    expect(preload).toContain("ipcRenderer.invoke('copilot:open-path', targetPath)");
    const exposed = preload.slice(preload.indexOf('contextBridge.exposeInMainWorld'), preload.indexOf('__COPILOT_DESKTOP_SIM__'));
    expect(exposed).toContain('revealItem,');
    expect(exposed).toContain('openPath,');
  });

  it('passes the channel and autoUpdate preferences through IPC and starts a startup check', () => {
    const main = read('desktop/main.cjs');
    const updaterSource = read('desktop/updater.cjs');
    expect(main).toContain('loadPreferences: loadUpdatePreferences');
    expect(main).toContain('savePreferences: saveUpdatePreferences');
    expect(main).toContain('startAutoCheck()');
    expect(updaterSource).toContain("ipcMain.handle('copilot:update-check', (_event, options) => updater.check(options && typeof options === 'object' ? options : {}))");
    expect(updaterSource).toContain("ipcMain.handle('copilot:update-preferences'");
  });
});

describe('Updates settings view', () => {
  const view = read('frontend/src/features/settings/views/ProductUpdatesView.tsx');
  const settingsPage = read('frontend/src/pages/SettingsPage.tsx');
  const settingsDomain = read('shared/src/domain/settings.ts');

  it('is registered as an Updates settings tab', () => {
    expect(settingsPage).toContain("import { ProductUpdatesView } from '@/features/settings/views/ProductUpdatesView'");
    expect(settingsPage).toContain("case 'updates':");
    expect(settingsPage).toContain('return <ProductUpdatesView />;');
    expect(settingsDomain).toMatch(/tab: 'updates', label: 'Updates'/);
  });

  it('shows version, status copy and update actions', () => {
    expect(view).toContain('data-testid="product-updates-view"');
    expect(view).toContain('Check for updates');
    expect(view).toContain('Download');
    expect(view).toContain('Restart to install');
    expect(view).toContain('Retry');
    expect(view).toContain('View release notes');
    expect(view).toContain('checkForUpdates');
    expect(view).toContain('downloadUpdate');
    expect(view).toContain('installUpdate');
    expect(view).toContain('onUpdateStatus');
    expect(view).toContain("updates.autoUpdate");
    expect(view).toContain("updates.channel");
    expect(view).toContain('Automatic updates are only available in the desktop app.');
  });

  it('derives status copy from the shared domain helper', () => {
    const bridge = read('frontend/src/features/productUpdates/updateBridge.ts');
    expect(bridge).toContain("from '@shared/domain/updates'");
    expect(bridge).toContain('updateStatusText');
    expect(bridge).toContain('window as UpdateBridgeWindow).copilotDesktop');
  });

  it('offers only channel values accepted by the settings schema', () => {
    const bridge = read('frontend/src/features/productUpdates/updateBridge.ts');
    const values = [...bridge.matchAll(/\{ value: '(stable|prerelease|beta)', label:/g)].map((match) => match[1]);
    expect(values).toEqual(['stable', 'prerelease']);
    for (const value of values) {
      expect(coerceSettingValue('updates.channel', value).ok, `updates.channel must accept ${value}`).toBe(true);
    }
    expect(coerceSettingValue('updates.channel', 'beta').ok).toBe(false);
    expect(view).toContain('setUpdatePreferences');
    expect(view).toContain('checkForUpdates({ channel, autoUpdate })');
    expect(view).toContain('changeAutoUpdate');
    expect(view).toContain('changeChannel');
  });
});
