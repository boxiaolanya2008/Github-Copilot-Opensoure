import { useCallback, useEffect, useState } from 'react';
import { onServerEvent } from '@/protocol/client';
import {
  fetchAccounts,
  fetchSession,
  fetchWorkspace,
  panelErrorMessage,
  type PanelAccount,
  type PanelSession,
  type PanelWorkspace,
} from './rightPanelApi';

export interface RightPanelContextValue {
  sessionId: string | null;
  workspaceId: string | null;
  session: PanelSession | null;
  workspace: PanelWorkspace | null;
  account: PanelAccount | null;
  accounts: PanelAccount[];
  accountsLoaded: boolean;
  accountError: string | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export interface UseRightPanelContextParams {
  sessionId?: string;
  workspaceId?: string;
  enabled?: boolean;
}

const ACCOUNT_EVENT_TYPES = new Set(['accounts_changed', 'account_login_succeeded', 'accounts_list']);

function pickPrimaryAccount(accounts: PanelAccount[]): PanelAccount | null {
  return accounts.find((account) => account.isDefault) ?? accounts[0] ?? null;
}

export function useRightPanelContext({ sessionId, workspaceId, enabled = true }: UseRightPanelContextParams): RightPanelContextValue {
  const [session, setSession] = useState<PanelSession | null>(null);
  const [workspace, setWorkspace] = useState<PanelWorkspace | null>(null);
  const [accounts, setAccounts] = useState<PanelAccount[]>([]);
  const [accountsLoaded, setAccountsLoaded] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const refresh = useCallback(() => setReloadToken((value) => value + 1), []);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    const loadAccounts = fetchAccounts()
      .then((list) => {
        if (cancelled) return;
        setAccounts(list);
        setAccountError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setAccounts([]);
        setAccountError(panelErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setAccountsLoaded(true);
      });

    const loadContext = async () => {
      let nextSession: PanelSession | null = null;
      let contextError: string | null = null;
      if (sessionId) {
        try {
          nextSession = await fetchSession(sessionId);
        } catch (err) {
          contextError = panelErrorMessage(err);
        }
      }
      const resolvedWorkspaceId = workspaceId ?? nextSession?.workspaceId ?? null;
      let nextWorkspace: PanelWorkspace | null = null;
      if (resolvedWorkspaceId) {
        try {
          nextWorkspace = await fetchWorkspace(resolvedWorkspaceId);
        } catch (err) {
          contextError = contextError ?? panelErrorMessage(err);
        }
      }
      if (cancelled) return;
      setSession(nextSession);
      setWorkspace(nextWorkspace);
      setError(contextError);
    };

    void loadAccounts;
    void loadContext().finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [sessionId, workspaceId, reloadToken, enabled]);

  useEffect(() => {
    return onServerEvent((event) => {
      if (!enabled || !ACCOUNT_EVENT_TYPES.has(event.type)) return;
      void fetchAccounts()
        .then((list) => {
          setAccounts(list);
          setAccountsLoaded(true);
          setAccountError(null);
        })
        .catch((err) => {
          setAccountsLoaded(true);
          setAccountError(panelErrorMessage(err));
        });
    });
  }, [enabled]);

  return {
    sessionId: sessionId ?? null,
    workspaceId: workspace?.id ?? workspaceId ?? null,
    session,
    workspace,
    account: pickPrimaryAccount(accounts),
    accounts,
    accountsLoaded,
    accountError,
    loading,
    error,
    refresh,
  };
}

export default useRightPanelContext;
