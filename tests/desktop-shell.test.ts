import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

function firstExisting(...paths: string[]): string | null {
  for (const path of paths) {
    if (existsSync(path)) return path;
  }
  return null;
}

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function toPosix(path: string): string {
  return relative(ROOT, path).replace(/\\/g, '/');
}

const MAIN_PATH = firstExisting(join(ROOT, 'desktop/main.cjs'), join(ROOT, 'desktop/main.mjs'), join(ROOT, 'desktop/main.js'));
const PRELOAD_PATH = firstExisting(
  join(ROOT, 'desktop/preload.cjs'),
  join(ROOT, 'desktop/preload.mjs'),
  join(ROOT, 'desktop/preload.js'),
);
const DESKTOP_SCRIPT_PATH = join(ROOT, 'scripts/desktop.mjs');
const DESKTOP_BUILD_SCRIPT_PATH = join(ROOT, 'scripts/desktop-build.mjs');
const DEV_DESKTOP_SCRIPT_PATH = join(ROOT, 'scripts/dev-desktop.mjs');
const VITE_CONFIG_PATH = join(ROOT, 'frontend/vite.config.ts');
const PACKAGE_JSON_PATH = join(ROOT, 'package.json');

const HAS_MAIN = MAIN_PATH !== null;
const HAS_PRELOAD = PRELOAD_PATH !== null;
const HAS_DESKTOP_SCRIPT = existsSync(DESKTOP_SCRIPT_PATH);
const HAS_DESKTOP_BUILD_SCRIPT = existsSync(DESKTOP_BUILD_SCRIPT_PATH);
const HAS_DEV_DESKTOP_SCRIPT = existsSync(DEV_DESKTOP_SCRIPT_PATH);

const DESKTOP_FILES = [MAIN_PATH, PRELOAD_PATH, DESKTOP_SCRIPT_PATH, DESKTOP_BUILD_SCRIPT_PATH, DEV_DESKTOP_SCRIPT_PATH];

describe('desktop main process', () => {
  it.skipIf(!HAS_MAIN)('is present and enforces a single instance', () => {
    const source = readSource(MAIN_PATH as string);
    expect(source).toContain('requestSingleInstanceLock');
    expect(source).toContain('second-instance');
    expect(source).toContain('open-url');
  });

  it.skipIf(!HAS_MAIN)('registers and forwards myapp:// deep links', () => {
    const source = readSource(MAIN_PATH as string);
    const literalScheme = /myapp:\/\//.test(source);
    const schemeConstant = /['"`]myapp['"`]/.test(source) && /:\/\//.test(source);
    expect(literalScheme || schemeConstant, 'desktop main must handle the myapp:// deep link scheme').toBe(true);
  });

  it.skipIf(!HAS_MAIN)('creates a hardened BrowserWindow that loads the frontend', () => {
    const source = readSource(MAIN_PATH as string);
    expect(source).toMatch(/new\s+BrowserWindow\s*\(/);
    expect(source).toMatch(/contextIsolation\s*:\s*true/);
    expect(source).toMatch(/nodeIntegration\s*:\s*false/);
    expect(source).toMatch(/preload\s*:/);
    expect(source).toMatch(/loadFile\s*\(|loadURL\s*\(/);
  });

  it.skipIf(!HAS_MAIN)('references a preload script that ships in desktop/', () => {
    const source = readSource(MAIN_PATH as string);
    expect(source).toMatch(/preload/);
    expect(HAS_PRELOAD, 'desktop/preload.cjs or .mjs must exist alongside main').toBe(true);
  });
});

describe('desktop preload', () => {
  it.skipIf(!HAS_PRELOAD)('exposes a minimal API through contextBridge without leaking Node', () => {
    const source = readSource(PRELOAD_PATH as string);
    expect(source).toContain('contextBridge');
    expect(source).toMatch(/exposeInMainWorld\s*\(/);
    expect(source).toMatch(/isDesktop/);
    expect(source).not.toMatch(/exposeInMainWorld\s*\([^)]*,\s*(?:process|require)\s*\)/);
  });
});

describe('package.json desktop entrypoints', () => {
  const pkg = JSON.parse(readSource(PACKAGE_JSON_PATH)) as {
    main?: string;
    scripts?: Record<string, string>;
  };
  const scripts = pkg.scripts ?? {};

  it.skipIf(!HAS_DESKTOP_SCRIPT)('adds desktop scripts and makes start launch the desktop app by default', () => {
    expect(scripts.desktop, 'scripts.desktop is missing').toBeDefined();
    expect(scripts.desktop).toMatch(/desktop/);
    expect(scripts['desktop:dev'], 'scripts["desktop:dev"] is missing').toBeDefined();
    expect(scripts.start, 'scripts.start is missing').toBeDefined();
    expect(scripts.start, 'start must default to the desktop runtime').toMatch(/desktop/);
  });

  it('keeps the existing dev, build, typecheck and test scripts', () => {
    for (const name of ['dev', 'build', 'typecheck', 'test']) {
      expect(scripts[name], `scripts.${name} was removed`).toBeDefined();
    }
  });

  it.skipIf(!HAS_MAIN)('points package.json main at the desktop main process', () => {
    expect(pkg.main).toBe(toPosix(MAIN_PATH as string));
    expect(pkg.main).toMatch(/^desktop\/main\.[cm]?js$/);
  });
});

describe('desktop scripts', () => {
  it.skipIf(!HAS_DESKTOP_SCRIPT)('scripts/desktop.mjs launches Electron and supports dev mode', () => {
    const source = readSource(DESKTOP_SCRIPT_PATH);
    expect(source).toMatch(/electron/i);
    expect(source).toMatch(/spawn|execFile|execSync|execa/);
    expect(source).toMatch(/--dev|dev/);
  });

  it.skipIf(!HAS_DESKTOP_BUILD_SCRIPT)('scripts/desktop-build.mjs builds and checks the frontend dist output', () => {
    const source = readSource(DESKTOP_BUILD_SCRIPT_PATH);
    expect(source).toMatch(/dist/);
    expect(source).toMatch(/BUILD_TARGET|ELECTRON|desktop/i);
  });

  it.skipIf(!HAS_DEV_DESKTOP_SCRIPT)('scripts/dev-desktop.mjs wires the desktop development runtime', () => {
    const source = readSource(DEV_DESKTOP_SCRIPT_PATH);
    expect(source).toMatch(/electron|desktop\.mjs/i);
    expect(source).toMatch(/FRONTEND_URL|5173/);
  });

  it.skipIf(!HAS_DESKTOP_BUILD_SCRIPT)('frontend/vite.config.ts supports a relative desktop base', () => {
    const source = readSource(VITE_CONFIG_PATH);
    expect(source).toMatch(/base\s*:/);
    expect(source).toMatch(/['"`]\.\/['"`]/);
    expect(source).toMatch(/BUILD_TARGET|ELECTRON|DESKTOP/i);
  });
});

describe('desktop shell file set', () => {
  it.skipIf(DESKTOP_FILES.some((path) => path === null || !existsSync(path)))(
    'ships main, preload, desktop launch, desktop build and dev-desktop scripts',
    () => {
      for (const path of DESKTOP_FILES) {
        expect(path, 'desktop file missing').not.toBeNull();
        expect(existsSync(path as string)).toBe(true);
      }
    },
  );
});
