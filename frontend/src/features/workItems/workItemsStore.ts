import { createStore } from '@/lib/store';
import { wsInvoke } from '@/protocol/client';
import {
  WORK_ITEM_COMMANDS,
  type IssueListResult,
  type IssueSummary,
  type MyWorkCounts,
  type MyWorkListResult,
  type SavedWorkView,
  type IssueListParams,
} from '@shared/domain/workItems';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface WorkItemsState {
  status: LoadStatus;
  issues: IssueSummary[];
  total: number;
  error: string | null;
  views: SavedWorkView[];
  activeViewId: string | null;
  query: string;
  counts: MyWorkCounts | null;
}

const INITIAL_STATE: WorkItemsState = {
  status: 'idle',
  issues: [],
  total: 0,
  error: null,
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
    workItemsStore.setState((state) => ({
      views: result.views,
      counts: result.counts,
      activeViewId: state.activeViewId ?? result.views[0]?.id ?? null,
    }));
  } catch {
    workItemsStore.setState((state) => ({
      views: state.views.length > 0 ? state.views : [],
    }));
  }
}

export async function loadIssues(query: string, options: { repos?: string[] } = {}): Promise<void> {
  const requestSeq = ++issuesRequestSeq;
  workItemsStore.setState({ status: 'loading', error: null, query });
  const params: IssueListParams = { query };
  if (options.repos && options.repos.length > 0) params.repos = options.repos;
  try {
    const result = await wsInvoke<IssueListResult>(WORK_ITEM_COMMANDS.listInboxIssues, { ...params }, { timeoutMs: 8000 });
    if (requestSeq !== issuesRequestSeq) return;
    workItemsStore.setState({ status: 'ready', issues: result.issues, total: result.total, error: null });
  } catch (error) {
    if (requestSeq !== issuesRequestSeq) return;
    const message = error instanceof Error && error.message ? error.message : "Couldn't load items";
    workItemsStore.setState({ status: 'error', error: message, issues: [] });
  }
}

export async function loadRepositoryNames(): Promise<string[]> {
  try {
    const result = await wsInvoke<IssueListResult>(WORK_ITEM_COMMANDS.listInboxIssues, { query: '', include_closed: true }, { timeoutMs: 8000 });
    return [...new Set(result.issues.map((issue) => issue.repoFullName))].sort();
  } catch {
    return [];
  }
}

