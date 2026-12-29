import {
  BROWSER_EVENT_NAMES,
  BROWSER_RPC,
  BROWSER_SCREENSHOT_HEIGHT,
  BROWSER_SCREENSHOT_WIDTH,
  BROWSER_URL_ERROR,
  RpcError,
  browserHostLabel,
  browserTitleFromUrl,
  createBrowserTab,
  isSecureBrowserUrl,
  navigateBrowserTab,
  normalizeBrowserUrl,
  type BrowserCloseTabParams,
  type BrowserCloseTabResult,
  type BrowserHistoryParams,
  type BrowserHistoryResult,
  type BrowserListTabsResult,
  type BrowserNavigateParams,
  type BrowserNavigateResult,
  type BrowserOpenTabParams,
  type BrowserOpenTabResult,
  type BrowserSaveScreenshotParams,
  type BrowserSaveScreenshotResult,
  type BrowserTab,
  type BrowserTabsChangedEvent,
} from '@copilot-rebuild/shared';
import type { CommandRegistry } from '../registry';

interface BrowserCommandDeps {
  now?: () => string;
}

function requireBrowserUrl(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new RpcError('BAD_REQUEST', BROWSER_URL_ERROR);
  }
  const normalized = normalizeBrowserUrl(raw);
  if (!normalized) {
    throw new RpcError('BAD_REQUEST', BROWSER_URL_ERROR);
  }
  return normalized;
}

function escapeMarkup(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderSnapshotSvg(tab: BrowserTab): string {
  const title = escapeMarkup(tab.title);
  const url = escapeMarkup(tab.url);
  const host = escapeMarkup(browserHostLabel(tab.url));
  const scheme = isSecureBrowserUrl(tab.url) ? 'https' : 'http';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${BROWSER_SCREENSHOT_WIDTH}" height="${BROWSER_SCREENSHOT_HEIGHT}" viewBox="0 0 ${BROWSER_SCREENSHOT_WIDTH} ${BROWSER_SCREENSHOT_HEIGHT}">`,
    `<rect width="100%" height="100%" fill="#0d1117"/>`,
    `<rect x="0" y="0" width="100%" height="72" fill="#161b22"/>`,
    `<circle cx="32" cy="36" r="10" fill="#f85149"/><circle cx="64" cy="36" r="10" fill="#d29922"/><circle cx="96" cy="36" r="10" fill="#3fb950"/>`,
    `<rect x="128" y="18" width="1120" height="36" rx="8" fill="#212830"/>`,
    `<text x="152" y="42" fill="#9198a1" font-family="Segoe UI, sans-serif" font-size="18">${scheme}://${escapeMarkup(host)}</text>`,
    `<text x="120" y="240" fill="#e6edf3" font-family="Segoe UI, sans-serif" font-size="48" font-weight="600">${title}</text>`,
    `<text x="120" y="300" fill="#9198a1" font-family="Segoe UI, sans-serif" font-size="24">${url}</text>`,
    `<text x="120" y="760" fill="#656c76" font-family="Segoe UI, sans-serif" font-size="20">Browser preview snapshot captured locally by the reconstruction backend.</text>`,
    `</svg>`,
  ].join('');
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const options = (deps ?? {}) as BrowserCommandDeps;
  const now = options.now ?? (() => new Date().toISOString());
  const tabs = new Map<string, BrowserTab>();
  const tabOrder: string[] = [];

  function tabList(): BrowserTab[] {
    return tabOrder.map((id) => tabs.get(id)).filter((tab): tab is BrowserTab => Boolean(tab));
  }

  function publishTabs(ctx: { broadcast: (method: string, params?: unknown) => void }): void {
    const payload: BrowserTabsChangedEvent = { tabs: tabList() };
    ctx.broadcast(BROWSER_EVENT_NAMES.tabsChanged, payload);
  }

  function requireTab(id: unknown): BrowserTab {
    if (typeof id !== 'string' || !id) {
      throw new RpcError('BAD_REQUEST', 'A browser tab id is required.');
    }
    const tab = tabs.get(id);
    if (!tab) {
      throw new RpcError('NOT_FOUND', `Browser tab not found: ${id}`);
    }
    return tab;
  }

  function storeTab(tab: BrowserTab): void {
    tabs.set(tab.id, tab);
  }

  registry.register<BrowserListTabsResult>(BROWSER_RPC.listTabs, () => ({ tabs: tabList() }));

  registry.register<BrowserOpenTabParams, BrowserOpenTabResult>(BROWSER_RPC.openTab, (params, ctx) => {
    const url = requireBrowserUrl(params?.url);
    const tab = createBrowserTab(url, { title: params?.title, now: now() });
    storeTab(tab);
    tabOrder.push(tab.id);
    publishTabs(ctx);
    return { tab };
  });

  registry.register<BrowserCloseTabParams, BrowserCloseTabResult>(BROWSER_RPC.closeTab, (params, ctx) => {
    const tab = requireTab(params?.id);
    tabs.delete(tab.id);
    const orderIndex = tabOrder.indexOf(tab.id);
    if (orderIndex >= 0) tabOrder.splice(orderIndex, 1);
    publishTabs(ctx);
    return { id: tab.id, closed: true, tabs: tabList() };
  });

  registry.register<BrowserNavigateParams, BrowserNavigateResult>(BROWSER_RPC.navigate, (params, ctx) => {
    const tab = requireTab(params?.id);
    const historyIndex = typeof params?.historyIndex === 'number' ? params.historyIndex : undefined;
    const url = historyIndex === undefined ? requireBrowserUrl(params?.url) : tab.url;
    if (historyIndex !== undefined && (historyIndex < 0 || historyIndex >= tab.history.length)) {
      throw new RpcError('BAD_REQUEST', `History index out of range: ${historyIndex}`);
    }
    const nextTab = navigateBrowserTab(tab, url, { now: now(), historyIndex });
    storeTab(nextTab);
    publishTabs(ctx);
    return { tab: nextTab };
  });

  registry.register<BrowserHistoryParams, BrowserHistoryResult>(BROWSER_RPC.history, (params) => {
    let tab: BrowserTab | undefined;
    if (params?.id !== undefined) {
      tab = requireTab(params.id);
    } else {
      tab = tabList().reduce<BrowserTab | undefined>((latest, candidate) => {
        if (!latest) return candidate;
        return candidate.updatedAt > latest.updatedAt ? candidate : latest;
      }, undefined);
    }
    if (!tab) {
      return { id: null, entries: [], index: -1 };
    }
    return { id: tab.id, entries: tab.history, index: tab.historyIndex };
  });

  registry.register<BrowserSaveScreenshotParams, BrowserSaveScreenshotResult>(BROWSER_RPC.saveScreenshot, (params) => {
    const tab = requireTab(params?.id);
    const svg = renderSnapshotSvg(tab);
    return {
      id: tab.id,
      dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      width: BROWSER_SCREENSHOT_WIDTH,
      height: BROWSER_SCREENSHOT_HEIGHT,
      capturedAt: now(),
    };
  });
}
