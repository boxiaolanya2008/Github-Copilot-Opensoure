import { createStore } from '@/lib/store';
import { wsInvoke } from '@/protocol/client';
import {
  BUILT_IN_MY_WORK_VIEWS,
  WORK_ITEM_COMMANDS,
  type IssueListParams,
  type IssueListResult,
  type IssueSummary,
  type MyWorkCounts,
  type MyWorkListResult,
  type SavedWorkView,
} from '@shared/domain/workItems';
import { REPOSITORY_COMMANDS } from '@shared/domain/repositories';
import { errorCodeOf, errorText } from './format';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface WorkItemsState {
  status: LoadStatus;
  issues: IssueSummary[];
  total: number;
  hasMore: boolean;
  error: string | null;
  errorCode: string | null;
  views: SavedWorkView[];
  activeViewId: string | null;
  query: string;
  counts: MyWorkCounts | null;
}

const INITIAL_STATE: WorkItemsState = {
  status: 'idle',
  issues: [],
  total: 0,
  hasMore: false,
  error: null,
  errorCode: null,
  views: [],
  activeViewId: null,
  query: 'state:open',
  counts: null,
};

export const workItemsStore = createStore<WorkItemsState>(INITIAL_STATE);

let issuesRequestSeq = 0;

export async function loadWorkViews(): Promise<void> {
  try {
    const result = await wsInvoke<MyWorkListResult>(WORK_ITEM_COMMANDS.myWorkList, {}, { timeoutMs: 8000 });
    const views = Array.isArray(result.views) ? result.views.filter((view) => view.itemType === 'issue') : [];
    workItemsStore.setState((state) => ({
      views,
      counts: result.counts ?? null,
      activeViewId: state.activeViewId ?? views[0]?.id ?? null,
    }));
  } catch {
    workItemsStore.setState((state) => ({
      views: state.views.length > 0 ? state.views : BUILT_IN_MY_WORK_VIEWS,
    }));
  }
}

export async function loadIssues(query: string, options: { repos?: string[] } = {}): Promise<void> {
  const requestSeq = ++issuesRequestSeq;
  workItemsStore.setState({ status: 'loading', error: null, errorCode: null, query });
  const params: IssueListParams = { query };
  if (options.repos && options.repos.length > 0) params.repos = options.repos;
  try {
    const result = await wsInvoke<IssueListResult>(WORK_ITEM_COMMANDS.listIssues, { ...params }, { timeoutMs: 15000 });
    if (requestSeq !== issuesRequestSeq) return;
    workItemsStore.setState({
      status: 'ready',
      issues: Array.isArray(result.issues) ? result.issues : [],
      total: typeof result.total === 'number' ? result.total : 0,
      hasMore: result.hasMore === true,
      error: null,
      errorCode: null,
    });
  } catch (error) {
    if (requestSeq !== issuesRequestSeq) return;
    workItemsStore.setState({
      status: 'error',
      error: errorText(error),
      errorCode: errorCodeOf(error),
      issues: [],
    });
  }
}

interface RepositoryListPayload {
  repositories?: Array<{ fullName?: unknown; owner?: unknown; name?: unknown }>;
}

export async function loadRepositoryNames(): Promise<string[]> {
  try {
    const result = await wsInvoke<RepositoryListPayload>(REPOSITORY_COMMANDS.list, {}, { timeoutMs: 15000 });
    const list = Array.isArray(result?.repositories) ? result.repositories : [];
    const names = new Set<string>();
    for (const entry of list) {
      if (typeof entry?.fullName === 'string' && entry.fullName.includes('/')) {
        names.add(entry.fullName);
        continue;
      }
      if (typeof entry?.owner === 'string' && typeof entry?.name === 'string' && entry.owner && entry.name) {
        names.add(`${entry.owner}/${entry.name}`);
      }
    }
    return [...names].sort((left, right) => left.localeCompare(right));
  } catch {
    return [];
  }
}
