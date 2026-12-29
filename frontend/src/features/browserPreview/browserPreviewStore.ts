import { createStore, useStore } from '@/lib/store';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import {
  BROWSER_COMMANDS,
  BROWSER_ZOOM_MAX,
  BROWSER_ZOOM_MIN,
  applyBrowserHistoryAction,
  checkBrowserInput,
  createBrowserTab,
  navigateBrowserTab,
  type BrowserCloseTabResult,
  type BrowserColorScheme,
  type BrowserHistoryAction,
  type BrowserHistoryResult,
  type BrowserListTabsResult,
  type BrowserTab,
  type BrowserTabResult,
} from '@shared/domain/browser';

export interface BrowserPreviewError {
  message: string;
  recovery?: string;
}

export interface BrowserPreviewState {
  tabs: BrowserTab[];
  activeTabId: string | null;
  loading: boolean;
  initialized: boolean;
  online: boolean;
  error: BrowserPreviewError | null;
}

export interface BrowserPreviewActions {
  refreshTabs: () => Promise<void>;
  openTab: (rawUrl?: string) => Promise<BrowserTab | null>;
  closeTab: (id: string) => Promise<void>;
  navigate: (id: string, rawUrl: string) => Promise<boolean>;
  history: (id: string, action: BrowserHistoryAction) => Promise<void>;
  selectTab: (id: string) => void;
  updateTab: (id: string, patch: Partial<BrowserTab>) => void;
  setZoom: (id: string, zoom: number) => void;
  setColorScheme: (id: string, colorScheme: BrowserColorScheme) => void;
  toggleSharedWithAgent: (id: string) => void;
  setError: (error: BrowserPreviewError | null) => void;
  reset: () => void;
}

const initialState: BrowserPreviewState = {
  tabs: [],
  activeTabId: null,
  loading: false,
  initialized: false,
  online: true,
  error: null,
};

const RPC_OPTIONS = { queueIfDisconnected: false, timeoutMs: 10000 } as const;
const NAVIGATION_RECOVERY = 'Check the address or use Back or Reload to recover.';

