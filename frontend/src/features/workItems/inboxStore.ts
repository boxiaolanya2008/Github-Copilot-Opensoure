import { createStore, useStore } from '@/lib/store';
import { rpcErrorMessage } from '@/lib/transport';
import type { InboxItem } from '@shared/domain/workItems';
import { listInbox, markAllInboxRead, markInboxItemRead } from './api';

export interface InboxState {
  items: InboxItem[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  loaded: boolean;
  mutating: boolean;
}

const store = createStore<InboxState>({
  items: [],
  unreadCount: 0,
  loading: false,
  error: null,
  loaded: false,
  mutating: false,
});

let requestSeq = 0;

export function useInboxState<U>(selector: (state: InboxState) => U): U {
  return useStore(store, selector);
}

export async function loadInbox(): Promise<void> {
  const token = ++requestSeq;
  store.setState({ loading: true, error: null });
  try {
    const result = await listInbox();
    if (token !== requestSeq) return;
    store.setState({ items: result.items, unreadCount: result.unreadCount, loading: false, loaded: true });
  } catch (err) {
    if (token !== requestSeq) return;
    store.setState({ loading: false, loaded: true, error: rpcErrorMessage(err) });
  }
}

export async function setInboxItemRead(id: string, read: boolean): Promise<void> {
  store.setState({ mutating: true });
  try {
    const result = await markInboxItemRead(id, read);
    store.setState((state) => ({
      items: state.items.map((item) => (item.id === result.item.id ? result.item : item)),
      unreadCount: result.unreadCount,
      mutating: false,
    }));
  } catch (err) {
    store.setState({ mutating: false, error: rpcErrorMessage(err) });
  }
}

export async function markEverythingRead(): Promise<void> {
  store.setState({ mutating: true });
  try {
    const result = await markAllInboxRead();
    store.setState((state) => ({
      items: state.items.map((item) => (item.read ? item : { ...item, read: true })),
      unreadCount: result.unreadCount,
      mutating: false,
    }));
  } catch (err) {
    store.setState({ mutating: false, error: rpcErrorMessage(err) });
  }
}
