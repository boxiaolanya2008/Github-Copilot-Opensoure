import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invoke, rpcErrorCode, rpcErrorMessage } from '@/lib/transport';
import type { RpcErrorCode } from '@shared/protocol';
import {
  BROWSER_RPC,
  BROWSER_URL_ERROR,
  DEFAULT_BROWSER_START_URL,
  browserTabCanGoBack,
  browserTabCanGoForward,
  createBrowserTab,
  navigateBrowserTab,
  normalizeBrowserUrl,
  stepBrowserTabHistory,
  type BrowserCloseTabResult,
  type BrowserHistoryDirection,
  type BrowserListTabsResult,
  type BrowserNavigateResult,
  type BrowserOpenTabResult,
  type BrowserTab,
} from '@shared/domain/browser';

type RpcOutcome<T> =
  | { ok: true; result: T }
  | { ok: false; offline: boolean; code: RpcErrorCode | null; message: string };

async function callBrowserRpc<T>(method: string, params?: unknown): Promise<RpcOutcome<T>> {
  try {
    const result = await invoke<T>(method, params);
    return { ok: true, result };
  } catch (error) {
    const code = rpcErrorCode(error);
    return { ok: false, offline: code === null, code, message: rpcErrorMessage(error) };
  }
}

export interface BrowserController {
  tabs: BrowserTab[];
  activeTabId: string | null;
  activeTab: BrowserTab | null;
  loading: boolean;
  error: string | null;
  backendSynced: boolean;
  reloadNonce: number;
  dismissError: () => void;
  selectTab: (id: string) => void;
  openTab: (rawUrl?: string) => Promise<void>;
  closeTab: (id: string) => Promise<void>;
  navigate: (id: string, rawUrl: string) => Promise<void>;
  navigateToHistory: (id: string, index: number) => Promise<void>;
  goBack: (id: string) => Promise<void>;
  goForward: (id: string) => Promise<void>;
  reload: (id: string) => void;
  markLoaded: (id: string) => void;
}

export interface UseBrowserControllerOptions {
  initialUrl?: string;
}

