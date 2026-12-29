import { useCallback, useEffect, useRef, useState } from 'react';
import type { PullRequestDetail, PullRequestListResult, PullRequestsListParams } from '@shared/domain/pullRequests';
import { rpcErrorMessage } from '@/lib/transport';
import { getPullRequest, listPullRequests, subscribePullRequestUpdates } from './pullRequestsApi';

export interface PullRequestListState {
  loading: boolean;
  error: string | null;
  result: PullRequestListResult | null;
  reload: () => void;
}

export function usePullRequestList(filters: PullRequestsListParams): PullRequestListState {
  const filtersKey = JSON.stringify(filters);
  const [result, setResult] = useState<PullRequestListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const next = await listPullRequests(JSON.parse(filtersKey) as PullRequestsListParams);
      if (requestRef.current !== requestId) return;
      setResult(next);
    } catch (err) {
      if (requestRef.current !== requestId) return;
      setError(rpcErrorMessage(err));
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, [filtersKey]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    return subscribePullRequestUpdates(() => {
      void load();
    });
  }, [load]);

  const reload = useCallback(() => {
    void load();
  }, [load]);

  return { loading, error, result, reload };
}

export interface PullRequestDetailState {
  detail: PullRequestDetail | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  applyDetail: (detail: PullRequestDetail) => void;
}

export function usePullRequestDetail(number: number | null, repo?: string): PullRequestDetailState {
  const [detail, setDetail] = useState<PullRequestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    if (number === null || !Number.isInteger(number) || number < 1) {
      setDetail(null);
      setError('Missing pull request context.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await getPullRequest(number, repo);
      if (requestRef.current !== requestId) return;
      setDetail(next);
    } catch (err) {
      if (requestRef.current !== requestId) return;
      setDetail(null);
      setError(rpcErrorMessage(err));
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, [number, repo]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyDetail = useCallback((next: PullRequestDetail) => {
    setDetail(next);
    setError(null);
  }, []);

  const reload = useCallback(() => {
    void load();
  }, [load]);

  return { detail, loading, error, reload, applyDetail };
}
