import { useEffect } from 'react';
import { createStore, useStore, type EqualityFn, type Store } from '@/lib/store';
import { uid } from '@/lib/utils';
import { isDesktopRuntime } from '@/lib/native';
import { wsInvoke } from '@/protocol/client';

export type ViewHeaderTone = 'default' | (string & {});

export type QuickOpenIntent =
  | 'add-github-repo'
  | 'go-to-file'
  | 'open-canvas'
  | 'resume-session-by-id'
  | 'start-from-canvas'
  | 'bulk-actions'
  | (string & {});

export interface PaletteIntents {
  openCreateIssue: boolean;
}

export interface RightPanelState {
  isOpen: boolean;
  tab: string | null;
}

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface UiToast {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
  durationMs: number;
  createdAt: number;
}

export type ToastInput = Omit<Partial<UiToast>, 'id' | 'createdAt'> & { title: string };

export interface UiState {
  isSidebarCollapsed: boolean;
  isPanelPresentMode: boolean;
  isFullscreen: boolean;
  isAppWindowActive: boolean;
  viewHeaderTone: ViewHeaderTone;
  isFeedbackRequested: boolean;
  createProjectMode: string | null;
  showQuickOpen: boolean;
  quickOpenInitialValue: string | null;
  quickOpenIntent: QuickOpenIntent | null;
  quickOpenFileRepository: unknown;
  quickOpenFileWorkspace: unknown;
  quickOpenCanvasTarget: unknown;
  quickOpenCanvasStartOptions: unknown;
  quickOpenCanvasPageRequested: boolean;
  quickOpenBulkActions: unknown;
  quickOpenResourceEnvironmentRequest: unknown;
  quickOpenCommandChoice: unknown;
  quickOpenBulkActionsPage: unknown;
  paletteIntents: PaletteIntents;
  showKeyboardShortcuts: boolean;
  showAbout: boolean;
  showInstallCanvas: boolean;
  showCredits: boolean;
  showLicenseNotices: boolean;
  showPerformanceReport: boolean;
  showSessionUsage: boolean;
  sessionUsageSessionId: string | null;
  keyboardShortcutsContexts: string[];
  rightPanel: RightPanelState;
  toasts: UiToast[];
  setCreateProjectMode: (mode: string | null) => void;
  setShowQuickOpen: (open: boolean) => void;
  openCommandPalette: (initialValue?: string | null, intent?: QuickOpenIntent | null) => void;
  openQuickOpenBulkActions: (page: unknown) => void;
  openQuickOpenCommandChoice: (choice: unknown) => void;
  closeCommandPalette: () => void;
  toggleCommandPalette: () => void;
  clearQuickOpenInitialValue: () => void;
  setQuickOpenIntent: (intent: QuickOpenIntent | null) => void;
  setQuickOpenFileRepository: (repository: unknown) => void;
  setQuickOpenFileWorkspace: (workspace: unknown) => void;
  setQuickOpenCanvasTarget: (target: unknown) => void;
  setQuickOpenCanvasStartOptions: (options: unknown) => void;
  setQuickOpenCanvasPageRequested: (requested: boolean) => void;
  setQuickOpenBulkActions: (bulkActions: unknown) => void;
  setQuickOpenResourceEnvironmentRequest: (request: unknown) => void;
  setQuickOpenCommandChoice: (choice: unknown) => void;
  setQuickOpenBulkActionsPage: (page: unknown) => void;
  setPaletteIntent: (key: keyof PaletteIntents, value: boolean) => void;
  setShowKeyboardShortcuts: (show: boolean, contexts?: string[]) => void;
  setShowAbout: (show: boolean) => void;
  setShowInstallCanvas: (show: boolean) => void;
  setShowCredits: (show: boolean) => void;
  setShowLicenseNotices: (show: boolean) => void;
  setShowPerformanceReport: (show: boolean) => void;
  setShowSessionUsage: (show: boolean) => void;
  openSessionUsageDialog: (sessionId: string) => void;
  setAppWindowActive: (active: boolean) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
  revealSidebar: () => boolean;
  takeSidebarReveal: () => boolean;
  reconcileSidebarCollapseForOnboarding: (hasCompletedOnboarding: boolean) => void;
  setFullscreen: (fullscreen: boolean) => void;
  setPanelPresentMode: (present: boolean) => void;
  setViewHeaderTone: (tone: ViewHeaderTone) => void;
  requestShellFeedback: () => void;
  openRightPanel: (tab?: string | null) => void;
  closeRightPanel: () => void;
  toggleRightPanel: (tab?: string | null) => void;
  setRightPanelTab: (tab: string | null) => void;
  pushToast: (toast: ToastInput) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

const DEFAULT_RIGHT_PANEL: RightPanelState = { isOpen: false, tab: null };

function initialSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('sidebar') === 'collapsed';
  } catch {
    return false;
  }
}

