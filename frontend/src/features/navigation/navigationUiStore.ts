import { createStore, useStore } from '@/lib/store';

export const SIDEBAR_VISIBLE_STORAGE_KEY = 'copilot-rebuild.sidebarVisible';

export interface NavigationUiState {
  sidebarVisible: boolean;
}

function readSidebarVisible(): boolean {
  if (typeof localStorage === 'undefined') return true;
  try {
    return localStorage.getItem(SIDEBAR_VISIBLE_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

const navigationUiStore = createStore<NavigationUiState>({ sidebarVisible: readSidebarVisible() });

function persistSidebarVisible(visible: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SIDEBAR_VISIBLE_STORAGE_KEY, String(visible));
  } catch {
    return;
  }
}

export function getSidebarVisible(): boolean {
  return navigationUiStore.getState().sidebarVisible;
}

export function setSidebarVisible(visible: boolean): void {
  persistSidebarVisible(visible);
  navigationUiStore.setState({ sidebarVisible: visible });
}

export function toggleSidebar(): void {
  setSidebarVisible(!getSidebarVisible());
}

export function useSidebarVisible(): boolean {
  return useStore(navigationUiStore, (state) => state.sidebarVisible);
}
