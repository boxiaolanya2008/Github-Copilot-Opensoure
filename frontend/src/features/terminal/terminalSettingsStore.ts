import { createStore, useStore } from '@/lib/store';
import {
  TERMINAL_BUILTIN_FONTS,
  TERMINAL_FONT_STACK,
  type TerminalFontOption,
} from '@shared/domain/terminal';

const FONT_FAMILY_KEY = 'terminal.fontFamily';
const WEBGL_KEY = 'terminal.webgl';

function readSetting(key: string): string | null {
  try {
    return window.localStorage.getItem(`copilot:${key}`);
  } catch {
    return null;
  }
}

function writeSetting(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(`copilot:${key}`);
    else window.localStorage.setItem(`copilot:${key}`, value);
  } catch {
    return;
  }
}

export function normalizeFontFamily(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function quoteFontFamily(family: string): string {
  return `"${family.replace(/[\n\r\f]/g, ' ').replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

function isVisibleFont(option: TerminalFontOption): boolean {
  return !option.family.trim().startsWith('.') && !option.displayName.trim().startsWith('.');
}

function matchesFontFamily(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

export function isTerminalFontAvailable(family: string, availableFonts: readonly TerminalFontOption[]): boolean {
  return availableFonts.some((option) => isVisibleFont(option) && matchesFontFamily(option.family, family));
}

export interface ResolveTerminalFontOptions {
  availableFonts?: readonly TerminalFontOption[];
  requireInstalledMatch?: boolean;
}

export function resolveTerminalFontFamily(fontFamily: string | null, options?: ResolveTerminalFontOptions): string {
  const normalized = normalizeFontFamily(fontFamily);
  if (!normalized) return TERMINAL_FONT_STACK;
  if (
    options?.requireInstalledMatch &&
    options.availableFonts &&
    !isTerminalFontAvailable(normalized, options.availableFonts)
  ) {
    return TERMINAL_FONT_STACK;
  }
  return `${quoteFontFamily(normalized)}, ${TERMINAL_FONT_STACK}`;
}

export interface TerminalSettingsState {
  fontFamily: string | null;
  webglEnabled: boolean;
  installedFonts: TerminalFontOption[];
  fontLoadStatus: 'idle' | 'loading' | 'loaded' | 'error';
  fontLoadComplete: boolean;
}

export const terminalSettingsStore = createStore<TerminalSettingsState>({
  fontFamily: normalizeFontFamily(readSetting(FONT_FAMILY_KEY)),
  webglEnabled: readSetting(WEBGL_KEY) !== 'false',
  installedFonts: TERMINAL_BUILTIN_FONTS,
  fontLoadStatus: 'loaded',
  fontLoadComplete: true,
});

function sanitizeFontFamily(
  value: string | null | undefined,
  availableFonts: readonly TerminalFontOption[],
  requireInstalledMatch: boolean,
): string | null {
  const normalized = normalizeFontFamily(value);
  if (normalized && requireInstalledMatch && !isTerminalFontAvailable(normalized, availableFonts)) return null;
  return normalized;
}

export function setTerminalFontFamily(fontFamily: string | null): void {
  const state = terminalSettingsStore.getState();
  const normalized = sanitizeFontFamily(fontFamily, state.installedFonts, state.fontLoadComplete);
  writeSetting(FONT_FAMILY_KEY, normalized);
  terminalSettingsStore.setState({ fontFamily: normalized });
}

export function setTerminalWebglEnabled(enabled: boolean): void {
  writeSetting(WEBGL_KEY, String(enabled));
  terminalSettingsStore.setState({ webglEnabled: enabled });
}

export function useTerminalSettings<T>(selector: (state: TerminalSettingsState) => T): T {
  return useStore(terminalSettingsStore, selector);
}
