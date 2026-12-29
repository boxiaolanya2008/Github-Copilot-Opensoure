import { createStore, createStoreHook, type Store } from '../lib/store';
import { uid } from '../lib/utils';

export type RightPanelTab = 'changes' | 'terminal' | 'browser' | 'preview' | 'context' | (string & {});

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  tone: ToastTone;
  message: string;
  detail?: string;
  createdAt: number;
  durationMs: number;
}

export interface ToastInput {
  tone?: ToastTone;
  message: string;
  detail?: string;
  durationMs?: number;
}

export interface UiState {
  commandPaletteOpen: boolean;
  quickOpenOpen: boolean;
  rightPanelOpen: boolean;
  rightPanelTab: RightPanelTab;
  rightPanelWidth: number;
  mobileSidebarOpen: boolean;
  activeDialog: string | null;
  toasts: ToastItem[];
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  toggleCommandPalette: () => void;
  openQuickOpen: () => void;
  closeQuickOpen: () => void;
  toggleQuickOpen: () => void;
  openRightPanel: (tab?: RightPanelTab) => void;
  closeRightPanel: () => void;
  toggleRightPanel: (tab?: RightPanelTab) => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  setRightPanelWidth: (width: number) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  toggleMobileSidebar: () => void;
  openDialog: (dialogId: string) => void;
  closeDialog: (dialogId?: string) => void;
  pushToast: (input: ToastInput) => string;
  dismissToast: (toastId: string) => void;
  clearToasts: () => void;
}

export const DEFAULT_RIGHT_PANEL_TAB: RightPanelTab = 'changes';
export const DEFAULT_RIGHT_PANEL_WIDTH = 420;
export const MIN_RIGHT_PANEL_WIDTH = 280;
export const MAX_RIGHT_PANEL_WIDTH = 900;
export const DEFAULT_TOAST_DURATION_MS = 5000;
export const ERROR_TOAST_DURATION_MS = 8000;

const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clampPanelWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_RIGHT_PANEL_WIDTH;
  return Math.min(MAX_RIGHT_PANEL_WIDTH, Math.max(MIN_RIGHT_PANEL_WIDTH, Math.round(width)));
}

function clearToastTimer(toastId: string): void {
  const timer = toastTimers.get(toastId);
  if (timer !== undefined) {
    clearTimeout(timer);
    toastTimers.delete(toastId);
  }
}

function scheduleToastTimer(toastId: string, durationMs: number): void {
  if (durationMs <= 0) return;
  clearToastTimer(toastId);
  toastTimers.set(
    toastId,
    setTimeout(() => {
      toastTimers.delete(toastId);
      const current = uiStore.getState();
      if (current.toasts.some((toast) => toast.id === toastId)) {
        uiStore.setState({ toasts: current.toasts.filter((toast) => toast.id !== toastId) });
      }
    }, durationMs),
  );
}

