import { createStore, useStore, type EqualityFn } from '@/lib/store';
import { connectSocket, getSocketStatus, onSocketStatus, wsInvoke, type SocketStatus } from '@/protocol/client';

export type { SocketStatus };

export const ONBOARDING_STORAGE_KEY = 'copilot-onboarding';
export const ONBOARDING_STORAGE_VERSION = 2;
export const FIRST_PAINT_THEME_KEY = 'copilot.first-paint-theme.v2';

export type ThemeColorMode = 'light' | 'dark' | 'system';
export type ThemeTone = 'light' | 'dark';
export type ThemeSource = 'github' | 'external';

export interface ThemeState {
  themeName: string;
  mode: ThemeColorMode;
  tone: ThemeTone;
  source: ThemeSource;
  lightTheme: string;
  darkTheme: string;
  colorVisionProfile: string | null;
}

export interface AppAccount {
  id: string;
  login: string;
  name?: string | null;
  avatarUrl?: string | null;
  host?: string | null;
  isActive?: boolean;
}

export type SidebarSelectionKind = 'nav' | 'session' | 'workspace' | 'project' | 'canvas' | 'customize';

export interface SidebarSelection {
  kind: SidebarSelectionKind;
  id: string;
}

export type BootstrapStatus = 'idle' | 'loading' | 'ready' | 'error';
export type SettingsStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface BootstrapResponse {
  values?: Record<string, unknown>;
  userSettings?: Record<string, unknown> | null;
  checksStorageBootstrap?: unknown;
  graphicsCompatibilityMode?: boolean;
}

export interface AppState {
  socketStatus: SocketStatus;
  bootstrapStatus: BootstrapStatus;
  bootstrapError: string | null;
  bootstrapValues: Record<string, string>;
  userSettings: Record<string, unknown> | null;
  graphicsCompatibilityMode: boolean;
  settings: Record<string, unknown>;
  settingsStatus: SettingsStatus;
  settingsError: string | null;
  accounts: AppAccount[];
  activeAccount: AppAccount | null;
  theme: ThemeState;
  hasCompletedOnboarding: boolean;
  sidebarSelection: SidebarSelection | null;
  bootstrap: () => Promise<void>;
  loadSettings: () => Promise<void>;
  updateSetting: (key: string, value: unknown) => Promise<void>;
  setSettings: (settings: Record<string, unknown>) => void;
  setAccounts: (accounts: AppAccount[]) => void;
  setActiveAccount: (account: AppAccount | null) => void;
  setTheme: (patch: Partial<Omit<ThemeState, 'tone'>>) => void;
  setThemeMode: (mode: ThemeColorMode) => void;
  applyTheme: () => void;
  completeOnboarding: () => void;
  resetOnboarding: () => void;
  selectSidebarItem: (kind: SidebarSelectionKind, id: string) => void;
  clearSidebarSelection: () => void;
  saveAppStateValue: (key: string, value: unknown) => Promise<void>;
  mergeAppStateValue: (key: string, value: unknown, baseValue?: unknown) => Promise<string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === 'string' ? error : 'Unknown error';
}

function resolveThemeMode(value: unknown): ThemeColorMode {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}

export function resolveThemeTone(mode: ThemeColorMode): ThemeTone {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

const DEFAULT_THEME: ThemeState = {
  themeName: 'default',
  mode: 'system',
  tone: 'light',
  source: 'github',
  lightTheme: 'light',
  darkTheme: 'dark',
  colorVisionProfile: null,
};

export function applyThemeToDocument(theme: ThemeState): ThemeTone {
  const tone = resolveThemeTone(theme.mode);
  if (typeof document === 'undefined') return tone;
  const root = document.documentElement;
  const variant = tone === 'dark' ? theme.darkTheme : theme.lightTheme;
  const highContrast = variant.endsWith('_high_contrast');
  root.setAttribute('data-theme-source', theme.source);
  root.setAttribute('data-theme-tone', tone);
  root.style.colorScheme = tone;
  if (theme.source === 'github') {
    root.toggleAttribute('data-high-contrast', highContrast);
    root.setAttribute('data-color-mode', tone);
    root.setAttribute(`data-${tone}-theme`, variant);
    root.removeAttribute(`data-${tone === 'dark' ? 'light' : 'dark'}-theme`);
    if (theme.colorVisionProfile) root.setAttribute('data-color-vision-profile', theme.colorVisionProfile);
    else root.removeAttribute('data-color-vision-profile');
  } else {
    root.toggleAttribute('data-high-contrast', highContrast);
    root.removeAttribute('data-color-vision-profile');
  }
  return tone;
}

function readFirstPaintTheme(): Partial<ThemeState> | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(FIRST_PAINT_THEME_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (parsed.mode !== 'light' && parsed.mode !== 'dark' && parsed.mode !== 'system') return null;
    const appearance = parsed.appearance;
    if (!isRecord(appearance)) return null;
    if (appearance.source !== 'github' && appearance.source !== 'external') return null;
    const mode = parsed.mode;
    const themeName = typeof parsed.themeName === 'string' ? parsed.themeName : DEFAULT_THEME.themeName;
    const colorVisionProfile =
      typeof appearance.colorVisionProfile === 'string' ? appearance.colorVisionProfile : null;
    if (appearance.source === 'github') {
      const variants = appearance.variants;
      if (!isRecord(variants) || typeof variants.light !== 'string' || typeof variants.dark !== 'string') return null;
      return {
        themeName,
        mode,
        tone: resolveThemeTone(mode),
        source: 'github',
        lightTheme: variants.light,
        darkTheme: variants.dark,
        colorVisionProfile,
      };
    }
    return {
      themeName,
      mode,
      tone: resolveThemeTone(mode),
      source: 'external',
      colorVisionProfile,
    };
  } catch {
    return null;
  }
}

