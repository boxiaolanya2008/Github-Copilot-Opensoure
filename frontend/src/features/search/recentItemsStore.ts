import { createStore, useStore } from '@/lib/store';
import {
  RECENT_ITEMS_LIMIT,
  RECENT_ITEMS_STORAGE_KEY,
  RECENT_ITEMS_STORAGE_VERSION,
  clearRecentItems,
  parseRecentItemsState,
  recordRecentItem,
  removeRecentItem,
  type RecentItemEntry,
  type RecentItemKind,
} from '@shared/domain/search';

export interface RecentItemsState {
  entries: Record<string, RecentItemEntry>;
  recordOpen: (kind: RecentItemKind, key: string, openedAt?: number) => void;
  remove: (kind: RecentItemKind, key: string) => void;
  clear: (kind?: RecentItemKind) => void;
}

function readStoredEntries(): Record<string, RecentItemEntry> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(RECENT_ITEMS_STORAGE_KEY);
    if (!raw) return {};
    return parseRecentItemsState(JSON.parse(raw));
  } catch {
    return {};
  }
}

function writeStoredEntries(entries: Record<string, RecentItemEntry>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      RECENT_ITEMS_STORAGE_KEY,
      JSON.stringify({ state: { entries }, version: RECENT_ITEMS_STORAGE_VERSION }),
    );
  } catch {
    return;
  }
}

export const recentItemsStore = createStore<RecentItemsState>({
  entries: readStoredEntries(),
  recordOpen(kind, key, openedAt = Date.now()) {
    const entries = recordRecentItem(recentItemsStore.getState().entries, kind, key, openedAt);
    writeStoredEntries(entries);
    recentItemsStore.setState({ entries });
  },
  remove(kind, key) {
    const entries = removeRecentItem(recentItemsStore.getState().entries, kind, key);
    writeStoredEntries(entries);
    recentItemsStore.setState({ entries });
  },
  clear(kind) {
    const entries = clearRecentItems(recentItemsStore.getState().entries, kind);
    writeStoredEntries(entries);
    recentItemsStore.setState({ entries });
  },
});

export function useRecentItems<T>(selector: (state: RecentItemsState) => T): T {
  return useStore(recentItemsStore, selector);
}

export function selectRecentEntries(state: RecentItemsState): RecentItemEntry[] {
  return Object.values(state.entries)
    .sort((a, b) => b.openedAt - a.openedAt)
    .slice(0, RECENT_ITEMS_LIMIT);
}
