import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import {
  accountStore,
  requestCancelLogin,
  requestRefreshAccountAuth,
  useAccountStore,
} from '@/stores/accountStore';
import type { Account, AccountKind } from '@shared/domain/accounts';
import { Button } from './Button';
import { SignIn } from './SignIn';
import { SpinnerIcon } from './icons';

export interface SectionHeadingProps {
  title: string;
  description?: string;
  className?: string;
  titleRef?: RefObject<HTMLHeadingElement>;
  children?: ReactNode;
}

export function SectionHeading({ title, description, className, titleRef, children }: SectionHeadingProps) {
  return (
    <section className={className}>
      <h2
        ref={titleRef}
        tabIndex={titleRef ? -1 : undefined}
        className="rounded-small text-body-ui leading-body-ui font-semibold text-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default"
      >
        {title}
      </h2>
      {description && <p className="mt-0.5 text-body-ui text-muted">{description}</p>}
      <div className="mt-2 flex flex-col gap-5">{children}</div>
    </section>
  );
}

export function focusHeadingOrSection(heading: HTMLElement | null, focusable: boolean): void {
  const active = document.activeElement;
  const activeIsBody = !active || active === document.body || !(active as Element).isConnected;
  if (activeIsBody && heading && focusable) heading.focus();
}

export interface AuthAvatarProps {
  src?: string | null;
  fullName: string;
  size?: number;
}

export function AuthAvatar({ src, fullName, size = 32 }: AuthAvatarProps) {
  const initial = fullName.trim().charAt(0).toUpperCase() || '?';
  if (!src) {
    return (
      <span
        aria-hidden="true"
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-neutral-muted text-body-small font-medium text-default"
        style={{ width: size, height: size }}
      >
        {initial}
      </span>
    );
  }
  return <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full" />;
}

function AccountSummaryRow({ account, refreshed }: { account: Account; refreshed: boolean }) {
  const primaryName = account.name || account.login;
  return (
    <div className="flex items-center gap-3 rounded-medium bg-muted p-3">
      <AuthAvatar src={account.avatarUrl} fullName={primaryName} size={40} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="min-w-0 truncate text-body-ui font-medium text-default">{primaryName}</p>
          {!refreshed && (
            <span className="shrink-0 rounded-medium bg-neutral-muted px-1.5 py-0.5 text-caption text-muted">Checking</span>
          )}
        </div>
        <p className="text-body-ui text-muted">@{account.login} · {account.host}</p>
      </div>
    </div>
  );
}

function kindDisplayName(kind: AccountKind): string {
  if (kind === 'microsoft') return 'Microsoft';
  if (kind === 'google') return 'Google Workspace';
  return 'GitHub';
}

export interface AccountAuthFlowProps {
  mode: 'add' | 'refresh';
  accountKind?: AccountKind;
  accountToRefresh?: Account | null;
  host?: string;
  onBack: () => void;
  loadingCode?: string;
  expectedAuthRequestId?: string;
  announcementRegion?: HTMLElement | null;
  headingRef?: RefObject<HTMLHeadingElement>;
}

export function AccountAuthFlow({
  mode,
  accountKind,
  accountToRefresh = null,
  host,
  onBack,
  headingRef,
}: AccountAuthFlowProps) {
  const kind: AccountKind = accountKind ?? 'github';
  const account = accountToRefresh ?? null;
  const accounts = useAccountStore((state) => state.accounts);
  const [checking, setChecking] = useState(false);
  const [refreshed, setRefreshed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const closeFlow = () => {
    accountStore.getState().clearAuthFlow();
    onBack();
  };

  if (mode === 'add') {
    const label = host && host !== 'github.com' ? host : 'GitHub.com';
    return (
      <div className="flex flex-col gap-5">
        <SectionHeading
          title={`Add ${kind === 'github' ? 'GitHub' : kindDisplayName(kind)} account`}
          description={`Sign in to ${label} with a device code or a personal access token.`}
          titleRef={headingRef}
        >
          <SignIn
            host={host}
            onSignedIn={() => {
              accountStore.getState().clearAuthFlow();
              onBack();
            }}
          />
        </SectionHeading>
        <section>
          <Button
            variant="default"
            size="small"
            onClick={() => {
              void requestCancelLogin().catch(() => {});
              closeFlow();
            }}
          >
            Cancel
          </Button>
        </section>
      </div>
    );
  }

  const startRefresh = async () => {
    if (!account) return;
    setChecking(true);
    setError(null);
    setRefreshed(false);
    const requestId = crypto.randomUUID();
    accountStore.getState().startAccountAuthenticating(account.id, requestId);
    try {
      const result = await requestRefreshAccountAuth(account.id, requestId);
      if (result.started) {
        setRefreshed(true);
        timerRef.current = setTimeout(() => {
          accountStore.getState().clearAuthFlow();
          onBack();
        }, 1200);
      } else {
        const message = result.message ?? accountStore.getState().authError ?? 'GitHub rejected the stored token. Sign in again.';
        setError(message);
        accountStore.getState().setAuthError(message);
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      setError(message);
      accountStore.getState().setAuthError(message);
    } finally {
      setChecking(false);
    }
  };

  const title = error ? 'Authorization failed' : refreshed ? 'Authorization refreshed' : 'Update authorization';
  const latestAccount = account ? accounts.find((item) => item.id === account.id) ?? account : null;

  return (
    <div className="flex flex-col gap-5">
      <SectionHeading
        title={title}
        description={latestAccount ? `Re-check the stored token for @${latestAccount.login} on ${latestAccount.host}, or sign in again.` : undefined}
        titleRef={headingRef}
      >
        {error && (
          <div className="animate-fade-in rounded-medium border border-danger px-3 py-2 text-body-small text-danger" role="alert">
            <p data-selectable="true">{error}</p>
          </div>
        )}
        {latestAccount && <AccountSummaryRow account={latestAccount} refreshed={refreshed} />}
        {checking && (
          <div className="flex items-center gap-2 text-body-small text-muted" role="status">
            <SpinnerIcon size={16} className="shrink-0" />
            <span>Checking authorization with GitHub…</span>
          </div>
        )}
        {refreshed && (
          <div className="flex items-center gap-2 text-body-small text-muted animate-fade-in" aria-live="polite">
            <SpinnerIcon size={16} className="shrink-0" />
            <span>Authorization refreshed</span>
          </div>
        )}
        {!refreshed && latestAccount && (
          <SignIn
            host={latestAccount.host}
            initialMethod="token"
            onSignedIn={() => {
              accountStore.getState().clearAuthFlow();
              onBack();
            }}
          />
        )}
      </SectionHeading>
      <section>
        <div className="flex items-center gap-2">
          <Button variant="default" size="small" onClick={closeFlow}>
            {refreshed ? 'Back to accounts' : 'Cancel'}
          </Button>
          {!refreshed && latestAccount && (
            <Button variant="primary" size="small" onClick={() => void startRefresh()} disabled={checking}>
              {error ? 'Try again' : 'Check authorization'}
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}

export const ENTERPRISE_CLOUD_HOST_SUFFIX = '.ghe.com';
