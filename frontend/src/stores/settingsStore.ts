import { createStore, useStore } from '@/lib/store';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import {
  FIRST_PAINT_THEME_KEY,
  SETTINGS_RPC,
  SETTINGS_STORAGE_KEY,
  SETTING_DEFAULTS,
  coerceSettingValue,
  defaultSettingValue,
  resolveTheme,
  type SettingValue,
  type SettingsMap,
  type SettingsSnapshot,
} from '@shared/domain/settings';

export interface SettingsState {
  values: SettingsMap;
  revision: number;
  loaded: boolean;
  loading: boolean;
  error: string | null;
}

function cloneValue<T extends SettingValue>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

function buildBaseValues(): SettingsMap {
  const values: SettingsMap = {};
  for (const key of Object.keys(SETTING_DEFAULTS)) values[key] = cloneValue(SETTING_DEFAULTS[key]);
  return values;
}

function mergeWithDefaults(incoming: SettingsMap | null | undefined): SettingsMap {
  const values = buildBaseValues();
  if (incoming && typeof incoming === 'object' && !Array.isArray(incoming)) {
    for (const [key, value] of Object.entries(incoming)) {
      if (value !== undefined) values[key] = cloneValue(value as SettingValue);
    }
  }
  return values;
}

function readCachedValues(): { values: SettingsMap | null; revision: number } {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { values: null, revision: 0 };
    const parsed = JSON.parse(raw) as { values?: SettingsMap; revision?: number };
    return {
      values: parsed.values && typeof parsed.values === 'object' ? parsed.values : null,
      revision: typeof parsed.revision === 'number' ? parsed.revision : 0,
    };
  } catch {
    return { values: null, revision: 0 };
  }
}

function writeCachedValues(values: SettingsMap, revision: number): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ values, revision }));
  } catch {
    return;
  }
}

function writeFirstPaintTheme(values: SettingsMap): void {
  try {
    const resolved = resolveTheme({
      palette: values['appearance.theme.name'],
      mode: values['appearance.theme.mode'],
      highContrast: values['appearance.theme.highContrast'],
      colorVisionProfile: values['appearance.theme.colorVisionProfile'],
    });
    const computed =
      typeof window !== 'undefined'
        ? getComputedStyle(document.documentElement).getPropertyValue('--background-color-default').trim()
        : '';
    const fallback = resolved.tone === 'dark' ? '#0d1117' : '#ffffff';
    const background = /^#[0-9a-f]{6}$/i.test(computed) ? computed : fallback;
    const both = { light: background, dark: background };
    const highContrast = resolved.highContrast;
    const variants = {
      light: resolveTheme({ palette: values['appearance.theme.name'], mode: 'light', highContrast, prefersDark: false }).themeName,
      dark: resolveTheme({ palette: values['appearance.theme.name'], mode: 'dark', highContrast, prefersDark: true }).themeName,
    };
    localStorage.setItem(
      FIRST_PAINT_THEME_KEY,
      JSON.stringify({
        themeName: resolved.palette,
        mode: values['appearance.theme.mode'] ?? 'system',
        backgrounds: both,
        appearance: {
          source: 'github',
          variants,
          colorVisionProfile: resolved.colorVisionProfile,
        },
      }),
    );
  } catch {
    return;
  }
}

export function applyThemeToDocument(values: SettingsMap): void {
  if (typeof document === 'undefined') return;
  const resolved = resolveTheme({
    palette: values['appearance.theme.name'],
    mode: values['appearance.theme.mode'],
    highContrast: values['appearance.theme.highContrast'],
    colorVisionProfile: values['appearance.theme.colorVisionProfile'],
  });
  const html = document.documentElement;
  html.setAttribute('data-visual-refresh', '');
  html.setAttribute('data-theme-source', 'github');
  html.setAttribute('data-color-mode', resolved.colorMode);
  html.setAttribute('data-theme-tone', resolved.tone);
  html.setAttribute(`data-${resolved.colorMode}-theme`, resolved.themeName);
  html.removeAttribute(`data-${resolved.colorMode === 'dark' ? 'light' : 'dark'}-theme`);
  html.removeAttribute('data-visual-mode');
  html.style.colorScheme = resolved.tone;
  html.toggleAttribute('data-high-contrast', resolved.highContrast);
  if (resolved.colorVisionProfile && resolved.colorVisionProfile !== 'none') {
    html.setAttribute('data-color-vision-profile', resolved.colorVisionProfile);
  } else {
    html.removeAttribute('data-color-vision-profile');
  }
  html.toggleAttribute('data-differentiate-without-color', values['accessibility.differentiateWithoutColor'] === 'on');
  html.toggleAttribute('data-show-underlines', values['accessibility.showUnderlines'] === true);
  const reduceMotion = values['accessibility.reduceMotion'];
  html.setAttribute(
    'data-motion-preference',
    reduceMotion === 'always' || reduceMotion === 'never' ? reduceMotion : 'system',
  );
  const zoom = values['appearance.zoom'];
  if (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) {
    html.style.setProperty('--zoom-level', String(zoom));
  }
  const terminalFont = values['terminal.fontFamily'];
  if (typeof terminalFont === 'string' && terminalFont.trim().length > 0) {
    html.style.setProperty('--terminal-font-family', terminalFont);
  } else {
    html.style.removeProperty('--terminal-font-family');
  }
  writeFirstPaintTheme(values);
}