const store: Store<UiState> = createStore<UiState>(
  (set, get) => ({
    commandPaletteOpen: false,
    quickOpenOpen: false,
    rightPanelOpen: false,
    rightPanelTab: DEFAULT_RIGHT_PANEL_TAB,
    rightPanelWidth: DEFAULT_RIGHT_PANEL_WIDTH,
    mobileSidebarOpen: false,
    activeDialog: null,
    toasts: [],

    openCommandPalette: () => set({ commandPaletteOpen: true, quickOpenOpen: false }),
    closeCommandPalette: () => set({ commandPaletteOpen: false }),
    toggleCommandPalette: () => {
      const open = !get().commandPaletteOpen;
      set(open ? { commandPaletteOpen: true, quickOpenOpen: false } : { commandPaletteOpen: false });
    },

    openQuickOpen: () => set({ quickOpenOpen: true, commandPaletteOpen: false }),
    closeQuickOpen: () => set({ quickOpenOpen: false }),
    toggleQuickOpen: () => {
      const open = !get().quickOpenOpen;
      set(open ? { quickOpenOpen: true, commandPaletteOpen: false } : { quickOpenOpen: false });
    },

    openRightPanel: (tab) =>
      set(tab === undefined ? { rightPanelOpen: true } : { rightPanelOpen: true, rightPanelTab: tab }),
    closeRightPanel: () => set({ rightPanelOpen: false }),
    toggleRightPanel: (tab) => {
      if (get().rightPanelOpen && (tab === undefined || tab === get().rightPanelTab)) {
        set({ rightPanelOpen: false });
        return;
      }
      set(tab === undefined ? { rightPanelOpen: true } : { rightPanelOpen: true, rightPanelTab: tab });
    },
    setRightPanelTab: (tab) => {
      if (get().rightPanelTab !== tab || !get().rightPanelOpen) set({ rightPanelTab: tab, rightPanelOpen: true });
    },
    setRightPanelWidth: (width) => {
      const next = clampPanelWidth(width);
      if (get().rightPanelWidth !== next) set({ rightPanelWidth: next });
    },

    setMobileSidebarOpen: (open) => {
      if (get().mobileSidebarOpen !== open) set({ mobileSidebarOpen: open });
    },
    toggleMobileSidebar: () => set({ mobileSidebarOpen: !get().mobileSidebarOpen }),

    openDialog: (dialogId) => set({ activeDialog: dialogId }),
    closeDialog: (dialogId) => {
      const active = get().activeDialog;
      if (active === null) return;
      if (dialogId !== undefined && active !== dialogId) return;
      set({ activeDialog: null });
    },

    pushToast: (input) => {
      const tone = input.tone ?? 'info';
      const durationMs = input.durationMs ?? (tone === 'error' ? ERROR_TOAST_DURATION_MS : DEFAULT_TOAST_DURATION_MS);
      const toast: ToastItem = {
        id: uid('toast'),
        tone,
        message: input.message,
        ...(input.detail !== undefined ? { detail: input.detail } : {}),
        createdAt: Date.now(),
        durationMs,
      };
      set({ toasts: [...get().toasts, toast] });
      scheduleToastTimer(toast.id, durationMs);
      return toast.id;
    },
    dismissToast: (toastId) => {
      clearToastTimer(toastId);
      const current = get().toasts;
      if (current.some((toast) => toast.id === toastId)) {
        set({ toasts: current.filter((toast) => toast.id !== toastId) });
      }
    },
    clearToasts: () => {
      for (const toast of get().toasts) clearToastTimer(toast.id);
      if (get().toasts.length > 0) set({ toasts: [] });
    },
  }),
  {
    name: 'UiStore',
    persist: {
      key: 'ui',
      version: 1,
      partialize: (state) => ({
        rightPanelTab: state.rightPanelTab,
        rightPanelWidth: state.rightPanelWidth,
      }),
      merge: (persisted, current) => ({
        ...current,
        ...persisted,
        rightPanelWidth: clampPanelWidth(
          typeof persisted.rightPanelWidth === 'number' ? persisted.rightPanelWidth : current.rightPanelWidth,
        ),
      }),
    },
  },
);

export const uiStore = store;

export const useUiStore = createStoreHook(store);

export const selectCommandPaletteOpen = (state: UiState): boolean => state.commandPaletteOpen;
export const selectQuickOpenOpen = (state: UiState): boolean => state.quickOpenOpen;
export const selectRightPanel = (state: UiState): { open: boolean; tab: RightPanelTab; width: number } => ({
  open: state.rightPanelOpen,
  tab: state.rightPanelTab,
  width: state.rightPanelWidth,
});
export const selectToasts = (state: UiState): ToastItem[] => state.toasts;

export function pushToast(input: ToastInput): string {
  return store.getState().pushToast(input);
}

export function dismissToast(toastId: string): void {
  store.getState().dismissToast(toastId);
}

export function openRightPanel(tab?: RightPanelTab): void {
  store.getState().openRightPanel(tab);
}

export function closeRightPanel(): void {
  store.getState().closeRightPanel();
}
