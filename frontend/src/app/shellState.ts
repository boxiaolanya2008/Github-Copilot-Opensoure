import { createStore, useStore } from '../lib/store';
import { applyThemeToDocument, persistThemeMode, readStoredThemeMode, type ThemeMode } from './theme';

const SIDEBAR_COLLAPSED_KEY = 'copilot-rebuild.sidebarCollapsed';
const RIGHT_PANEL_OPEN_KEY = 'copilot-rebuild.rightPanelOpen';

export interface ShellState {
  sidebarCollapsed: boolean;
  rightPanelOpen: boolean;
  themeMode: ThemeMode;
}

function readStoredFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

function writeStoredFlag(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Optional UI preference cache.
  }
}

const initialThemeMode = readStoredThemeMode();
applyThemeToDocument(initialThemeMode);

export const shellStore = createStore<ShellState>({
  sidebarCollapsed: readStoredFlag(SIDEBAR_COLLAPSED_KEY),
  rightPanelOpen: readStoredFlag(RIGHT_PANEL_OPEN_KEY),
  themeMode: initialThemeMode,
});

export function useShellState<U>(selector: (state: ShellState) => U): U {
  return useStore(shellStore, selector);
}

export function setSidebarCollapsed(collapsed: boolean): void {
  writeStoredFlag(SIDEBAR_COLLAPSED_KEY, collapsed);
  shellStore.setState({ sidebarCollapsed: collapsed });
}

export function toggleSidebar(): void {
  setSidebarCollapsed(!shellStore.getState().sidebarCollapsed);
}

export function setRightPanelOpen(open: boolean): void {
  writeStoredFlag(RIGHT_PANEL_OPEN_KEY, open);
  shellStore.setState({ rightPanelOpen: open });
}

export function toggleRightPanel(): void {
  setRightPanelOpen(!shellStore.getState().rightPanelOpen);
}

const THEME_CYCLE: ThemeMode[] = ['system', 'light', 'dark'];

export function setThemeMode(mode: ThemeMode): void {
  persistThemeMode(mode);
  applyThemeToDocument(mode);
  shellStore.setState({ themeMode: mode });
}

export function cycleThemeMode(): void {
  const current = shellStore.getState().themeMode;
  const next = THEME_CYCLE[(THEME_CYCLE.indexOf(current) + 1) % THEME_CYCLE.length];
  setThemeMode(next);
}

export function syncSystemTheme(): void {
  if (shellStore.getState().themeMode === 'system') {
    applyThemeToDocument('system');
  }
}