export const browserPreviewStore = createStore<BrowserPreviewState & BrowserPreviewActions>({
  ...initialState,
  refreshTabs: async () => {
    browserPreviewStore.setState({ loading: true });
    try {
      const result = await wsInvoke<BrowserListTabsResult>(BROWSER_COMMANDS.listTabs, {}, RPC_OPTIONS);
      const tabs = Array.isArray(result?.tabs) ? result.tabs : [];
      browserPreviewStore.setState((state) => ({
        tabs,
        activeTabId: state.activeTabId && tabs.some((tab) => tab.id === state.activeTabId) ? state.activeTabId : (tabs[tabs.length - 1]?.id ?? null),
        loading: false,
        initialized: true,
        online: true,
      }));
    } catch {
      browserPreviewStore.setState({ loading: false, initialized: true, online: false });
    }
  },
  openTab: async (rawUrl = '') => {
    let url: string | undefined;
    if (rawUrl.trim()) {
      const checked = checkBrowserInput(rawUrl);
      if (!checked.ok || !checked.url) {
        browserPreviewStore.setState({ error: { message: checked.message ?? "This isn't a valid URL." } });
        return null;
      }
      url = checked.url;
    }
    browserPreviewStore.setState({ error: null });
    try {
      const result = await wsInvoke<BrowserTabResult>(BROWSER_COMMANDS.openTab, { url }, RPC_OPTIONS);
      const tabs = result.tabs ?? [...browserPreviewStore.getState().tabs, result.tab];
      browserPreviewStore.setState({ tabs, activeTabId: result.tab.id, online: true, initialized: true });
      return result.tab;
    } catch {
      const tab = createBrowserTab({ url });
      browserPreviewStore.setState((state) => ({ tabs: [...state.tabs, tab], activeTabId: tab.id, online: false, initialized: true }));
      return tab;
    }
  },
  closeTab: async (id) => {
    try {
      const result = await wsInvoke<BrowserCloseTabResult>(BROWSER_COMMANDS.closeTab, { id }, RPC_OPTIONS);
      const tabs = result.tabs ?? [];
      browserPreviewStore.setState((state) => ({
        tabs,
        activeTabId: state.activeTabId === id ? (tabs[tabs.length - 1]?.id ?? null) : state.activeTabId,
        online: true,
      }));
    } catch {
      browserPreviewStore.setState((state) => {
        const index = state.tabs.findIndex((tab) => tab.id === id);
        const tabs = state.tabs.filter((tab) => tab.id !== id);
        const activeTabId =
          state.activeTabId === id ? (tabs[Math.min(index, tabs.length - 1)]?.id ?? null) : state.activeTabId;
        return { tabs, activeTabId, online: false };
      });
    }
  },
  navigate: async (id, rawUrl) => {
    const checked = checkBrowserInput(rawUrl);
    if (!checked.ok || !checked.url) {
      browserPreviewStore.setState({ error: { message: checked.message ?? "This isn't a valid URL." } });
      return false;
    }
    const url = checked.url;
    browserPreviewStore.setState({ error: null });
    const existing = browserPreviewStore.getState().tabs.find((tab) => tab.id === id);
    if (!existing) return false;
    try {
      const result = await wsInvoke<BrowserTabResult>(BROWSER_COMMANDS.navigate, { id, url }, RPC_OPTIONS);
      const tabs = result.tabs ?? browserPreviewStore.getState().tabs.map((tab) => (tab.id === id ? result.tab : tab));
      browserPreviewStore.setState({ tabs, activeTabId: result.tab.id, online: true });
    } catch (err) {
      if ((err as { code?: string }).code === 'not_found') {
        browserPreviewStore.setState({ error: { message: 'This browser tab is closed.' } });
        return false;
      }
      const next = navigateBrowserTab(existing, url);
      browserPreviewStore.setState((state) => {
        const index = state.tabs.findIndex((tab) => tab.id === id);
        const tabs = state.tabs.map((tab) => (tab.id === id ? next : tab));
        if (index < 0) tabs.push(next);
        return { tabs, activeTabId: id, online: false };
      });
    }
    return true;
  },
  history: async (id, action) => {
    const existing = browserPreviewStore.getState().tabs.find((tab) => tab.id === id);
    if (!existing) return;
    try {
      const result = await wsInvoke<BrowserHistoryResult>(BROWSER_COMMANDS.history, { id, action }, RPC_OPTIONS);
      const tabs = result.tabs ?? browserPreviewStore.getState().tabs.map((tab) => (tab.id === id ? result.tab : tab));
      browserPreviewStore.setState({ tabs, activeTabId: id, online: true });
    } catch (err) {
      if ((err as { code?: string }).code === 'not_found') {
        browserPreviewStore.setState({ error: { message: 'This browser tab is closed.' } });
        return;
      }
      const next = applyBrowserHistoryAction(existing, action);
      browserPreviewStore.setState((state) => ({
        tabs: state.tabs.map((tab) => (tab.id === id ? next : tab)),
        activeTabId: id,
        online: false,
      }));
    }
  },
  selectTab: (id) => {
    browserPreviewStore.setState({ activeTabId: id, error: null });
  },
  updateTab: (id, patch) => {
    browserPreviewStore.setState((state) => ({
      tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, ...patch, updatedAt: new Date().toISOString() } : tab)),
    }));
  },
  setZoom: (id, zoom) => {
    const clamped = Math.min(BROWSER_ZOOM_MAX, Math.max(BROWSER_ZOOM_MIN, zoom));
    browserPreviewStore.setState((state) => ({
      tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, zoom: clamped, updatedAt: new Date().toISOString() } : tab)),
    }));
  },
  setColorScheme: (id, colorScheme) => {
    browserPreviewStore.setState((state) => ({
      tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, colorScheme, updatedAt: new Date().toISOString() } : tab)),
    }));
  },
  toggleSharedWithAgent: (id) => {
    browserPreviewStore.setState((state) => ({
      tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, isSharedWithAgent: !tab.isSharedWithAgent, updatedAt: new Date().toISOString() } : tab)),
    }));
  },
  setError: (error) => {
    browserPreviewStore.setState({ error });
  },
  reset: () => {
    browserPreviewStore.setState({ ...initialState });
  },
});

export function useBrowserPreviewState<T>(selector: (state: BrowserPreviewState & BrowserPreviewActions) => T): T {
  return useStore(browserPreviewStore, selector);
}

export function getActiveBrowserTab(state: BrowserPreviewState): BrowserTab | null {
  return state.tabs.find((tab) => tab.id === state.activeTabId) ?? state.tabs[state.tabs.length - 1] ?? null;
}

export { NAVIGATION_RECOVERY };

onServerEvent((event) => {
  if (event.type !== 'browser_tabs_changed') return;
  const tabs = Array.isArray(event.tabs) ? (event.tabs as BrowserTab[]) : [];
  browserPreviewStore.setState((state) => ({
    tabs,
    activeTabId: state.activeTabId && tabs.some((tab) => tab.id === state.activeTabId) ? state.activeTabId : (tabs[tabs.length - 1]?.id ?? null),
    initialized: true,
    online: true,
  }));
});
