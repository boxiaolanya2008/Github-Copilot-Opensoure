import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  AUTO_COPY_SYNC_EVENT,
  CODE_COPIED_MESSAGE,
  DEVICE_CODE_STEPS,
  resolveStepStates,
  useAutoCopyStatus,
  claimBrowserOpenedOnce,
  useCopyFeedback,
} from '../frontend/src/features/auth/AccountDeviceCodeView';
import { OCTOCAT_MARK_PATH, OctocatMark } from '../frontend/src/features/auth/authBrandIcons';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSource(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), 'utf8').replace(/\r\n/g, '\n');
}

const shellSource = readSource('frontend/src/features/auth/AuthBrandShell.tsx');
const waveSource = readSource('frontend/src/features/auth/AuthWaveBackdrop.tsx');
const iconsSource = readSource('frontend/src/features/auth/authBrandIcons.tsx');
const deviceCodeSource = readSource('frontend/src/features/auth/AccountDeviceCodeView.tsx');

const DEAD_CLASSES = [
  'max-w-' + '[520px]',
  'md:' + 'items-center',
  'md:' + 'p-8',
  'border-' + 'danger',
  'blur-' + '3xl',
  'animate-' + '[',
  'motion-safe:animate-' + '[',
];

describe('R9-A-04 auth brand shell', () => {
  it('exposes the documented AuthBrandShell props including optional title', () => {
    expect(shellSource).toMatch(/export interface AuthBrandShellProps\s*\{/);
    expect(shellSource).toMatch(/children:\s*ReactNode/);
    expect(shellSource).toMatch(/footer\?:\s*ReactNode/);
    expect(shellSource).toMatch(/className\?:\s*string/);
    expect(shellSource).toMatch(/testId\?:\s*string/);
    expect(shellSource).toMatch(/pageTestId\?:\s*string/);
    expect(shellSource).toMatch(/title\?:\s*ReactNode/);
    expect(shellSource).toMatch(/subtitle\?:\s*ReactNode/);
    expect(shellSource).toContain("testId = 'auth-shell'");
    expect(shellSource).toContain('data-testid={pageTestId}');
    expect(shellSource).toContain("title = 'Sign in to GitHub'");
    expect(shellSource).toMatch(/<h1[\s\S]*?<\/h1>[\s\S]*?\{subtitle \?/);
  });

  it('renders the branded card layout with OctocatMark and a single visible h1', () => {
    for (const token of [
      'relative isolate flex min-h-full w-full items-center justify-center overflow-y-auto overflow-x-hidden bg-default px-4 py-8',
      'max-w-[440px]',
      'rounded-large',
      'border-muted',
      'surface-overlay',
      'p-6',
      'shadow-floating-medium',
      'sm:p-8',
      'relative z-10',
    ]) {
      expect(shellSource, `missing shell class ${token}`).toContain(token);
    }
    expect(shellSource).toContain('<OctocatMark size={32} className="shrink-0" />');
    expect((shellSource.match(/<h1\b/g) ?? []).length).toBe(1);
    expect(shellSource).toContain('font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] font-medium tracking-[-0.5px]');
    expect(shellSource).toContain('data-testid={testId}');
    expect(shellSource).toContain('<AuthWaveBackdrop');
  });
});

describe('R9-A-04 AuthWaveBackdrop', () => {
  it('renders a decorative backdrop with glows and at least three SVG wave layers', () => {
    expect(waveSource).toContain('data-testid="auth-wave-backdrop"');
    expect(waveSource).toContain('aria-hidden="true"');
    expect(waveSource).toContain('pointer-events-none select-none absolute inset-0 z-0 overflow-hidden');
    expect(waveSource).toContain('data-animated=');
    expect((waveSource.match(/<svg\b/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect((waveSource.match(/data-auth-wave-glow=/g) ?? []).length).toBeGreaterThanOrEqual(2);
    for (const layer of ['far', 'mid', 'near']) {
      expect(waveSource).toContain(`data-auth-wave-layer="${layer}"`);
      expect(waveSource).toContain(`[data-auth-wave-layer="${layer}"]`);
    }
  });

  it('only uses allowed theme color variables and no literal colors', () => {
    const allowed = new Set([
      '--true-color-cyan',
      '--true-color-violet',
      '--true-color-pink',
      '--true-color-green',
      '--background-color-default',
    ]);
    const used = Array.from(waveSource.matchAll(/var\((--[a-zA-Z0-9-]+)\)/g), (match) => match[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const name of used) {
      expect(allowed.has(name), `unexpected variable ${name}`).toBe(true);
    }
    for (const color of ['--true-color-cyan', '--true-color-violet', '--true-color-pink', '--true-color-green']) {
      expect(used).toContain(color);
    }
    expect(waveSource).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(waveSource).not.toMatch(/\brgba?\(/);
  });

  it('animates with local keyframes and disables motion for prefers-reduced-motion', () => {
    expect(waveSource).toContain('<style>{');
    expect(waveSource).toContain('@keyframes auth-wave-drift');
    expect(waveSource).toContain('@keyframes auth-wave-float');
    expect(waveSource).toContain('@media (prefers-reduced-motion: reduce)');
    expect(waveSource).toContain('animation: none');
    expect(waveSource).toContain("matchMedia('(prefers-reduced-motion: reduce)')");
  });
});

describe('R9-A-04 OctocatMark', () => {
  it('uses the bundle Octocat path verbatim with a 16x16 currentColor svg', () => {
    expect(typeof OctocatMark).toBe('function');
    expect(OCTOCAT_MARK_PATH.startsWith('M6.766 11.328c-2.063-.25')).toBe(true);
    expect(OCTOCAT_MARK_PATH).toHaveLength(721);
    expect(OCTOCAT_MARK_PATH.endsWith('c.266-.265.47-.5.657-.656')).toBe(true);
    expect(iconsSource).toContain('viewBox="0 0 16 16"');
    expect(iconsSource).toContain('fill="currentColor"');
    expect(iconsSource).toContain('aria-hidden="true"');
    expect(iconsSource).toContain('data-testid="auth-octocat-mark"');
    expect(iconsSource).toMatch(/size = 32/);
  });
});

describe('R9-A-04 AccountDeviceCodeView', () => {
  it('keeps every existing export', () => {
    expect(AUTO_COPY_SYNC_EVENT).toBe('copilot:device-code-copy');
    expect(CODE_COPIED_MESSAGE).toBe('Code copied to clipboard');
    expect(typeof useAutoCopyStatus).toBe('function');
    expect(typeof claimBrowserOpenedOnce).toBe('function');
    expect(typeof useCopyFeedback).toBe('function');
    expect(deviceCodeSource).toContain('export function AccountDeviceCodeView');
  });

  it('keeps the bundle copy verbatim', () => {
    for (const copy of [
      'Your default browser opens automatically. Enter this code to authorize the app, then return here to continue.',
      'Code copied to clipboard',
      'Copying code to clipboard…',
      "Couldn't copy the code automatically",
      'Opening ${hostLabel} in your browser…',
      'Opened ${hostLabel} in your browser',
      'Waiting for authorization…',
      'Issues with authorization?',
      'Try again',
      'Open browser',
      'Copy link',
      'Open browser. Opens in a new browser tab.',
      'Generating device code',
      'Copy device code to clipboard',
    ]) {
      expect(deviceCodeSource, `missing copy ${copy}`).toContain(copy);
    }
    expect(deviceCodeSource).toContain('font-mono text-[20px] leading-none font-medium tracking-[0.12em]');
  });

  it('renders steps 1-3 permanently with done/active/pending state and active step index', () => {
    expect(DEVICE_CODE_STEPS).toEqual([
      { id: 1, label: 'Copy code' },
      { id: 2, label: 'Open GitHub' },
      { id: 3, label: 'Authorize' },
    ]);
    expect(resolveStepStates('copying')).toEqual(['active', 'pending', 'pending']);
    expect(resolveStepStates('copied')).toEqual(['done', 'active', 'pending']);
    expect(resolveStepStates('opening')).toEqual(['done', 'active', 'pending']);
    expect(resolveStepStates('opened')).toEqual(['done', 'done', 'active']);
    expect(resolveStepStates('waiting')).toEqual(['done', 'done', 'active']);
    for (const stage of ['copying', 'copied', 'opening', 'opened', 'waiting'] as const) {
      expect(resolveStepStates(stage).filter((state) => state === 'active')).toHaveLength(1);
    }
    expect(deviceCodeSource).toContain('<ol aria-hidden="true" className="flex flex-col gap-4">');
    expect(deviceCodeSource).toContain('data-testid={`device-code-step-${step.id}`}');
    expect(deviceCodeSource).toContain('data-state={stepState}');
    expect(deviceCodeSource).toContain("data-active={stepState === 'active' ? 'true' : 'false'}");
    expect((deviceCodeSource.match(/<h2\b/g) ?? []).length).toBe(1);
  });

  it('renders the required device code test ids, status announcements and timing', () => {
    expect(deviceCodeSource).toContain('data-testid="device-code-card"');
    expect(deviceCodeSource).toContain('data-testid="device-code-status"');
    expect(deviceCodeSource).toContain('data-testid="device-code-copy-status"');
    expect(deviceCodeSource).toContain('data-testid="device-code-open"');
    expect(deviceCodeSource).toContain('data-testid="device-code-copy-link"');
    expect(deviceCodeSource).toContain('data-testid="account-device-code-view"');
    expect(deviceCodeSource).toContain('data-testid="account-device-code-live-region"');
    expect(deviceCodeSource).toContain('aria-atomic="true"');
    expect(deviceCodeSource).toContain('{liveMessage}');
    expect(deviceCodeSource).toContain("'\\u00A0'.repeat(copyCount % 2)");
    expect(deviceCodeSource).toContain('animate-fade-in motion-reduce:animate-none');
    expect(deviceCodeSource).toContain('const WAITING_TIMEOUT_MS = 120000;');
    expect(deviceCodeSource).toContain('const OPEN_DELAY_MS = 250;');
    expect(deviceCodeSource).toContain('const CODE_JITTER_MS = 50;');
    expect(deviceCodeSource).toContain('const CODE_JITTER_STEPS = 8;');
    expect(deviceCodeSource).toContain("setTimeout(() => setStage('copied'), 800)");
    expect(deviceCodeSource).toContain("setTimeout(() => setStage('opening'), 1600)");
    expect(deviceCodeSource).toContain('setTimeout(() => setBrowserReadyCode(deviceCode), 2500)');
    expect(deviceCodeSource).toContain("setTimeout(() => setStage('waiting'), 400)");
  });

  it('skips jitter under prefers-reduced-motion', () => {
    expect(deviceCodeSource).toContain("matchMedia('(prefers-reduced-motion: reduce)')");
    expect(deviceCodeSource).toContain('if (prefersReducedMotion()) {');
    expect(deviceCodeSource).toContain('setDisplay(finalCode);');
    expect(deviceCodeSource).toContain('setSettled(true);');
  });
});

describe('R9-A-04 class hygiene', () => {
  it('avoids prebuilt-CSS dead classes in the auth brand files', () => {
    for (const [name, source] of [
      ['AuthBrandShell.tsx', shellSource],
      ['AuthWaveBackdrop.tsx', waveSource],
      ['authBrandIcons.tsx', iconsSource],
      ['AccountDeviceCodeView.tsx', deviceCodeSource],
    ]) {
      for (const dead of DEAD_CLASSES) {
        expect(source, `${name} uses dead class ${dead}`).not.toContain(dead);
      }
    }
  });
});