function applyFullscreenAttribute(fullscreen: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.toggleAttribute('data-fullscreen', fullscreen);
}

const initialFullscreen = false;
applyFullscreenAttribute(initialFullscreen);
let sidebarRevealPending = false;

export const uiStore: Store<UiState> = createStore<UiState>(
  {
    isSidebarCollapsed: initialSidebarCollapsed(),
    isPanelPresentMode: false,
    isFullscreen: initialFullscreen,
    isAppWindowActive: true,
    viewHeaderTone: 'default',
    isFeedbackRequested: false,
    createProjectMode: null,
    showQuickOpen: false,
    quickOpenInitialValue: null,
    quickOpenIntent: null,
    quickOpenFileRepository: null,
    quickOpenFileWorkspace: null,
    quickOpenCanvasTarget: null,
    quickOpenCanvasStartOptions: null,
    quickOpenCanvasPageRequested: false,
    quickOpenBulkActions: null,
    quickOpenResourceEnvironmentRequest: null,
    quickOpenCommandChoice: null,
    quickOpenBulkActionsPage: null,
    paletteIntents: { openCreateIssue: false },
    showKeyboardShortcuts: false,
    showAbout: false,
    showInstallCanvas: false,
    showCredits: false,
    showLicenseNotices: false,
    showPerformanceReport: false,
    showSessionUsage: false,
    sessionUsageSessionId: null,
    keyboardShortcutsContexts: ['global'],
    rightPanel: DEFAULT_RIGHT_PANEL,
    toasts: [],

    setCreateProjectMode(mode) {
      uiStore.setState({ createProjectMode: mode });
    },

    setShowQuickOpen(open) {
      uiStore.setState(open ? { showQuickOpen: true } : { showQuickOpen: false, quickOpenFileRepository: null, quickOpenFileWorkspace: null });
    },

    openCommandPalette(initialValue = null, intent = null) {
      uiStore.setState({
        showQuickOpen: true,
        ...(initialValue !== undefined && initialValue !== null ? { quickOpenInitialValue: initialValue } : {}),
        ...(intent !== undefined && intent !== null ? { quickOpenIntent: intent } : {}),
      });
    },

    openQuickOpenBulkActions(page) {
      const state = uiStore.getState();
      if (state.showQuickOpen) {
        state.setQuickOpenBulkActionsPage(page);
        return;
      }
      state.setQuickOpenBulkActions(page);
      state.setQuickOpenIntent('bulk-actions');
      state.setShowQuickOpen(true);
    },

    openQuickOpenCommandChoice(choice) {
      const state = uiStore.getState();
      state.setQuickOpenCommandChoice(choice);
      state.setShowQuickOpen(true);
    },

    closeCommandPalette() {
      uiStore.getState().setShowQuickOpen(false);
    },

    toggleCommandPalette() {
      if (uiStore.getState().showQuickOpen) uiStore.getState().closeCommandPalette();
      else uiStore.getState().openCommandPalette();
    },

    clearQuickOpenInitialValue() {
      uiStore.setState({ quickOpenInitialValue: null });
    },

    setQuickOpenIntent(intent) {
      uiStore.setState({ quickOpenIntent: intent });
    },

    setQuickOpenFileRepository(repository) {
      uiStore.setState({ quickOpenFileRepository: repository });
    },

    setQuickOpenFileWorkspace(workspace) {
      uiStore.setState({ quickOpenFileWorkspace: workspace });
    },

    setQuickOpenCanvasTarget(target) {
      uiStore.setState({ quickOpenCanvasTarget: target });
    },

    setQuickOpenCanvasStartOptions(options) {
      uiStore.setState({ quickOpenCanvasStartOptions: options });
    },

    setQuickOpenCanvasPageRequested(requested) {
      uiStore.setState({ quickOpenCanvasPageRequested: requested });
    },

    setQuickOpenBulkActions(bulkActions) {
      uiStore.setState({ quickOpenBulkActions: bulkActions });
    },

    setQuickOpenResourceEnvironmentRequest(request) {
      uiStore.setState({ quickOpenResourceEnvironmentRequest: request });
    },

    setQuickOpenCommandChoice(choice) {
      uiStore.setState({ quickOpenCommandChoice: choice });
    },

    setQuickOpenBulkActionsPage(page) {
      uiStore.setState({ quickOpenBulkActionsPage: page });
    },

    setPaletteIntent(key, value) {
      uiStore.setState((state) => ({ paletteIntents: { ...state.paletteIntents, [key]: value } }));
    },

    setShowKeyboardShortcuts(show, contexts) {
      uiStore.setState({
        showKeyboardShortcuts: show,
        keyboardShortcutsContexts: show ? [...(contexts ?? ['global'])] : ['global'],
      });
    },

    setShowAbout(show) {
      uiStore.setState({ showAbout: show });
    },

    setShowInstallCanvas(show) {
      uiStore.setState({ showInstallCanvas: show });
    },

    setShowCredits(show) {
      uiStore.setState({ showCredits: show });
    },

    setShowLicenseNotices(show) {
      uiStore.setState({ showLicenseNotices: show });
    },

    setShowPerformanceReport(show) {
      uiStore.setState({ showPerformanceReport: show });
    },

    setShowSessionUsage(show) {
      uiStore.setState({ showSessionUsage: show });
    },

    openSessionUsageDialog(sessionId) {
      uiStore.setState({ showSessionUsage: true, sessionUsageSessionId: sessionId });
    },

    setAppWindowActive(active) {
      if (uiStore.getState().isAppWindowActive !== active) uiStore.setState({ isAppWindowActive: active });
    },

    setSidebarCollapsed(collapsed) {
      if (uiStore.getState().isSidebarCollapsed !== collapsed) uiStore.setState({ isSidebarCollapsed: collapsed });
    },

    toggleSidebar() {
      uiStore.setState((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed }));
    },

    revealSidebar() {
      const wasCollapsed = uiStore.getState().isSidebarCollapsed;
      if (wasCollapsed) {
        sidebarRevealPending = true;
        uiStore.setState({ isSidebarCollapsed: false });
      }
      return wasCollapsed;
    },

    takeSidebarReveal() {
      const revealed = sidebarRevealPending;
      sidebarRevealPending = false;
      return revealed;
    },

    reconcileSidebarCollapseForOnboarding(hasCompletedOnboarding) {
      uiStore.setState({ isSidebarCollapsed: !hasCompletedOnboarding || initialSidebarCollapsed() });
    },

    setFullscreen(fullscreen) {
      if (uiStore.getState().isFullscreen === fullscreen) return;
      uiStore.setState({ isFullscreen: fullscreen });
    },

    setPanelPresentMode(present) {
      if (uiStore.getState().isPanelPresentMode !== present) uiStore.setState({ isPanelPresentMode: present });
    },

    setViewHeaderTone(tone) {
      if (uiStore.getState().viewHeaderTone !== tone) uiStore.setState({ viewHeaderTone: tone });
    },

    requestShellFeedback() {
      uiStore.setState({ isFeedbackRequested: true, isSidebarCollapsed: false });
    },

    openRightPanel(tab = null) {
      const current = uiStore.getState().rightPanel;
      uiStore.setState({ rightPanel: { isOpen: true, tab: tab ?? current.tab } });
    },

    closeRightPanel() {
      if (!uiStore.getState().rightPanel.isOpen) return;
      uiStore.setState((state) => ({ rightPanel: { ...state.rightPanel, isOpen: false } }));
    },

    toggleRightPanel(tab = null) {
      const current = uiStore.getState().rightPanel;
      if (current.isOpen && (tab === null || tab === current.tab)) {
        uiStore.getState().closeRightPanel();
        return;
      }
      uiStore.setState({ rightPanel: { isOpen: true, tab: tab ?? current.tab } });
    },

    setRightPanelTab(tab) {
      const current = uiStore.getState().rightPanel;
      if (current.tab === tab && current.isOpen) return;
      uiStore.setState({ rightPanel: { isOpen: true, tab } });
    },

    pushToast(toast) {
      const entry: UiToast = {
        id: uid('toast'),
        title: toast.title,
        description: toast.description,
        tone: toast.tone ?? 'info',
        durationMs: toast.durationMs ?? 4000,
        createdAt: Date.now(),
      };
      uiStore.setState((state) => ({ toasts: [...state.toasts, entry] }));
      return entry.id;
    },

    dismissToast(id) {
      const toasts = uiStore.getState().toasts;
      if (!toasts.some((toast) => toast.id === id)) return;
      uiStore.setState({ toasts: toasts.filter((toast) => toast.id !== id) });
    },

    clearToasts() {
      if (uiStore.getState().toasts.length === 0) return;
      uiStore.setState({ toasts: [] });
    },
  },
  'UiStore',
);

