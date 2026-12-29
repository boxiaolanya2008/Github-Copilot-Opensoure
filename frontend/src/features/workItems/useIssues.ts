import { useCallback, useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import { WORK_ITEM_COMMANDS, type IssueDetail } from '@shared/domain/workItems';
import { errorText } from './format';
import { loadIssues, workItemsStore, type LoadStatus } from './workItemsStore';

const ISSUE_EVENTS = new Set(['issue_created', 'issue_updated', 'issue_closed', 'issue_reopened', 'issue_comment_created']);

export function useIssueList(query: string) {
  const state = useStore(workItemsStore, (snapshot) => snapshot);

  useEffect(() => {
    void loadIssues(query);
  }, [query]);

  useEffect(() => {
    return onServerEvent((event) => {
      if (ISSUE_EVENTS.has(event.type)) void loadIssues(workItemsStore.getState().query);
    });
  }, []);

  const reload = useCallback(() => {
    void loadIssues(workItemsStore.getState().query);
  }, []);

  return { status: state.status, issues: state.issues, total: state.total, error: state.error, reload };
}

export interface IssueDetailState {
  status: LoadStatus;
  issue: IssueDetail | null;
  error: string | null;
}

export function useIssueDetail(owner: string | null, repo: string | null, number: number | null) {
  const [state, setState] = useState<IssueDetailState>({ status: 'idle', issue: null, error: null });

  const load = useCallback(async () => {
    if (!owner || !repo || number === null || !Number.isSafeInteger(number) || number <= 0) return;
    setState((current) => ({ ...current, status: 'loading', error: null }));
    try {
      const issue = await wsInvoke<IssueDetail>(WORK_ITEM_COMMANDS.getIssue, { owner, repo, number }, { timeoutMs: 8000 });
      setState({ status: 'ready', issue, error: null });
    } catch (error) {
      setState({ status: 'error', issue: null, error: errorText(error) });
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
    setState({ status: 'ready', issue, error: null });
  }, []);

  return { ...state, reload: load, setIssue };
}
