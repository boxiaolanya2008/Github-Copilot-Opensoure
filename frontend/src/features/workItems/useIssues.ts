import { useCallback, useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import { WORK_ITEM_COMMANDS, type IssueDetail } from '@shared/domain/workItems';
import { errorCodeOf, errorText } from './format';
import { loadIssues, workItemsStore, type LoadStatus } from './workItemsStore';

const ISSUE_EVENTS = new Set(['issue_created', 'issue_updated', 'issue_closed', 'issue_reopened', 'issue_comment_created']);

export function useIssueList(query: string, repos?: string[]) {
  const state = useStore(workItemsStore, (snapshot) => snapshot);
  const reposKey = repos && repos.length > 0 ? repos.join(',') : '';

  useEffect(() => {
    const repoList = reposKey ? reposKey.split(',') : undefined;
    void loadIssues(query, { repos: repoList });
  }, [query, reposKey]);

  useEffect(() => {
    return onServerEvent((event) => {
      if (!ISSUE_EVENTS.has(event.type)) return;
      const repoList = reposKey ? reposKey.split(',') : undefined;
      void loadIssues(workItemsStore.getState().query, { repos: repoList });
    });
  }, [reposKey]);

  const reload = useCallback(() => {
    const repoList = reposKey ? reposKey.split(',') : undefined;
    void loadIssues(workItemsStore.getState().query, { repos: repoList });
  }, [reposKey]);

  return {
    status: state.status,
    issues: state.issues,
    total: state.total,
    hasMore: state.hasMore,
    error: state.error,
    errorCode: state.errorCode,
    reload,
  };
}

export interface IssueDetailState {
  status: LoadStatus;
  issue: IssueDetail | null;
  error: string | null;
  errorCode: string | null;
}

export function useIssueDetail(owner: string | null, repo: string | null, number: number | null) {
  const [state, setState] = useState<IssueDetailState>({ status: 'idle', issue: null, error: null, errorCode: null });

  const load = useCallback(async () => {
    if (!owner || !repo || number === null || !Number.isSafeInteger(number) || number <= 0) return;
    setState((current) => ({ ...current, status: 'loading', error: null, errorCode: null }));
    try {
      const issue = await wsInvoke<IssueDetail>(WORK_ITEM_COMMANDS.getIssue, { owner, repo, number }, { timeoutMs: 15000 });
      setState({ status: 'ready', issue, error: null, errorCode: null });
    } catch (error) {
      setState({ status: 'error', issue: null, error: errorText(error), errorCode: errorCodeOf(error) });
    }
  }, [owner, repo, number]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    return onServerEvent((event) => {
      if (!ISSUE_EVENTS.has(event.type)) return;
      void load();
    });
  }, [load]);

  const setIssue = useCallback((issue: IssueDetail) => {
    setState({ status: 'ready', issue, error: null, errorCode: null });
  }, []);

  return { ...state, reload: load, setIssue };
}
