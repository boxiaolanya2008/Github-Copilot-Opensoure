import { createStore, useStore } from '@/lib/store';
import { onServerEvent } from '@/protocol/client';
import type { PullRequestDetail, PullRequestSummary } from '@shared/domain/pullRequests';
import * as api from './api';

export interface PullRequestsState {
  items: PullRequestSummary[];
  total: number;
  listLoading: boolean;
  listError: string | null;
  listErrorCode: string | null;
  listLoaded: boolean;
  filterState: 'open' | 'closed' | 'merged' | 'all';
  query: string;
  owner: string;
  repo: string;
  details: Record<string, PullRequestDetail>;
  detailLoading: boolean;
  detailError: string | null;
  detailErrorCode: string | null;
  operationError: string | null;
  pendingAction: string | null;
  notice: string | null;
}

const initialState: PullRequestsState = {
  items: [],
  total: 0,
  listLoading: false,
  listError: null,
  listErrorCode: null,
  listLoaded: false,
  filterState: 'open',
  query: '',
  owner: '',
  repo: '',
  details: {},
  detailLoading: false,
  detailError: null,
  detailErrorCode: null,
  operationError: null,
  pendingAction: null,
  notice: null,
};

export const pullRequestsStore = createStore<PullRequestsState>(initialState);

export function usePullRequestsState(): PullRequestsState {
  return useStore(pullRequestsStore, (state) => state);
}

export function detailKey(owner: string, repo: string, number: number): string {
  return `${owner}/${repo}#${number}`;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}

export function errorCode(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code.length > 0) return code;
  }
  return null;
}

export async function loadPullRequests(patch?: Partial<Pick<PullRequestsState, 'filterState' | 'query' | 'owner' | 'repo'>>): Promise<void> {
  const current = pullRequestsStore.getState();
  const next = { ...current, ...patch };
  pullRequestsStore.setState({
    ...patch,
    listLoading: true,
    listError: null,
    listErrorCode: null,
  });
  try {
    const response = await api.listPullRequests({
      owner: next.owner || undefined,
      repo: next.repo || undefined,
      state: next.filterState === 'all' ? 'all' : next.filterState,
      query: next.query || undefined,
    });
    pullRequestsStore.setState({
      items: response.items,
      total: response.total,
      listLoading: false,
      listError: null,
      listErrorCode: null,
      listLoaded: true,
    });
  } catch (error) {
    pullRequestsStore.setState({
      listLoading: false,
      listError: errorMessage(error),
      listErrorCode: errorCode(error),
      listLoaded: true,
    });
  }
}

export function findSummary(ref: { owner?: string; repo?: string; number: number }): PullRequestSummary | undefined {
  const items = pullRequestsStore.getState().items;
  if (ref.owner && ref.repo) {
    const exact = items.find(
      (item) => item.number === ref.number && item.owner.toLowerCase() === ref.owner!.toLowerCase() && item.repo.toLowerCase() === ref.repo!.toLowerCase(),
    );
    if (exact) return exact;
  }
  return items.find((item) => item.number === ref.number);
}

export interface PullRequestRef {
  owner: string;
  repo: string;
  number: number;
}

export async function loadPullRequestDetail(ref: PullRequestRef): Promise<PullRequestDetail | null> {
  const key = detailKey(ref.owner, ref.repo, ref.number);
  pullRequestsStore.setState((state) => ({
    detailLoading: true,
    detailError: null,
    detailErrorCode: null,
    pendingAction: state.pendingAction,
  }));
  try {
    const detail = await api.getPullRequest(ref);
    pullRequestsStore.setState((state) => ({
      details: { ...state.details, [key]: detail },
      detailLoading: false,
      detailError: null,
      detailErrorCode: null,
    }));
    return detail;
  } catch (error) {
    pullRequestsStore.setState({ detailLoading: false, detailError: errorMessage(error), detailErrorCode: errorCode(error) });
    return null;
  }
}

export function cacheDetail(detail: PullRequestDetail): void {
  const key = detailKey(detail.owner, detail.repo, detail.number);
  pullRequestsStore.setState((state) => {
    const summary: PullRequestSummary = {
      ...detail,
    };
    const exists = state.items.some((item) => detailKey(item.owner, item.repo, item.number) === key);
    const items = exists
      ? state.items.map((item) => (detailKey(item.owner, item.repo, item.number) === key ? summary : item))
      : [summary, ...state.items];
    return {
      details: { ...state.details, [key]: detail },
      items,
    };
  });
}

export async function runDetailAction<T>(
  actionName: string,
  run: () => Promise<T>,
  onSuccess?: (result: T) => PullRequestDetail | void,
): Promise<T | null> {
  pullRequestsStore.setState({ pendingAction: actionName, operationError: null, notice: null });
  try {
    const result = await run();
    const updated = onSuccess?.(result);
    if (updated) cacheDetail(updated);
    pullRequestsStore.setState({ pendingAction: null });
    return result;
  } catch (error) {
    pullRequestsStore.setState({ pendingAction: null, operationError: errorMessage(error) });
    return null;
  }
}

let eventsBound = false;

function summaryKey(summary: PullRequestSummary): string {
  return detailKey(summary.owner, summary.repo, summary.number);
}

export function bindPullRequestEvents(): void {
  if (eventsBound) return;
  eventsBound = true;
  onServerEvent((event) => {
    if (!event.type.startsWith('pull_request_') && !event.type.startsWith('pr_') && event.type !== 'review_thread_state_updated' && event.type !== 'auto_merge_enabled' && event.type !== 'auto_merge_disabled') {
      return;
    }
    const payload = event.pullRequest as PullRequestSummary | undefined;
    if (!payload || typeof payload.number !== 'number') return;
    const key = summaryKey(payload);
    pullRequestsStore.setState((state) => {
      const details = { ...state.details };
      if (details[key]) {
        details[key] = { ...details[key], ...payload };
      }
      const items = state.items.some((item) => summaryKey(item) === key)
        ? state.items.map((item) => (summaryKey(item) === key ? { ...item, ...payload } : item))
        : state.items;
      return { details, items };
    });
    if (pullRequestsStore.getState().details[key]) {
      void loadPullRequestDetail({ owner: payload.owner, repo: payload.repo, number: payload.number });
    }
  });
}

bindPullRequestEvents();
