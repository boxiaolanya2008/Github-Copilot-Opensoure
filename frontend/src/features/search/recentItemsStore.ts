import {
  RECENT_ITEMS_LIMIT,
  RECENT_ITEMS_STORAGE_KEY,
  mergeRecentItemRecords,
  parseRecentItemRecords,
  recentItemId,
  type RecentItemKind,
  type RecentItemRecord,
} from '@shared/domain/search';
import { createStore, useStore } from '@/lib/store';

interface RecentItemsState {
  records: RecentItemRecord[];
}

function readPersistedRecords(): RecentItemRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(RECENT_ITEMS_STORAGE_KEY);
    if (!raw) return [];
    return parseRecentItemRecords(JSON.parse(raw));
  } catch {
    return [];
  }
}

function persistRecords(records: RecentItemRecord[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(RECENT_ITEMS_STORAGE_KEY, JSON.stringify({ version: 1, records }));
  } catch {
    return;
  }
}

const recentItems = createStore<RecentItemsState>({ records: readPersistedRecords() });

function commit(records: RecentItemRecord[]): void {
  recentItems.setState({ records });
  persistRecords(records);
}

export const recentItemsStore = {
  subscribe: recentItems.subscribe,
  getRecords(): RecentItemRecord[] {
    return recentItems.getState().records;
  },
  recordOpen(kind: RecentItemKind, key: string, openedAt: number = Date.now()): void {
    const trimmedKey = key.trim();
    if (!trimmedKey) return;
    commit(mergeRecentItemRecords(recentItems.getState().records, { kind, key: trimmedKey, openedAt }, RECENT_ITEMS_LIMIT));
  },
  remove(kind: RecentItemKind, key: string): void {
    const target = recentItemId(kind, key);
    const next = recentItems.getState().records.filter((record) => recentItemId(record.kind, record.key) !== target);
    if (next.length === recentItems.getState().records.length) return;
    commit(next);
  },
  clear(kind?: RecentItemKind): void {
    if (!kind) {
      commit([]);
      return;
    }
    commit(recentItems.getState().records.filter((record) => record.kind !== kind));
  },
};

export function useRecentItems(): RecentItemRecord[] {
  return useStore(recentItems, (state) => state.records);
}

export function openedAtLookup(records: RecentItemRecord[]): Map<string, number> {
  const lookup = new Map<string, number>();
  for (const record of records) {
    lookup.set(recentItemId(record.kind, record.key), record.openedAt);
  }
  return lookup;
}
