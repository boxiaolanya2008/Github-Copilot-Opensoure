import { createStore, useStore } from '@/lib/store';
import { rpcErrorMessage } from '@/lib/transport';
import type { WorkItem, WorkItemPatch } from '@shared/domain/workItems';
import { listMyWork, updateMyWorkItem } from './api';

export interface MyWorkState {
  items: WorkItem[];
  loading: boolean;
  error: string | null;
  loaded: boolean;
}

const store = createStore<MyWorkState>({
  items: [],
  loading: false,
  error: null,
  loaded: false,
});

let requestSeq = 0;

export function useMyWorkState<U>(selector: (state: MyWorkState) => U): U {
  return useStore(store, selector);
}

export function getMyWorkState(): MyWorkState {
  return store.getState();
}

export async function loadMyWork(): Promise<void> {
  const token = ++requestSeq;
  store.setState({ loading: true, error: null });
  try {
    const result = await listMyWork();
    if (token !== requestSeq) return;
    store.setState({ items: result.items, loading: false, loaded: true });
  } catch (err) {
    if (token !== requestSeq) return;
    store.setState({ loading: false, loaded: true, error: rpcErrorMessage(err) });
  }
}

export async function patchWorkItem(id: string, patch: WorkItemPatch): Promise<WorkItem> {
  const updated = await updateMyWorkItem({ id, patch });
  store.setState((state) => ({
    items: state.items.map((item) => (item.id === updated.id ? updated : item)),
  }));
  return updated;
}
