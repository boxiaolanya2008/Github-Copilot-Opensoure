import { useEffect, useId, useState } from 'react';
import type { RefObject } from 'react';
import {
  accountStore,
  requestAccountLogin,
  requestCancelLogin,
  requestRefreshAccountAuth,
  useAccountStore,
} from '@/stores/accountStore';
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
}: AddAccountDialogProps) {
  const descriptionId = useId();
  const accounts = useAccountStore((state) => state.accounts);
  const userCode = useAccountStore((state) => state.userCode);
  const verificationUri = useAccountStore((state) => state.verificationUri);
  const authError = useAccountStore((state) => state.authError);
  const lastReauthorizedAccountId = useAccountStore((state) => state.lastReauthorizedAccountId);
  const [started, setStarted] = useState(false);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [initialCount, setInitialCount] = useState(accounts.length);

  const isRefresh = accountToRefresh !== null;
  const hostLabel = isRefresh && accountToRefresh && accountToRefresh.host !== 'github.com' ? accountToRefresh.host : 'GitHub.com';

  const closeDialog = () => {
    const state = accountStore.getState();
    if (requestId !== null && state.authenticatingRequestId === requestId) {
      if (state.isAuthenticating) void requestCancelLogin().catch(() => {});
      state.clearAuthFlow();
    } else if (
      requestId === null &&
      !state.isAuthenticating &&
      state.authenticatingRequestId === null &&
      state.authenticatingAccountId === null
    ) {
      state.clearAuthFlow();
    }
    setStarted(false);
    setRequestId(null);
    onClose();
  };

  const dismiss = () => {
    if (requestId !== null && accountStore.getState().authenticatingRequestId === requestId) {
      accountStore.getState().clearAuthFlow();
    }
    setStarted(false);
    setRequestId(null);
    onClose();
  };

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

  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) setStarted(false);
  }

  useEffect(() => {
    if (!isRefresh && started && accounts.length > initialCount) {
      void Promise.resolve().then(() => dismiss());
    }
  }, [accounts.length, started, initialCount, isRefresh]);

  useEffect(() => {
    if (isRefresh && accountToRefresh && started && lastReauthorizedAccountId === accountToRefresh.id) {
      void Promise.resolve().then(() => dismiss());
    }
  }, [lastReauthorizedAccountId, started, isRefresh, accountToRefresh]);

  const start = () => {
    setInitialCount(accounts.length);
    const id = crypto.randomUUID();
    setRequestId(id);
    accountStore.getState().startAccountAuthenticating(accountToRefresh?.id, id);
    const pending =
      isRefresh && accountToRefresh
        ? requestRefreshAccountAuth(accountToRefresh.id, id)
        : requestAccountLogin('github');
    setStarted(true);
    void pending.catch(() => {
      accountStore.getState().setAuthError('Unable to start authorization. Check your connection and try again.');
    });
  };

  if (!open) return null;

  const title = isRefresh ? 'Refresh GitHub authorization' : 'Add GitHub account';
  const showError = Boolean(authError);
  const errorRow = showError && (
    <p role="alert" className="text-body-ui text-default" data-selectable="true">
      {authError}
    </p>
  );

  let content;
  if (started) {
    content = showError ? (
      errorRow
    ) : (
      <AccountDeviceCodeView
        deviceCode={userCode ?? undefined}
        verificationUri={verificationUri ?? undefined}
        hostLabel={hostLabel}
        onRetry={start}
      />
    );
  } else {
    content = (
      <div className="space-y-4">
        <p className="text-body-ui text-muted">
          {isRefresh
            ? refreshDescription ?? 'Your GitHub authorization has expired, sign in again to continue.'
            : 'Click Authorize to get a device code, then enter it on GitHub.com.'}
        </p>
        {isRefresh && accountToRefresh && (
          <div className="rounded-large border border-default bg-muted p-4">
            <div className="flex items-center gap-3">
              <AuthAvatar src={accountToRefresh.avatarUrl} fullName={accountToRefresh.name || accountToRefresh.login} size={40} />
              <div className="min-w-0">
                <p className="truncate text-body-ui font-medium text-default">{accountToRefresh.name || accountToRefresh.login}</p>
                <p className="truncate text-body-small text-muted">
                  {accountToRefresh.kind === 'microsoft'
                    ? accountToRefresh.secondaryLabel
                    : `@${accountToRefresh.login} · ${accountToRefresh.host}`}
                </p>
              </div>
            </div>
          </div>
        )}
        {errorRow}
      </div>
    );
  }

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
          {content}
          {(!started || showError) && (
            <p id={descriptionId} className="mt-4 text-body-ui text-muted">
              Your default browser opens automatically. Enter the device code on {hostLabel} to authorize the app, then return here to continue.
            </p>
          )}
        </div>
        <footer className="flex items-center justify-end gap-2 p-4 pt-2">
          <Button variant="default" onClick={closeDialog}>
            Cancel
          </Button>
          {(!started || showError) && (
            <Button variant="primary" onClick={start} aria-describedby={descriptionId}>
              {authorizationLabel}
            </Button>
          )}
        </footer>
      </div>
    </div>
  );
}