function writeFirstPaintTheme(theme: ThemeState): void {
  if (typeof localStorage === 'undefined') return;
  const snapshot = {
    themeName: theme.themeName,
    mode: theme.mode,
    backgrounds: {},
    appearance:
      theme.source === 'github'
        ? {
            source: 'github' as const,
            variants: { light: theme.lightTheme, dark: theme.darkTheme },
            ...(theme.colorVisionProfile ? { colorVisionProfile: theme.colorVisionProfile } : {}),
          }
        : { source: 'external' as const, visualMode: 'default' },
  };
  try {
    localStorage.setItem(FIRST_PAINT_THEME_KEY, JSON.stringify(snapshot));
  } catch {
    return;
  }
}

function readOnboardingCompleted(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    const raw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return false;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.state)) return false;
    return parsed.state.hasCompletedOnboarding === true;
  } catch {
    return false;
  }
}

function writeOnboardingCompleted(completed: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({ state: { hasCompletedOnboarding: completed }, version: ONBOARDING_STORAGE_VERSION }),
    );
  } catch {
    return;
  }
}

function parseOnboardingValue(raw: string | undefined): boolean | null {
  if (typeof raw !== 'string') return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'boolean') return parsed;
    if (isRecord(parsed) && isRecord(parsed.state) && typeof parsed.state.hasCompletedOnboarding === 'boolean') {
      return parsed.state.hasCompletedOnboarding;
    }
    if (isRecord(parsed) && typeof parsed.hasCompletedOnboarding === 'boolean') return parsed.hasCompletedOnboarding;
    return null;
  } catch {
    return null;
  }
}

function toStringRecord(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string') {
      result[key] = entry;
      continue;
    }
    if (entry === undefined) continue;
    try {
      result[key] = JSON.stringify(entry);
    } catch {
      continue;
    }
  }
  return result;
}

function toSettingsRecord(value: unknown): Record<string, unknown> {
  if (Array.isArray(value)) {
    const result: Record<string, unknown> = {};
    for (const entry of value) {
      if (isRecord(entry) && typeof entry.key === 'string') result[entry.key] = entry.value;
    }
    return result;
  }
  return isRecord(value) ? { ...value } : {};
}

function normalizeSettingsResponse(response: unknown): Record<string, unknown> {
  if (isRecord(response) && 'settings' in response) return toSettingsRecord(response.settings);
  return toSettingsRecord(response);
}

function createInitialTheme(): ThemeState {
  const stored = readFirstPaintTheme();
  const merged: ThemeState = { ...DEFAULT_THEME, ...(stored ?? {}) };
  return { ...merged, tone: resolveThemeTone(merged.mode) };
}

const initialTheme = createInitialTheme();
if (typeof document !== 'undefined') applyThemeToDocument(initialTheme);

