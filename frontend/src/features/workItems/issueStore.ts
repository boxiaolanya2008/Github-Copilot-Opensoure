import { useStore, createStore } from '@/lib/store';
import { rpcErrorMessage } from '@/lib/transport';
import type { IssueListResult, IssueState } from '@shared/domain/workItems';
import { listIssues } from './api';

export interface IssueFilters {
  state: IssueState | 'all';
  repo: string;
  label: string;
  search: string;
}

export interface IssueListState {
  filters: IssueFilters;
  result: IssueListResult | null;
  loading: boolean;
  error: string | null;
}

const defaultFilters: IssueFilters = {
  state: 'open',
  repo: '',
  label: '',
  search: '',
};

const store = createStore<IssueListState>({
  filters: defaultFilters,
  result: null,
  loading: false,
  error: null,
});

let requestSeq = 0;
let activeScopeRepo: string | undefined;

export function useIssueListState<U>(selector: (state: IssueListState) => U): U {
  return useStore(store, selector);
}

export function getIssueListState(): IssueListState {
  return store.getState();
}

export async function loadIssues(scopeRepo?: string): Promise<void> {
  activeScopeRepo = scopeRepo;
  const token = ++requestSeq;
  store.setState({ loading: true, error: null });
  const { filters } = store.getState();
  const repo = scopeRepo ?? (filters.repo || undefined);
  try {
    const result = await listIssues({
      state: filters.state,
      repo,
      label: filters.label || undefined,
      search: filters.search.trim() || undefined,
    });
    if (token !== requestSeq) return;
    store.setState({ result, loading: false });
  } catch (err) {
    if (token !== requestSeq) return;
    store.setState({ loading: false, error: rpcErrorMessage(err) });
  }
}

export function setIssueFilter(patch: Partial<IssueFilters>, scopeRepo?: string): void {
  store.setState((state) => ({ filters: { ...state.filters, ...patch } }));
  void loadIssues(scopeRepo ?? activeScopeRepo);
}

export function resetIssueFilters(scopeRepo?: string): void {
  store.setState({ filters: { ...defaultFilters } });
  void loadIssues(scopeRepo ?? activeScopeRepo);
}

export function refreshActiveIssues(): void {
  void loadIssues(activeScopeRepo);
}
