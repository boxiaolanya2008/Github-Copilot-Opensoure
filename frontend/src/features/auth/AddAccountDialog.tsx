import { useEffect, useId, useRef, useState } from 'react';
import type { RefObject } from 'react';
import {
  accountStore,
  requestCancelLogin,
  requestRefreshAccountAuth,
} from '@/stores/accountStore';
import type { Account } from '@shared/domain/accounts';
import { AuthAvatar } from './AccountAuthFlow';
import { Button } from './Button';
import { CloseIcon, SpinnerIcon } from './icons';
import { SignIn, type SignInMethod } from './SignIn';

export interface AddAccountDialogProps {
  open: boolean;
  onClose: () => void;
  accountToRefresh?: Account | null;
  refreshDescription?: string;
  authorizationLabel?: string;
  finalFocus?: RefObject<HTMLElement> | HTMLElement | null;
  host?: string;
  initialMethod?: SignInMethod;
}

export function AddAccountDialog({
  open,
  onClose,
  accountToRefresh = null,
  refreshDescription,
  authorizationLabel = 'Authorize',
  host,
  initialMethod = 'device',
}: AddAccountDialogProps) {
  const descriptionId = useId();
  const [checking, setChecking] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const startedRef = useRef(false);

  const isRefresh = accountToRefresh !== null;

  useEffect(() => {
    startedRef.current = open;
    if (!open) {
      setChecking(false);
      setRefreshError(null);
    }
  }, [open]);

  useEffect(
    () => () => {
      if (startedRef.current) {
        const state = accountStore.getState();
        if (state.isAuthenticating) void requestCancelLogin().catch(() => {});
        state.clearAuthFlow();
      }
    },
    [],
  );

  function closeDialog(): void {
    startedRef.current = false;
    const state = accountStore.getState();
    if (state.isAuthenticating) void requestCancelLogin().catch(() => {});
    state.clearAuthFlow();
    setChecking(false);
    setRefreshError(null);
    onClose();
  }

  const recheckAuthorization = async () => {
    if (!accountToRefresh) return;
    setChecking(true);
    setRefreshError(null);
    const requestId = crypto.randomUUID();
    accountStore.getState().startAccountAuthenticating(accountToRefresh.id, requestId);
    try {
      const result = await requestRefreshAccountAuth(accountToRefresh.id, requestId);
      if (result.started) {
        closeDialog();
      } else {
        const message = result.message ?? accountStore.getState().authError ?? 'GitHub rejected the stored token. Sign in again.';
        setRefreshError(message);
        accountStore.getState().setAuthError(message);
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      setRefreshError(message);
      accountStore.getState().setAuthError(message);
    } finally {
      setChecking(false);
    }
  };

  if (!open) return null;

  const title = isRefresh ? 'Refresh GitHub authorization' : 'Add GitHub account';
  const hostLabel = isRefresh && accountToRefresh && accountToRefresh.host !== 'github.com' ? accountToRefresh.host : 'GitHub.com';

  return (
    <div className="z-dialog">
      <div className="fixed inset-0 z-dialog bg-[var(--background-color-overlay-backdrop)] transition-none" data-window-backdrop="" onClick={closeDialog} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${descriptionId}-title`}
        className="rounded-large surface-overlay text-default z-dialog fixed pixel-center max-w-[calc(100vw-3rem)] max-h-[calc(100dvh-3rem)] w-[480px] h-auto flex flex-col overflow-hidden outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 p-4 pb-2">
          <h2 id={`${descriptionId}-title`} className="text-title-small font-semibold text-default">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={closeDialog}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-medium text-muted hover:bg-button-invisible-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          >
            <CloseIcon size={16} />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
          {isRefresh && accountToRefresh ? (
            <div className="flex flex-col gap-3">
              <p className="text-body-ui text-muted">
                {refreshDescription ?? 'Re-check the stored token with GitHub, or sign in again to replace it.'}
              </p>
              <div className="rounded-large border border-default bg-muted p-4">
                <div className="flex items-center gap-3">
                  <AuthAvatar src={accountToRefresh.avatarUrl} fullName={accountToRefresh.name || accountToRefresh.login} size={40} />
                  <div className="min-w-0">
                    <p className="truncate text-body-ui font-medium text-default">{accountToRefresh.name || accountToRefresh.login}</p>
                    <p className="truncate text-body-small text-muted">@{accountToRefresh.login} · {accountToRefresh.host}</p>
                  </div>
                </div>
              </div>
              {refreshError && (
                <div role="alert" className="rounded-medium border border-danger px-3 py-2 text-body-small text-danger">
                  <p data-selectable="true">{refreshError}</p>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Button
                  variant="primary"
                  size="small"
                  onClick={() => void recheckAuthorization()}
                  disabled={checking}
                  leadingVisual={checking ? <SpinnerIcon size={14} /> : undefined}
                >
                  {checking ? 'Checking…' : authorizationLabel}
                </Button>
              </div>
              <div className="border-t border-muted pt-3">
                <p className="mb-2 text-body-small text-muted">Or sign in again with a personal access token or device code:</p>
                <SignIn host={accountToRefresh.host} initialMethod="token" compact onSignedIn={closeDialog} />
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-body-ui text-muted">
                Sign in to {hostLabel} with a personal access token, or authorize the app with a device code in your browser.
              </p>
              <SignIn host={host} initialMethod={initialMethod} compact onSignedIn={closeDialog} />
            </div>
          )}
        </div>
        <footer className="flex items-center justify-end gap-2 p-4 pt-2">
          <Button variant="default" onClick={closeDialog}>
            Cancel
          </Button>
        </footer>
      </div>
    </div>
  );
}
