import type { BootstrapData } from '@shared/protocol';
import {
  PERSIST_KEY_PREFIX,
  browserStorage,
  createStore,
  createStoreHook,
  errorMessage,
  type Store,
} from '../lib/store';
import { getTransportStatus, invoke, subscribeTransportStatus, type TransportStatus } from '../lib/transport';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const THEME_STORAGE_KEY = `${PERSIST_KEY_PREFIX}theme`;
const ONBOARDED_STORAGE_KEY = `${PERSIST_KEY_PREFIX}onboarded`;
const APP_PERSIST_KEY = 'app';
const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)';

export interface AppState {
  connection: TransportStatus;
  bootstrap: BootstrapData | null;
  loading: boolean;
  error: string | null;
  bootstrapUpdatedAt: number | null;
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  sidebarCollapsed: boolean;
  loadBootstrap: () => Promise<void>;
  applyBootstrap: (data: BootstrapData) => void;
  clearError: () => void;
  setTheme: (theme: ThemePreference) => void;
  toggleTheme: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
}

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

function mediaQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(SYSTEM_DARK_QUERY);
}

function systemPrefersDark(): boolean {
  return mediaQuery()?.matches ?? false;
}

function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark() ? 'dark' : 'light';
  return preference;
}

function readStoredTheme(): ThemePreference {
  const storage = browserStorage();
  if (!storage) return 'system';
  try {
    const raw = storage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(raw) ? raw : 'system';
  } catch {
    return 'system';
  }
}

function writeStoredTheme(theme: ThemePreference): void {
  const storage = browserStorage();
  try {
    storage?.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Theme still applies to the current document when storage is unavailable.
  }
}

function applyDocumentTheme(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
}

function syncOnboardedFlag(completed: boolean): void {
  try {
    browserStorage()?.setItem(ONBOARDED_STORAGE_KEY, String(completed));
  } catch {
    // Onboarding flag is a convenience mirror of bootstrap state.
  }
}

const initialTheme = readStoredTheme();

export const darkModeListeners = new Set<(dark: boolean) => void>();

function notifyDarkMode(resolved: ResolvedTheme): void {
  const dark = resolved === 'dark';
  for (const listener of darkModeListeners) listener(dark);
}

let inflightBootstrap: Promise<void> | null = null;
let mediaListenerBound = false;

const store: Store<AppState> = createStore<AppState>(
  (set, get) => {
    const commitTheme = (theme: ThemePreference): void => {
      const resolved = resolveTheme(theme);
      set({ theme, resolvedTheme: resolved });
      writeStoredTheme(theme);
      applyDocumentTheme(resolved);
      notifyDarkMode(resolved);
    };

    const applyBootstrap = (data: BootstrapData): void => {
      set({ bootstrap: data, loading: false, error: null, bootstrapUpdatedAt: Date.now() });
      const completed = data.onboarding?.completed ?? data.settings?.['onboarding.completed'] === true;
      syncOnboardedFlag(completed);

      const settingsTheme = data.settings?.['appearance.theme.mode'];
      const hasExplicitTheme = browserStorage()?.getItem(THEME_STORAGE_KEY) != null;
      if (!hasExplicitTheme && isThemePreference(settingsTheme) && settingsTheme !== get().theme) {
        commitTheme(settingsTheme);
      }
    };

    const loadBootstrap = async (): Promise<void> => {
      if (inflightBootstrap) return inflightBootstrap;
      set({ loading: true, error: null });
      inflightBootstrap = invoke<BootstrapData>('app.bootstrap')
        .then((data) => {
          applyBootstrap(data);
        })
        .catch((err: unknown) => {
          set({ loading: false, error: errorMessage(err) });
        })
        .finally(() => {
          inflightBootstrap = null;
        });
      return inflightBootstrap;
    };

    return {
      connection: getTransportStatus(),
      bootstrap: null,
      loading: false,
      error: null,
      bootstrapUpdatedAt: null,
      theme: initialTheme,
      resolvedTheme: resolveTheme(initialTheme),
      sidebarCollapsed: false,
      loadBootstrap,
      applyBootstrap,
      clearError: () => set({ error: null }),
      setTheme: commitTheme,
      toggleTheme: () => {
        const next: ThemePreference = resolveTheme(get().theme) === 'dark' ? 'light' : 'dark';
        commitTheme(next);
      },
      setSidebarCollapsed: (collapsed) => {
        if (get().sidebarCollapsed !== collapsed) set({ sidebarCollapsed: collapsed });
      },
      toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
    };
  },
  {
    name: 'AppStore',
    persist: {
      key: APP_PERSIST_KEY,
      version: 1,
      partialize: (state) => ({ sidebarCollapsed: state.sidebarCollapsed }),
    },
  },
);

subscribeTransportStatus((connection) => store.setState({ connection }));

function handleSystemThemeChange(): void {
  if (store.getState().theme !== 'system') return;
  const resolved = resolveTheme('system');
  if (resolved === store.getState().resolvedTheme) return;
  store.setState({ resolvedTheme: resolved });
  applyDocumentTheme(resolved);
  notifyDarkMode(resolved);
}

if (!mediaListenerBound) {
  mediaListenerBound = true;
  const query = mediaQuery();
  if (query) {
    if (typeof query.addEventListener === 'function') query.addEventListener('change', handleSystemThemeChange);
    else if (typeof query.addListener === 'function') query.addListener(handleSystemThemeChange);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const theme = isThemePreference(event.newValue) ? event.newValue : 'system';
      const resolved = resolveTheme(theme);
      store.setState({ theme, resolvedTheme: resolved });
      applyDocumentTheme(resolved);
      notifyDarkMode(resolved);
    });
  }
}

applyDocumentTheme(store.getState().resolvedTheme);

export const appStore = store;

export const useAppStore = createStoreHook(store);

export const selectThemePreference = (state: AppState): ThemePreference => state.theme;
export const selectResolvedTheme = (state: AppState): ResolvedTheme => state.resolvedTheme;
export const selectSidebarCollapsed = (state: AppState): boolean => state.sidebarCollapsed;
export const selectBootstrapReady = (state: AppState): boolean => state.bootstrap !== null;

export function setAppTheme(theme: ThemePreference): void {
  store.getState().setTheme(theme);
}

export function setSidebarCollapsed(collapsed: boolean): void {
  store.getState().setSidebarCollapsed(collapsed);
}

export function loadBootstrap(): Promise<void> {
  return store.getState().loadBootstrap();
}

Object.assign(store, { loadBootstrap });