export const appStore = createStore<AppState>(
  {
    socketStatus: getSocketStatus(),
    bootstrapStatus: 'idle',
    bootstrapError: null,
    bootstrapValues: {},
    userSettings: null,
    graphicsCompatibilityMode: false,
    settings: {},
    settingsStatus: 'idle',
    settingsError: null,
    accounts: [],
    activeAccount: null,
    theme: initialTheme,
    hasCompletedOnboarding: readOnboardingCompleted(),
    sidebarSelection: null,

    async bootstrap() {
      appStore.setState({ bootstrapStatus: 'loading', bootstrapError: null });
      try {
        const response = await wsInvoke<BootstrapResponse | null>('bootstrap_app_state', {}, { timeoutMs: 10000 });
        const values = toStringRecord(response?.values);
        const onboarding = parseOnboardingValue(values[ONBOARDING_STORAGE_KEY]);
        if (onboarding !== null) writeOnboardingCompleted(onboarding);
        appStore.setState({
          bootstrapStatus: 'ready',
          bootstrapError: null,
          bootstrapValues: values,
          userSettings: response && isRecord(response.userSettings) ? response.userSettings : null,
          graphicsCompatibilityMode: response?.graphicsCompatibilityMode === true,
          ...(onboarding !== null ? { hasCompletedOnboarding: onboarding } : {}),
        });
      } catch (error) {
        appStore.setState({ bootstrapStatus: 'error', bootstrapError: describeError(error) });
      }
    },

    async loadSettings() {
      appStore.setState({ settingsStatus: 'loading', settingsError: null });
      try {
        const response = await wsInvoke<unknown>('get_settings', {}, { timeoutMs: 10000 });
        appStore.setState({
          settings: normalizeSettingsResponse(response),
          settingsStatus: 'ready',
          settingsError: null,
        });
      } catch (error) {
        appStore.setState({ settingsStatus: 'error', settingsError: describeError(error) });
      }
    },

    async updateSetting(key, value) {
      const previous = appStore.getState().settings;
      appStore.setState({ settings: { ...previous, [key]: value } });
      try {
        await wsInvoke('update_setting', { key, value });
      } catch (error) {
        appStore.setState({ settings: previous });
        throw error;
      }
    },

    setSettings(settings) {
      appStore.setState({ settings: { ...settings }, settingsStatus: 'ready', settingsError: null });
    },

    setAccounts(accounts) {
      const current = appStore.getState().activeAccount;
      const matched = current
        ? accounts.find((account) => account.id === current.id) ?? null
        : accounts.find((account) => account.isActive) ?? null;
      appStore.setState({ accounts, activeAccount: matched });
    },

    setActiveAccount(account) {
      if (!account) {
        appStore.setState({ activeAccount: null });
        return;
      }
      const accounts = appStore.getState().accounts;
      const exists = accounts.some((item) => item.id === account.id);
      appStore.setState({
        activeAccount: account,
        accounts: exists ? accounts.map((item) => (item.id === account.id ? { ...item, ...account } : item)) : [...accounts, account],
      });
    },

    setTheme(patch) {
      const previous = appStore.getState().theme;
      const next: ThemeState = { ...previous, ...patch };
      next.tone = applyThemeToDocument(next);
      writeFirstPaintTheme(next);
      appStore.setState({ theme: next });
    },

    setThemeMode(mode) {
      appStore.getState().setTheme({ mode });
    },

    applyTheme() {
      const current = appStore.getState().theme;
      const tone = applyThemeToDocument(current);
      if (tone !== current.tone) appStore.setState({ theme: { ...current, tone } });
      writeFirstPaintTheme({ ...current, tone });
    },

    completeOnboarding() {
      writeOnboardingCompleted(true);
      appStore.setState({ hasCompletedOnboarding: true });
    },

    resetOnboarding() {
      writeOnboardingCompleted(false);
      appStore.setState({ hasCompletedOnboarding: false });
    },

    selectSidebarItem(kind, id) {
      appStore.setState({ sidebarSelection: { kind, id } });
    },

    clearSidebarSelection() {
      appStore.setState({ sidebarSelection: null });
    },

    async saveAppStateValue(key, value) {
      const serialized = typeof value === 'string' ? value : JSON.stringify(value);
      await wsInvoke('set_app_state_value', { key, value: serialized });
      appStore.setState({ bootstrapValues: { ...appStore.getState().bootstrapValues, [key]: serialized } });
    },

    async mergeAppStateValue(key, value, baseValue) {
      const serialized = typeof value === 'string' ? value : JSON.stringify(value);
      const params: Record<string, unknown> = { key, value: serialized };
      if (baseValue !== undefined) {
        params.baseValue = typeof baseValue === 'string' ? baseValue : JSON.stringify(baseValue);
      }
      const merged = await wsInvoke<string>('set_app_state_value_merged', params);
      appStore.setState({ bootstrapValues: { ...appStore.getState().bootstrapValues, [key]: merged } });
      return merged;
    },
  },
  'AppStore',
);

onSocketStatus((status) => {
  appStore.setState({ socketStatus: status });
});

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onColorSchemeChange = (): void => {
    if (appStore.getState().theme.mode === 'system') appStore.getState().applyTheme();
  };
  if (typeof media.addEventListener === 'function') media.addEventListener('change', onColorSchemeChange);
}

export async function initializeAppStore(): Promise<void> {
  connectSocket();
  await appStore.getState().bootstrap();
  await appStore.getState().loadSettings();
}

export function selectActiveAccount(state: AppState): AppAccount | null {
  return state.activeAccount;
}

export function selectIsConnected(state: AppState): boolean {
  return state.socketStatus === 'open';
}

export function selectSetting<T = unknown>(key: string): (state: AppState) => T | undefined {
  return (state) => state.settings[key] as T | undefined;
}

const identity = <T extends object>(state: T): T => state;

export function useAppStore(): AppState;
export function useAppStore<U>(selector: (state: AppState) => U, isEqual?: EqualityFn<U>): U;
export function useAppStore<U>(selector?: (state: AppState) => U, isEqual?: EqualityFn<U>): U | AppState {
  return useStore(appStore, selector ?? (identity as (state: AppState) => U), isEqual);
}
