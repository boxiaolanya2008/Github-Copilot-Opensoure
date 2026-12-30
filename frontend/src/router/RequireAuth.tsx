import { useEffect, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  accountStore,
  bindAccountEvents,
  requestAccountsList,
  useAccountStore,
} from '@/stores/accountStore';
import { hasPersistedAuthSession } from '@/lib/authPersistence';
import { PATHS } from './paths';

function returnPathFromState(state: unknown): string | null {
  if (!state || typeof state !== 'object') return null;
  const from = (state as { from?: unknown }).from;
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return null;
  if (from === PATHS.signIn) return null;
  return from;
}

function hasSignedInAccount(isAuthenticated: boolean, accounts: readonly { kind: string }[]): boolean {
  return isAuthenticated || accounts.some((account) => account.kind === 'github');
}

function useAccountBootstrap(): void {
  useEffect(() => {
    const unbind = bindAccountEvents();
    if (!accountStore.getState().accountsLoaded) {
      void requestAccountsList().catch(() => {
        accountStore.getState().setAuthLoaded();
      });
    }
    return unbind;
  }, []);
}

interface RequireAuthProps {
  children?: ReactNode;
}

export function RequireAuth({ children }: RequireAuthProps) {
  const location = useLocation();
  const accountsLoaded = useAccountStore((state) => state.accountsLoaded);
  const isAuthenticated = useAccountStore((state) => state.isAuthenticated);
  const accounts = useAccountStore((state) => state.accounts);
  useAccountBootstrap();

  if (!accountsLoaded) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-screen items-center justify-center text-body-ui text-muted"
      >
        Loading…
      </div>
    );
  }

  if (!hasSignedInAccount(isAuthenticated, accounts)) {
    return (
      <Navigate
        to={PATHS.signIn}
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  return children ? <>{children}</> : <Outlet />;
}

export function SignInGate({ children }: RequireAuthProps) {
  const location = useLocation();
  const accountsLoaded = useAccountStore((state) => state.accountsLoaded);
  const isAuthenticated = useAccountStore((state) => state.isAuthenticated);
  const accounts = useAccountStore((state) => state.accounts);
  useAccountBootstrap();

  if (accountsLoaded && hasSignedInAccount(isAuthenticated, accounts)) {
    return <Navigate to={returnPathFromState(location.state) ?? PATHS.home} replace />;
  }

  if (!accountsLoaded && hasPersistedAuthSession()) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-screen items-center justify-center text-body-ui text-muted"
      >
        Loading…
      </div>
    );
  }

  return <>{children}</>;
}

export default RequireAuth;