let lastFullscreen = initialFullscreen;
uiStore.subscribe((state, previous) => {
  if (state.isFeedbackRequested && state.isSidebarCollapsed && !previous.isSidebarCollapsed) {
    uiStore.setState({ isFeedbackRequested: false });
  }
  if (state.isFullscreen !== lastFullscreen) {
    lastFullscreen = state.isFullscreen;
    applyFullscreenAttribute(state.isFullscreen);
  }
});

export function useFeedbackRequest(callback: () => void): void {
  const requested = useStore(uiStore, (state) => state.isFeedbackRequested);
  const collapsed = useStore(uiStore, (state) => state.isSidebarCollapsed);
  useEffect(() => {
    if (!requested || collapsed) return;
    uiStore.setState({ isFeedbackRequested: false });
    callback();
  }, [requested, collapsed, callback]);
}

export function initializeAppWindowActivity(onActivityChange?: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let disposed = false;
  let lastActive: boolean | null = null;
  const update = (active: boolean): void => {
    if (disposed) return;
    uiStore.getState().setAppWindowActive(active);
    if (lastActive !== null && lastActive !== active) onActivityChange?.();
    lastActive = active;
  };
  const detect = (): boolean => document.visibilityState === 'visible' && document.hasFocus();
  const onFocus = (): void => update(true);
  const onBlur = (): void => update(false);
  const onVisibilityChange = (): void => update(detect());
  window.addEventListener('focus', onFocus);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);
  update(detect());
  if (isDesktopRuntime()) {
    void wsInvoke<boolean>('get_app_window_activity')
      .then((active) => {
        if (typeof active === 'boolean') update(active);
      })
      .catch(() => {});
  }
  return () => {
    disposed = true;
    window.removeEventListener('focus', onFocus);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

export function selectToasts(state: UiState): UiToast[] {
  return state.toasts;
}

export function selectRightPanel(state: UiState): RightPanelState {
  return state.rightPanel;
}

const identity = <T extends object>(state: T): T => state;

export function useUiStore(): UiState;
export function useUiStore<U>(selector: (state: UiState) => U, isEqual?: EqualityFn<U>): U;
export function useUiStore<U>(selector?: (state: UiState) => U, isEqual?: EqualityFn<U>): U | UiState {
  return useStore(uiStore, selector ?? (identity as (state: UiState) => U), isEqual);
}
