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

describe('R9-A-04 auth brand shell', () => {
  it('exposes the documented AuthBrandShell props and test id', () => {
    expect(shellSource).toMatch(/export interface AuthBrandShellProps\s*\{/);
    expect(shellSource).toMatch(/children:\s*ReactNode/);
    expect(shellSource).toMatch(/footer\?:\s*ReactNode/);
    expect(shellSource).toMatch(/className\?:\s*string/);
    expect(shellSource).toMatch(/testId\?:\s*string/);
    expect(shellSource).toContain("testId = 'auth-shell'");
    expect(shellSource).toContain('data-testid={testId}');
  });

  it('renders the branded card layout with OctocatMark and a visible h1', () => {
    for (const token of [
      'max-w-[440px]',
      'rounded-large',
      'border-muted',
      'surface-overlay',
      'p-6',
      'shadow-floating-medium',
      'md:p-8',
    ]) {
      expect(shellSource, `missing shell class ${token}`).toContain(token);
    }
    expect(shellSource).toContain('<OctocatMark size={32}');
    expect(shellSource).toMatch(/<h1\b/);
    expect(shellSource).toContain('<AuthWaveBackdrop');
  });
});

describe('R9-A-04 AuthWaveBackdrop', () => {
  it('renders at least three SVG wave layers with the backdrop test id', () => {
    expect(waveSource).toContain('data-testid="auth-wave-backdrop"');
    const svgCount = (waveSource.match(/<svg\b/g) ?? []).length;
    expect(svgCount).toBeGreaterThanOrEqual(3);
  });

  it('only uses allowed theme color variables', () => {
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
  });

  it('disables animation for prefers-reduced-motion', () => {
    expect(waveSource).toContain('@media (prefers-reduced-motion: reduce)');
    expect(waveSource).toContain('animation: none');
    expect(waveSource).toContain('motion-reduce:animate-none');
  });
});

describe('R9-A-04 OctocatMark', () => {
  it('uses the bundle Octocat path with a 16x16 currentColor svg', () => {
    expect(typeof OctocatMark).toBe('function');
    expect(OCTOCAT_MARK_PATH.startsWith('M6.766 11.328')).toBe(true);
    expect(OCTOCAT_MARK_PATH).toHaveLength(721);
    expect(OCTOCAT_MARK_PATH.endsWith('.657-.656')).toBe(true);
    expect(iconsSource).toContain('viewBox="0 0 16 16"');
    expect(iconsSource).toContain('fill="currentColor"');
    expect(iconsSource).toContain('aria-hidden="true"');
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
  });

  it('exposes the three-step visual model in copy / open / authorize order', () => {
    expect(DEVICE_CODE_STEPS).toEqual([
      { id: 1, label: 'Copy code' },
      { id: 2, label: 'Open GitHub' },
      { id: 3, label: 'Authorize' },
    ]);
    expect(resolveStepStates('copying')).toEqual(['active', 'pending', 'pending']);
    expect(resolveStepStates('copied')).toEqual(['active', 'pending', 'pending']);
    expect(resolveStepStates('opening')).toEqual(['complete', 'active', 'pending']);
    expect(resolveStepStates('opened')).toEqual(['complete', 'complete', 'active']);
    expect(resolveStepStates('waiting')).toEqual(['complete', 'complete', 'active']);
  });

  it('renders the required device code test ids and preserves timing constants', () => {
    expect(deviceCodeSource).toContain('data-testid={`device-code-step-${step.id}`}');
    expect(deviceCodeSource).toContain('data-testid="device-code-card"');
    expect(deviceCodeSource).toContain('data-testid="device-code-status"');
    expect(deviceCodeSource).toContain('data-testid="device-code-open"');
    expect(deviceCodeSource).toContain('data-testid="device-code-copy-link"');
    expect(deviceCodeSource).toContain('data-testid="account-device-code-view"');
    expect(deviceCodeSource).toContain('const WAITING_TIMEOUT_MS = 120000;');
    expect(deviceCodeSource).toContain('const OPEN_DELAY_MS = 250;');
    expect(deviceCodeSource).toContain('const CODE_JITTER_MS = 50;');
    expect(deviceCodeSource).toContain('const CODE_JITTER_STEPS = 8;');
    expect(deviceCodeSource).toContain("setTimeout(() => setStage('copied'), 800)");
    expect(deviceCodeSource).toContain("setTimeout(() => setStage('opening'), 1600)");
    expect(deviceCodeSource).toContain('setTimeout(() => setBrowserReadyCode(deviceCode), 2500)');
    expect(deviceCodeSource).toContain("setTimeout(() => setStage('waiting'), 400)");
  });
});
