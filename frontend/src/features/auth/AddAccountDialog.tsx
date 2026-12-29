import { useEffect, useId, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { accountStore, useAccountStore } from '@/stores/accountStore';
import { requestAccountLogin, requestCancelLogin, requestRefreshAccountAuth } from '@/stores/accountStore';
import type { Account } from '@shared/domain/accounts';
import { AccountDeviceCodeView } from './AccountDeviceCodeView';
import { AuthAvatar } from './AccountAuthFlow';
import { Button } from './Button';
import { CloseIcon } from './icons';

export interface AddAccountDialogProps {
  open: boolean;
  onClose: () => void;
  accountToRefresh?: Account | null;
  refreshDescription?: string;
  authorizationLabel?: string;
  finalFocus?: RefObject<HTMLElement> | HTMLElement | null;
}

export function AddAccountDialog({
  open,
  onClose,
  accountToRefresh = null,
  refreshDescription,
  authorizationLabel = 'Authorize',
  finalFocus,
}: AddAccountDialogProps) {
  const descriptionId = useId();
  const userCode = useAccountStore((state) => state.userCode);
  const verificationUri = useAccountStore((state) => state.verificationUri);
  const authenticatingRequestId = useAccountStore((state) => state.authenticatingRequestId);
  const authError = useAccountStore((state) => state.authError);
  const authenticatingAccountId = useAccountStore((state) => state.authenticatingAccountId);
  const lastReauthorizedAccountId = useAccountStore((state) => state.lastReauthorizedAccountId);
  const accountCount = useAccountStore((state) => state.accounts.length);

  const [authorized, setAuthorized] = useState(false);
  const [requestId, setRequestId] = useState<string | null>(null);

  const isRefresh = accountToRefresh !== null;
  const hostLabel = isRefresh && accountToRefresh && accountToRefresh.host !== 'github.com' ? accountToRefresh.host : 'GitHub.com';

  useEffect(() => {
    if (open) setAuthorized(false);
  }, [open]);

  const startedCountRef = useRef(accountCount);
  if (!isRefresh && authorized && accountCount < startedCountRef.current) {
    startedCountRef.current = accountCount;
  }

  useEffect(() => {
    if (!isRefresh && authorized && accountCount > startedCountRef.current) {
      let cancelled = false;
      void Promise.resolve().then(() => {
        if (!cancelled) closeDialog();
      });
      return () => {
        cancelled = true;
      };
    }
  }, [accountCount, isRefresh, authorized]);

  useEffect(() => {
    if (isRefresh && accountToRefresh && authorized && lastReauthorizedAccountId === accountToRefresh.id) {
      let cancelled = false;
      void Promise.resolve().then(() => {
        if (!cancelled) closeDialog();
      });
      return () => {
        cancelled = true;
      };
    }
  }, [accountToRefresh, authorized, lastReauthorizedAccountId, isRefresh]);

  useEffect(() => {
    if (!open || requestId === null) return;
    return () => {
      const state = accountStore.getState();
      if (state.authenticatingRequestId === requestId) {
        if (state.isAuthenticating) void requestCancelLogin().catch(() => {});
        state.clearAuthFlow();
      }
    };
  }, [open, requestId]);

  function closeDialog(): void {
    const state = accountStore.getState();
    if (requestId !== null && state.authenticatingRequestId === requestId) {
      if (state.isAuthenticating) void requestCancelLogin().catch(() => {});
      state.clearAuthFlow();
    } else if (requestId === null && !state.isAuthenticating && state.authenticatingRequestId === null && state.authenticatingAccountId === null) {
      state.clearAuthFlow();
    }
    setAuthorized(false);
    setRequestId(null);
    onClose();
  }

  function handleAuthorize(): void {
    const state = accountStore.getState();
    startedCountRef.current = accountCount;
    const nextRequestId = crypto.randomUUID();
    setRequestId(nextRequestId);
    state.startAccountAuthenticating(accountToRefresh?.id, nextRequestId);
    const pending =
      isRefresh && accountToRefresh
        ? requestRefreshAccountAuth(accountToRefresh.id, nextRequestId)
        : requestAccountLogin('github');
    if (!pending) {
      state.setAuthError('Unable to start authorization. Check your connection and try again.');
      return;
    }
    pending.catch(() => {
      accountStore.getState().setAuthError('Unable to start authorization. Check your connection and try again.');
    });
    setAuthorized(true);
  }

  if (!open) return null;

  const showDeviceCode = authorized && !authError;
  const title = isRefresh ? 'Refresh GitHub authorization' : 'Add GitHub account';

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
        <div className="flex flex-col gap-4 px-4 pb-4">
          {authorized ? (
            authError ? (
              <p role="alert" className="text-body-ui text-default" data-selectable="true">
                {authError}
              </p>
            ) : (
              <AccountDeviceCodeView
                deviceCode={userCode ?? undefined}
                verificationUri={verificationUri ?? undefined}
                hostLabel={hostLabel}
                onRetry={handleAuthorize}
              />
            )
          ) : (
            <div className="space-y-4">
              <p className="text-body-ui text-muted">
                {isRefresh
                  ? refreshDescription ?? 'Your GitHub authorization has expired, sign in again to continue.'
                  : 'Click Authorize to get a device code, then enter it on GitHub.com.'}
              </p>
              {isRefresh && accountToRefresh && (
                <div className="rounded-large border border-default bg-muted p-4">
                  <div className="flex items-center gap-3">
                    <AuthAvatar src={accountToRefresh.avatarUrl} fullName={accountToRefresh.name ?? accountToRefresh.login} size={40} />
                    <div className="min-w-0">
                      <p className="truncate text-body-ui font-medium text-default">{accountToRefresh.name ?? accountToRefresh.login}</p>
                      <p className="truncate text-body-small text-muted">
                        {accountToRefresh.kind === 'microsoft'
                          ? accountToRefresh.secondaryLabel
                          : `@${accountToRefresh.login} · ${accountToRefresh.host}`}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
          {(!authorized || authError) && (
            <p id={descriptionId} className="mt-4 text-body-ui text-muted">
              Your default browser opens automatically. Enter the device code on {hostLabel} to authorize the app, then return here to continue.
            </p>
          )}
        </div>
        <footer className="flex items-center justify-end gap-2 p-4 pt-2">
          <Button variant="default" onClick={closeDialog}>
            Cancel
          </Button>
          {(!authorized || authError) && (
            <Button variant="primary" onClick={handleAuthorize} aria-describedby={descriptionId}>
              {authorizationLabel}
            </Button>
          )}
        </footer>
      </div>
    </div>
  );
}
