import { createStore, useStore } from '@/lib/store';

export interface NavigationUiState {
  commandPaletteOpen: boolean;
}

export const navigationUiStore = createStore<NavigationUiState>({ commandPaletteOpen: false });

export function openCommandPalette(): void {
  navigationUiStore.setState({ commandPaletteOpen: true });
}

export function closeCommandPalette(): void {
  navigationUiStore.setState({ commandPaletteOpen: false });
}

export function toggleCommandPalette(): void {
  navigationUiStore.setState((state) => ({ commandPaletteOpen: !state.commandPaletteOpen }));
}

export function useCommandPaletteOpen(): boolean {
  return useStore(navigationUiStore, (state) => state.commandPaletteOpen);
}

export const NAVIGATION_EVENTS = {
  toggleSidebar: 'copilot:toggle-sidebar',
  navigateSession: 'copilot:navigate-session',
  jumpSession: 'copilot:jump-session',
  jumpUnreadSession: 'copilot:jump-unread-session',
  openKeyboardShortcuts: 'copilot:open-keyboard-shortcuts',
} as const;

export type NavigationEventName = (typeof NAVIGATION_EVENTS)[keyof typeof NAVIGATION_EVENTS];
