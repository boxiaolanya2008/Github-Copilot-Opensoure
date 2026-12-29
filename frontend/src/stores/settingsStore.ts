import { SETTING_DEFAULTS, resolveTheme, type ThemeMode } from '@shared/domain/settings';
import { createStore, useStore } from '../lib/store';
import { invoke, subscribe } from '../lib/transport';

export interface SettingsState {
  values: Record<string, unknown>;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  pending: Record<string, boolean>;
}

export const SETTINGS_CACHE_KEY = 'copilot-rebuild.settings';
export const THEME_STORAGE_KEY = 'copilot-rebuild.theme';

const initial: SettingsState = {
  values: { ...SETTING_DEFAULTS },
  loaded: false,
  loading: false,
  error: null,
  pending: {},
};

const store = createStore<SettingsState>(initial);
let initialized = false;

export const settingsStore = store;

function hasLocalStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function systemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readCachedSettings(): Record<string, unknown> | null {
  if (!hasLocalStorage()) return null;
  try {
    const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function persistSettings(values: Record<string, unknown>): void {
  if (!hasLocalStorage()) return;
  try {
    window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(values));
  } catch {
    // Storage quota or privacy mode: settings remain live in memory and on the backend.
  }
}

function readThemeMode(values: Record<string, unknown>): ThemeMode {
  const mode = values['appearance.theme.mode'];
  return mode === 'light' || mode === 'dark' || mode === 'system' ? mode : 'system';
}

export function applyThemeSettings(values: Record<string, unknown>): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const prefersDark = systemPrefersDark();
  const effectiveTheme = resolveTheme(readThemeMode(values), prefersDark);
  const terminalTheme = resolveTheme(values['appearance.terminal.mode'] as ThemeMode | undefined, prefersDark);
  const zoom = Number(values['appearance.zoom']);

  root.dataset.theme = effectiveTheme;
  root.dataset.themePalette = String(values['appearance.theme.name'] ?? 'GitHub');
  root.dataset.themeColorMode = String(values['appearance.theme.colorMode'] ?? 'default');
  root.dataset.highContrast = String(Boolean(values['appearance.theme.highContrast']));
  root.dataset.colorVisionProfile = String(values['appearance.theme.colorVisionProfile'] ?? 'none');
  root.dataset.reduceMotion = String(values['accessibility.reduceMotion'] ?? 'system');
  root.dataset.showUnderlines = String(Boolean(values['accessibility.showUnderlines']));
  root.dataset.pointerOnHover = String(Boolean(values['accessibility.pointerOnHover']));
  root.dataset.terminalTheme = terminalTheme;
  root.style.setProperty('--zoom-level', String(Number.isFinite(zoom) && zoom > 0 ? zoom : 1));

  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, effectiveTheme);
    } catch {
      // Ignore storage failures; data-theme still drives the active palette.
    }
  }
}

function commitValues(values: Record<string, unknown>): void {
  store.setState({ values });
  applyThemeSettings(values);
  persistSettings(values);
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function setPending(key: string, pending: boolean): void {
  const current = store.getState().pending;
  const next = { ...current };
  if (pending) next[key] = true;
  else delete next[key];
  store.setState({ pending: next });
}

function handleSystemThemeChange(): void {
  applyThemeSettings(store.getState().values);
}

export async function loadSettings(): Promise<void> {
  store.setState({ loading: true });
  try {
    const remote = await invoke<Record<string, unknown>>('settings.getAll');
    const merged = { ...SETTING_DEFAULTS, ...(remote && typeof remote === 'object' ? remote : {}) };
    commitValues(merged);
    store.setState({ loading: false, loaded: true, error: null });
  } catch (err) {
    store.setState({ loading: false, loaded: true, error: `Could not load settings: ${errorMessage(err)}` });
  }
}

export function initSettings(): void {
  if (initialized) return;
  initialized = true;

  const cached = readCachedSettings();
  if (cached) commitValues({ ...SETTING_DEFAULTS, ...cached });
  else applyThemeSettings(store.getState().values);

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', handleSystemThemeChange);
  }

  subscribe('settings.updated', (payload) => {
    const update = payload as { key?: unknown; value?: unknown } | null;
    if (!update || typeof update.key !== 'string') return;
    commitValues({ ...store.getState().values, [update.key]: update.value });
  });

  subscribe('settings.reloaded', (payload) => {
    const settings = (payload as { settings?: Record<string, unknown> } | null)?.settings;
    if (!settings || typeof settings !== 'object') return;
    commitValues({ ...SETTING_DEFAULTS, ...settings });
  });

  void loadSettings();
}

export async function updateSetting<T = unknown>(key: string, value: T): Promise<void> {
  const state = store.getState();
  const previousValue = state.values[key];
  commitValues({ ...state.values, [key]: value });
  setPending(key, true);
  try {
    const result = await invoke<{ key: string; value: unknown }>('settings.update', { key, value });
    const nextValue = result && typeof result === 'object' && 'value' in result ? result.value : value;
    const current = store.getState().values;
    if (current[key] === value) commitValues({ ...current, [key]: nextValue });
    store.setState({ error: null });
  } catch (err) {
    const current = store.getState().values;
    if (current[key] === value) commitValues({ ...current, [key]: previousValue });
    store.setState({ error: `Could not save ${key}: ${errorMessage(err)}` });
  } finally {
    setPending(key, false);
  }
}

export async function resetSetting(key: string): Promise<void> {
  setPending(key, true);
  try {
    const result = await invoke<{ key: string; value: unknown }>('settings.reset', { key });
    const value = result && typeof result === 'object' && 'value' in result ? result.value : SETTING_DEFAULTS[key];
    commitValues({ ...store.getState().values, [key]: value });
    store.setState({ error: null });
  } catch (err) {
    store.setState({ error: `Could not reset ${key}: ${errorMessage(err)}` });
  } finally {
    setPending(key, false);
  }
}

export async function resetAllSettings(): Promise<void> {
  store.setState({ pending: { ...store.getState().pending, all: true } });
  try {
    const result = await invoke<{ settings?: Record<string, unknown> }>('settings.reset', {});
    const reset = result && typeof result === 'object' && result.settings ? result.settings : { ...SETTING_DEFAULTS };
    commitValues({ ...SETTING_DEFAULTS, ...reset });
    store.setState({ error: null });
  } catch (err) {
    store.setState({ error: `Could not reset settings: ${errorMessage(err)}` });
  } finally {
    const current = store.getState().pending;
    const next = { ...current };
    delete next.all;
    store.setState({ pending: next });
  }
}

export function useSettingsStore<U>(selector: (state: SettingsState) => U): U {
  return useStore(store, selector);
}

export function useSetting<T = unknown>(key: string): T {
  const value = useSettingsStore((state) => state.values[key]);
  return (value === undefined ? SETTING_DEFAULTS[key] : value) as T;
}

export function useSettingPending(key: string): boolean {
  return useSettingsStore((state) => Boolean(state.pending[key]));
}
