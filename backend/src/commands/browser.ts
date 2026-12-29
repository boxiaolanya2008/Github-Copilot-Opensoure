import type { DatabaseSync } from 'node:sqlite';
import type { CommandRegistry } from '../registry';
import {
  BROWSER_COMMANDS,
  applyBrowserHistoryAction,
  canGoBack,
  canGoForward,
  checkBrowserInput,
  createBrowserTab,
  navigateBrowserTab,
  type BrowserCloseTabResult,
  type BrowserHistoryAction,
  type BrowserHistoryResult,
  type BrowserListTabsResult,
  type BrowserOpenTabParams,
  type BrowserTab,
  type BrowserTabResult,
} from '../../../shared/src/domain/browser';

const TAB_COLLECTION = 'browser_tabs';

interface BrowserCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

function codedError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function readAllTabs(db: DatabaseSync): BrowserTab[] {
  const rows = db.prepare('SELECT data FROM records WHERE collection = ? ORDER BY updated_at ASC').all(TAB_COLLECTION) as Array<{ data: string }>;
  const tabs: BrowserTab[] = [];
  for (const row of rows) {
    try {
      tabs.push(JSON.parse(row.data) as BrowserTab);
    } catch {
      continue;
    }
  }
  return tabs;
}

function readTab(db: DatabaseSync, id: string): BrowserTab | null {
  const row = db.prepare('SELECT data FROM records WHERE collection = ? AND id = ?').get(TAB_COLLECTION, id) as { data: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.data) as BrowserTab;
  } catch {
    return null;
  }
}

function writeTab(db: DatabaseSync, tab: BrowserTab): void {
  db.prepare(
    'INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
  ).run(TAB_COLLECTION, tab.id, JSON.stringify(tab), tab.updatedAt);
}

function deleteTab(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM records WHERE collection = ? AND id = ?').run(TAB_COLLECTION, id);
}

function requireTab(db: DatabaseSync, id: unknown): BrowserTab {
  if (typeof id !== 'string' || !id) throw codedError('A browser tab id is required.', 'invalid_params');
  const tab = readTab(db, id);
  if (!tab) throw codedError('This browser tab is closed.', 'not_found');
  return tab;
}

function requireValidUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') throw codedError("This isn't a valid URL.", 'invalid_url');
  const checked = checkBrowserInput(rawUrl);
  if (!checked.ok || !checked.url) throw codedError(checked.message ?? "This isn't a valid URL.", 'invalid_url');
  return checked.url;
}

export function registerCommands(registry: CommandRegistry, deps: BrowserCommandDeps): void {
  const { db, broadcast } = deps;

  const publishTabs = (): BrowserTab[] => {
    const tabs = readAllTabs(db);
    broadcast({ type: 'browser_tabs_changed', tabs });
    return tabs;
  };

  registry.register(BROWSER_COMMANDS.listTabs, (): BrowserListTabsResult => ({ tabs: readAllTabs(db) }));

  registry.register(BROWSER_COMMANDS.openTab, (params): BrowserTabResult => {
    const input = params as BrowserOpenTabParams;
    const url = input.url ? requireValidUrl(input.url) : undefined;
    const tab = createBrowserTab({
      url,
      title: typeof input.title === 'string' ? input.title : undefined,
      faviconUrl: typeof input.faviconUrl === 'string' ? input.faviconUrl : undefined,
    });
    writeTab(db, tab);
    const tabs = publishTabs();
    return { tab, tabs };
  });

  registry.register(BROWSER_COMMANDS.closeTab, (params): BrowserCloseTabResult => {
    const tab = requireTab(db, params.id);
    deleteTab(db, tab.id);
    const tabs = publishTabs();
    return { closed: true, tabs };
  });

  registry.register(BROWSER_COMMANDS.navigate, (params): BrowserTabResult => {
    const tab = requireTab(db, params.id);
    const url = requireValidUrl(params.url);
    const title = typeof params.title === 'string' ? params.title : undefined;
    const next = navigateBrowserTab(tab, url, title);
    writeTab(db, next);
    const tabs = publishTabs();
    return { tab: next, tabs };
  });

  registry.register(BROWSER_COMMANDS.history, (params): BrowserHistoryResult => {
    const tab = requireTab(db, params.id);
    const action = params.action as BrowserHistoryAction | undefined;
    let next = tab;
    if (action === 'back' || action === 'forward' || action === 'reload') {
      next = applyBrowserHistoryAction(tab, action);
      if (next !== tab) writeTab(db, next);
    }
    const tabs = action ? publishTabs() : readAllTabs(db);
    return {
      tab: next,
      tabs,
      history: next.history,
      historyIndex: next.historyIndex,
      canGoBack: canGoBack(next),
      canGoForward: canGoForward(next),
    };
  });
}