export function useBrowserController(options: UseBrowserControllerOptions = {}): BrowserController {
  const { initialUrl } = options;
  const [tabs, setTabs] = useState<BrowserTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [backendSynced, setBackendSynced] = useState(false);
  const [reloadNonces, setReloadNonces] = useState<Record<string, number>>({});

  const tabsRef = useRef<BrowserTab[]>([]);
  const activeRef = useRef<string | null>(null);

  const commitTabs = useCallback((next: BrowserTab[]) => {
    tabsRef.current = next;
    setTabs(next);
  }, []);

  const commitActive = useCallback((id: string | null) => {
    activeRef.current = id;
    setActiveTabId(id);
  }, []);

  const replaceTab = useCallback(
    (tab: BrowserTab) => {
      const current = tabsRef.current;
      if (!current.some((candidate) => candidate.id === tab.id)) return;
      commitTabs(current.map((candidate) => (candidate.id === tab.id ? tab : candidate)));
    },
    [commitTabs],
  );

  const applyClosedTab = useCallback(
    (id: string, remaining: BrowserTab[]) => {
      const previous = tabsRef.current;
      const closingIndex = previous.findIndex((tab) => tab.id === id);
      commitTabs(remaining);
      if (activeRef.current !== id) return;
      if (remaining.length === 0) {
        commitActive(null);
        return;
      }
      const nextIndex = Math.min(Math.max(closingIndex, 0), remaining.length - 1);
      commitActive(remaining[nextIndex].id);
    },
    [commitActive, commitTabs],
  );

  useEffect(() => {
    let cancelled = false;

    async function initialize(): Promise<void> {
      const requestedUrl = normalizeBrowserUrl(initialUrl ?? DEFAULT_BROWSER_START_URL);
      if (!requestedUrl) setError(BROWSER_URL_ERROR);

      const listed = await callBrowserRpc<BrowserListTabsResult>(BROWSER_RPC.listTabs);
      if (cancelled) return;

      if (listed.ok && Array.isArray(listed.result?.tabs) && listed.result.tabs.length > 0) {
        setBackendSynced(true);
        commitTabs(listed.result.tabs);
        commitActive(listed.result.tabs[0].id);
        setLoading(false);
        return;
      }

      if (requestedUrl) {
        if (listed.ok) {
          const opened = await callBrowserRpc<BrowserOpenTabResult>(BROWSER_RPC.openTab, { url: requestedUrl });
          if (cancelled) return;
          if (opened.ok && opened.result?.tab) {
            setBackendSynced(true);
            commitTabs([opened.result.tab]);
            commitActive(opened.result.tab.id);
            setLoading(false);
            return;
          }
        }
        const tab = createBrowserTab(requestedUrl);
        commitTabs([tab]);
        commitActive(tab.id);
      }
      setLoading(false);
    }

    void initialize();
    return () => {
      cancelled = true;
    };
  }, [initialUrl, commitActive, commitTabs]);

  const dismissError = useCallback(() => setError(null), []);

  const selectTab = useCallback(
    (id: string) => {
      if (!tabsRef.current.some((tab) => tab.id === id)) return;
      commitActive(id);
    },
    [commitActive],
  );

  const openTab = useCallback(
    async (rawUrl?: string) => {
      const target = rawUrl === undefined || rawUrl === '' ? DEFAULT_BROWSER_START_URL : rawUrl;
      const url = normalizeBrowserUrl(target);
      if (!url) {
        setError(BROWSER_URL_ERROR);
        return;
      }
      setError(null);
      const outcome = await callBrowserRpc<BrowserOpenTabResult>(BROWSER_RPC.openTab, { url });
      let tab: BrowserTab;
      if (outcome.ok && outcome.result?.tab) {
        tab = outcome.result.tab;
        setBackendSynced(true);
      } else {
        if (!outcome.ok && !outcome.offline) {
          if (outcome.code !== 'NOT_FOUND') {
            setError(outcome.message);
            return;
          }
        }
        tab = createBrowserTab(url);
      }
      commitTabs([...tabsRef.current, tab]);
      commitActive(tab.id);
    },
    [commitActive, commitTabs],
  );

  const closeTab = useCallback(
    async (id: string) => {
      const outcome = await callBrowserRpc<BrowserCloseTabResult>(BROWSER_RPC.closeTab, { id });
      if (outcome.ok && Array.isArray(outcome.result?.tabs)) {
        applyClosedTab(id, outcome.result.tabs);
        return;
      }
      if (!outcome.ok && !outcome.offline && outcome.code !== 'NOT_FOUND') {
        setError(outcome.message);
        return;
      }
      applyClosedTab(
        id,
        tabsRef.current.filter((tab) => tab.id !== id),
      );
    },
    [applyClosedTab],
  );

  const navigate = useCallback(
    async (id: string, rawUrl: string) => {
      const url = normalizeBrowserUrl(rawUrl);
      if (!url) {
        setError(BROWSER_URL_ERROR);
        return;
      }
      setError(null);
      commitActive(id);
      const outcome = await callBrowserRpc<BrowserNavigateResult>(BROWSER_RPC.navigate, { id, url });
      if (outcome.ok && outcome.result?.tab) {
        replaceTab(outcome.result.tab);
        return;
      }
      if (!outcome.ok && !outcome.offline && outcome.code !== 'NOT_FOUND') {
        setError(outcome.message);
        return;
      }
      const current = tabsRef.current.find((tab) => tab.id === id);
      if (!current) return;
      replaceTab(navigateBrowserTab(current, url));
    },
    [commitActive, replaceTab],
  );

  const navigateToHistory = useCallback(
    async (id: string, index: number) => {
      const current = tabsRef.current.find((tab) => tab.id === id);
      const target = current?.history[index];
      if (!current || !target) return;
      setError(null);
      commitActive(id);
      const outcome = await callBrowserRpc<BrowserNavigateResult>(BROWSER_RPC.navigate, {
        id,
        url: target.url,
        historyIndex: index,
      });
      if (outcome.ok && outcome.result?.tab) {
        replaceTab(outcome.result.tab);
        return;
      }
      if (!outcome.ok && !outcome.offline && outcome.code !== 'NOT_FOUND') {
        setError(outcome.message);
        return;
      }
      replaceTab(navigateBrowserTab(current, target.url, { historyIndex: index }));
    },
    [commitActive, replaceTab],
  );

  const stepHistory = useCallback(
    async (id: string, direction: BrowserHistoryDirection) => {
      const current = tabsRef.current.find((tab) => tab.id === id);
      if (!current) return;
      if (direction === 'back' && !browserTabCanGoBack(current)) return;
      if (direction === 'forward' && !browserTabCanGoForward(current)) return;
      const nextIndex = current.historyIndex + (direction === 'back' ? -1 : 1);
      const target = current.history[nextIndex];
      if (!target) return;
      setError(null);
      const outcome = await callBrowserRpc<BrowserNavigateResult>(BROWSER_RPC.navigate, {
        id,
        url: target.url,
        historyIndex: nextIndex,
      });
      if (outcome.ok && outcome.result?.tab) {
        replaceTab(outcome.result.tab);
        return;
      }
      if (!outcome.ok && !outcome.offline && outcome.code !== 'NOT_FOUND') {
        setError(outcome.message);
        return;
      }
      replaceTab(stepBrowserTabHistory(current, direction));
    },
    [replaceTab],
  );

  const goBack = useCallback((id: string) => stepHistory(id, 'back'), [stepHistory]);
  const goForward = useCallback((id: string) => stepHistory(id, 'forward'), [stepHistory]);

  const reload = useCallback((id: string) => {
    setError(null);
    setReloadNonces((previous) => ({ ...previous, [id]: (previous[id] ?? 0) + 1 }));
  }, []);

  const markLoaded = useCallback(
    (id: string) => {
      const current = tabsRef.current.find((tab) => tab.id === id);
      if (!current || !current.isLoading) return;
      replaceTab({ ...current, isLoading: false });
    },
    [replaceTab],
  );

  const activeTab = useMemo(() => tabs.find((tab) => tab.id === activeTabId) ?? null, [tabs, activeTabId]);
  const reloadNonce = activeTabId ? reloadNonces[activeTabId] ?? 0 : 0;

  return {
    tabs,
    activeTabId,
    activeTab,
    loading,
    error,
    backendSynced,
    reloadNonce,
    dismissError,
    selectTab,
    openTab,
    closeTab,
    navigate,
    navigateToHistory,
    goBack,
    goForward,
    reload,
    markLoaded,
  };
}
