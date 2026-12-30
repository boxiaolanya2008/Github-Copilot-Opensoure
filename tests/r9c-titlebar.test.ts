import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

function readSource(...segments: string[]): string {
  return readFileSync(join(ROOT, ...segments), 'utf8').replace(/\r\n/g, '\n');
}

const mainSource = readSource('desktop', 'main.cjs');
const preloadSource = readSource('desktop', 'preload.cjs');
const windowFeatureSource = readSource('frontend', 'src', 'features', 'window', 'index.tsx');
const appShellSource = readSource('frontend', 'src', 'shell', 'AppShell.tsx');
const sidebarHeaderSource = readSource('frontend', 'src', 'shell', 'SidebarHeaderBar.tsx');
const workspaceHeaderSource = readSource('frontend', 'src', 'shell', 'WorkspaceHeader.tsx');

function blockAfter(source: string, marker: string): string {
  const start = source.indexOf(marker);
  expect(start, `missing marker ${marker}`).toBeGreaterThanOrEqual(0);
  return source.slice(start);
}

describe('R9-C-02 desktop titlebar maximize IPC', () => {
  it('toggles maximize/restore in the main process', () => {
    const handler = blockAfter(mainSource, "ipcMain.on('copilot:window-toggle-maximize'");
    expect(handler).toMatch(/isMaximized\s*\(\s*\)/);
    expect(handler).toMatch(/unmaximize\s*\(\s*\)/);
    expect(handler).toMatch(/maximize\s*\(\s*\)/);
  });

  it('does not unmaximize on mousedown drag so dblclick can restore a maximized window', () => {
    const start = mainSource.indexOf("ipcMain.on('copilot:window-drag'");
    const end = mainSource.indexOf("ipcMain.on('copilot:window-toggle-maximize'");
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const dragHandler = mainSource.slice(start, end);
    expect(dragHandler).toContain('isMaximized()');
    expect(dragHandler).not.toContain('unmaximize()');
    expect(dragHandler).toMatch(/startDragging/);
  });

  it('keeps the Windows hidden titlebar overlay and macOS hiddenInset native chrome', () => {
    expect(mainSource).toMatch(/titleBarStyle:\s*'hidden'/);
    expect(mainSource).toMatch(/titleBarOverlay/);
    expect(mainSource).toMatch(/titleBarStyle:\s*'hiddenInset'/);
  });
});

describe('R9-C-02 preload bridge', () => {
  it('exposes toggleMaximize through contextBridge and sends the IPC channel', () => {
    expect(preloadSource).toMatch(/ipcRenderer\.send\(\s*'copilot:window-toggle-maximize'\s*\)/);
    expect(preloadSource).toMatch(/toggleMaximize/);
    const exposed = preloadSource.slice(preloadSource.indexOf('exposeInMainWorld'));
    expect(exposed).toContain('toggleMaximize');
    expect(exposed).toContain('startDragging');
  });

  it('registers native drag regions only on Windows and excludes interactive elements', () => {
    expect(preloadSource).toContain('-webkit-app-region:drag');
    expect(preloadSource).toContain('-webkit-app-region:no-drag');
    expect(preloadSource).toMatch(/process\.platform\s*!==\s*'win32'/);
    const css = preloadSource.slice(preloadSource.indexOf('TITLEBAR_DRAG_CSS'), preloadSource.indexOf('function installNativeTitlebarRegions'));
    for (const selector of ['[data-tauri-drag-region="false"]', 'button', 'input', 'textarea', 'select', 'a', '[role="button"]', '[contenteditable="true"]']) {
      expect(css).toContain(selector);
    }
  });

  it('skips the drag IPC on the second mousedown of a double click', () => {
    const handler = preloadSource.slice(preloadSource.indexOf("window.addEventListener(\n  'mousedown'"));
    expect(handler).toMatch(/event\.detail\s*>=\s*2/);
    expect(handler).toContain("'copilot:window-drag'");
  });
});

describe('R9-C-02 frontend dblclick handling', () => {
  it('installs a window-level dblclick handler in features/window', () => {
    expect(windowFeatureSource).toMatch(/export function useCustomTitlebarDoubleClick/);
    expect(windowFeatureSource).toMatch(/window\.addEventListener\(\s*'dblclick'/);
    expect(windowFeatureSource).toMatch(/window\.removeEventListener\(\s*'dblclick'/);
    expect(windowFeatureSource).toContain("closest('[data-tauri-drag-region]')");
  });

  it('toggles maximize via the preload bridge or the desktop window handle', () => {
    expect(windowFeatureSource).toMatch(/copilotDesktop/);
    expect(windowFeatureSource).toMatch(/toggleMaximize\s*\(/);
    expect(windowFeatureSource).toMatch(/getCurrentWindow\(\)\.toggleMaximize\(\)/);
  });

  it('excludes buttons, inputs, other interactive targets and scrollbar hits', () => {
    const start = windowFeatureSource.indexOf('TITLEBAR_INTERACTIVE_SELECTOR');
    expect(start).toBeGreaterThanOrEqual(0);
    const selector = windowFeatureSource.slice(start, windowFeatureSource.indexOf('function getCustomTitlebarBridge'));
    for (const token of ['button', 'a', 'input', 'textarea', 'select', 'label', '[contenteditable="true"]', '[role="button"]', '[role="link"]', '[data-tauri-drag-region="false"]']) {
      expect(selector).toContain(token);
    }
    expect(windowFeatureSource).toContain('isTitlebarScrollbarHit');
    expect(windowFeatureSource).toMatch(/style\.overflowY/);
    expect(windowFeatureSource).toMatch(/style\.overflowX/);
  });

  it('only activates for the desktop custom titlebar on non-macOS platforms', () => {
    const gate = windowFeatureSource.slice(
      windowFeatureSource.indexOf('function customTitlebarToggleAllowed'),
      windowFeatureSource.indexOf('function toggleCustomTitlebarMaximize'),
    );
    expect(gate).toContain('isDesktopRuntime()');
    expect(gate).toContain('isMacOsPlatform()');
    expect(gate).toContain("bridge?.platform === 'darwin'");
    expect(gate).toContain("hasAttribute('data-windows-custom-titlebar')");
    expect(gate).toMatch(/if \(!isDesktopRuntime\(\)\) return false/);
  });

  it('is mounted by AppShell and WindowChrome', () => {
    expect(appShellSource).toContain('useCustomTitlebarDoubleClick');
    expect(appShellSource).toMatch(/useCustomTitlebarDoubleClick\(\);/);
    expect(windowFeatureSource).toMatch(/useWindowsCustomTitlebar\(fullscreen\);\s*\n\s*useCustomTitlebarDoubleClick\(\);/);
  });

  it('drag regions exist on sidebar and workspace headers', () => {
    expect(sidebarHeaderSource).toContain('data-tauri-drag-region');
    expect(workspaceHeaderSource).toContain('data-tauri-drag-region');
  });
});