const initialCache = typeof localStorage !== 'undefined' ? readCachedValues() : { values: null, revision: 0 };

export const settingsStore = createStore<SettingsState>({
  values: mergeWithDefaults(initialCache.values),
  revision: initialCache.revision,
  loaded: false,
  loading: false,
  error: null,
});

applyThemeToDocument(settingsStore.getState().values);

function persist(values: SettingsMap, revision: number): void {
  writeCachedValues(values, revision);
  applyThemeToDocument(values);
}

export function getSettingValue<T = SettingValue>(key: string): T {
  const state = settingsStore.getState();
  const value = Object.prototype.hasOwnProperty.call(state.values, key) ? state.values[key] : defaultSettingValue(key);
  return value as T;
}

export function getSetting<T = SettingValue>(key: string): T {
  return getSettingValue<T>(key);
}

export function setSettingInState(key: string, value: SettingValue, revision?: number): void {
  const current = settingsStore.getState();
  const values = { ...current.values, [key]: cloneValue(value) };
  const nextRevision = revision ?? current.revision;
  settingsStore.setState({ values, revision: nextRevision });
  persist(values, nextRevision);
}

export async function loadSettings(): Promise<void> {
  const current = settingsStore.getState();
  if (current.loading) return;
  settingsStore.setState({ loading: true });
  try {
    const snapshot = await wsInvoke<SettingsSnapshot>(SETTINGS_RPC.getSettings);
    const values = mergeWithDefaults(snapshot?.values);
    const revision = typeof snapshot?.revision === 'number' ? snapshot.revision : 0;
    settingsStore.setState({ values, revision, loaded: true, loading: false, error: null });
    persist(values, revision);
  } catch (error) {
    settingsStore.setState({
      loading: false,
      error: error instanceof Error ? error.message : 'Could not load settings.',
    });
  }
}

export async function updateSetting(key: string, value: SettingValue): Promise<boolean> {
  const validation = coerceSettingValue(key, value);
  if (!validation.ok || validation.value === undefined) {
    settingsStore.setState({ error: validation.error ?? 'Invalid setting value.' });
    return false;
  }
  const coerced = validation.value;
  const previous = getSettingValue(key);
  const current = settingsStore.getState();
  setSettingInState(key, coerced);
  try {
    const result = await wsInvoke<{ key: string; value: SettingValue; revision?: number }>(
      SETTINGS_RPC.updateSetting,
      { key, value: coerced },
    );
    if (result && typeof result.revision === 'number') {
      settingsStore.setState({ revision: result.revision, error: null });
      writeCachedValues(settingsStore.getState().values, result.revision);
    } else {
      settingsStore.setState({ error: null });
    }
    return true;
  } catch (error) {
    setSettingInState(key, previous, current.revision);
    settingsStore.setState({
      error: error instanceof Error ? error.message : 'Could not save this setting. Try again.',
    });
    return false;
  }
}

export async function resetSetting(key: string): Promise<boolean> {
  const previous = getSettingValue(key);
  const current = settingsStore.getState();
  const fallback = defaultSettingValue(key);
  setSettingInState(key, fallback);
  try {
    const result = await wsInvoke<{ key: string; value: SettingValue; revision?: number }>(
      SETTINGS_RPC.resetSetting,
      { key },
    );
    const value = result && result.value !== undefined ? result.value : fallback;
    setSettingInState(key, value, result?.revision);
    settingsStore.setState({ error: null });
    return true;
  } catch (error) {
    setSettingInState(key, previous, current.revision);
    settingsStore.setState({
      error: error instanceof Error ? error.message : 'Could not save this setting. Try again.',
    });
    return false;
  }
}

let eventSyncStarted = false;

export function startSettingsEventSync(): void {
  if (eventSyncStarted || typeof window === 'undefined') return;
  eventSyncStarted = true;
  onServerEvent((event) => {
    if (event.type === 'setting_changed' || event.type === 'setting_reset') {
      const key = event.key;
      if (typeof key !== 'string') return;
      const value = event.value as SettingValue;
      const revision = typeof event.revision === 'number' ? event.revision : undefined;
      setSettingInState(key, value, revision);
    }
  });
  if (typeof window.matchMedia === 'function') {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    query.addEventListener?.('change', () => {
      const values = settingsStore.getState().values;
      if (values['appearance.theme.mode'] === 'system') applyThemeToDocument(values);
    });
  }
}

export function useSetting<T = SettingValue>(key: string): T {
  return useStore(settingsStore, (state) =>
    (Object.prototype.hasOwnProperty.call(state.values, key) ? state.values[key] : defaultSettingValue(key)) as T,
  );
}

export function useSettingsState<U>(selector: (state: SettingsState) => U): U {
  return useStore(settingsStore, selector);
}
