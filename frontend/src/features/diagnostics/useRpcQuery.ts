import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke, rpcErrorMessage } from '@/lib/transport';

export interface RpcQueryState<T> {
  data: T | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => void;
}

export function useRpcQuery<T>(method: string, params?: unknown, enabled = true): RpcQueryState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paramsKey = params === undefined ? '' : JSON.stringify(params);
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const sequenceRef = useRef(0);
  const hasDataRef = useRef(false);

  const load = useCallback(
    async (isRefresh: boolean) => {
      const sequence = sequenceRef.current + 1;
      sequenceRef.current = sequence;
      if (!hasDataRef.current) setLoading(true);
      else if (isRefresh) setRefreshing(true);
      setError(null);
      try {
        const result = await invoke<T>(method, paramsRef.current);
        if (sequenceRef.current !== sequence) return;
        hasDataRef.current = true;
        setData(result);
        setError(null);
      } catch (err) {
        if (sequenceRef.current !== sequence) return;
        setError(rpcErrorMessage(err));
      } finally {
        if (sequenceRef.current === sequence) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [method],
  );

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    hasDataRef.current = false;
    void load(false);
  }, [enabled, load, paramsKey]);

  const refresh = useCallback(() => {
    if (!enabled) return;
    void load(true);
  }, [enabled, load]);

  return { data, loading, refreshing, error, refresh };
}
