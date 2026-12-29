import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { accountStore, useAccountStore } from '@/stores/accountStore';
import {
  requestAccountLogin,
  requestCancelLogin,
  requestRefreshAccountAuth,
} from '@/stores/accountStore';
import type { Account, AccountKind } from '@shared/domain/accounts';
import { AccountDeviceCodeView } from './AccountDeviceCodeView';
import { Button } from './Button';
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
  const primaryName = account.name ?? account.login;
  const secondary = account.kind === 'microsoft' ? account.secondaryLabel : `@${account.login} · ${account.host}`;
  return (
    <div className="flex items-center gap-3 rounded-medium bg-muted p-3">
      <AuthAvatar src={account.avatarUrl} fullName={primaryName} size={40} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="min-w-0 truncate text-body-ui font-medium text-default">{primaryName}</p>
          {!refreshed && (
            <span className="shrink-0 rounded-medium bg-neutral-muted px-1.5 py-0.5 text-caption text-muted">Refreshing</span>
          )}
        </div>
        <p className="text-body-ui text-muted">{secondary}</p>
      </div>
    </div>
  );
}

function useRequestIdState(initialRequestId: string | undefined): [string | undefined, () => string] {
  const [state, setState] = useState({ initialRequestId, requestId: initialRequestId });
  if (state.initialRequestId !== initialRequestId) {
    setState({ initialRequestId, requestId: initialRequestId });
  }
  const regenerate = () => {
    const next = crypto.randomUUID();
    setState({ initialRequestId, requestId: next });
    return next;
  };
  return [state.requestId, regenerate];
}

function kindDisplayName(kind: AccountKind): string {
  if (kind === 'microsoft') return 'Microsoft';
  if (kind === 'google') return 'Google Workspace';
  return 'GitHub';
}

function deviceHostForKind(kind: AccountKind): string | undefined {
  if (kind === 'microsoft') return 'dev.azure.com';
  if (kind === 'google') return 'googleapis.com';
  return undefined;
}

export interface AccountAuthFlowProps {
  mode: 'add' | 'refresh';
  accountKind?: AccountKind;
  accountToRefresh?: Account | null;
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
  onBack,
  loadingCode,
  expectedAuthRequestId,
  headingRef,
}: AccountAuthFlowProps) {
  const kind: AccountKind = accountKind ?? 'github';
  const account = accountToRefresh ?? null;
  const [requestId, regenerateRequestId] = useRequestIdState(expectedAuthRequestId);

  const currentAuthRequestId = accountStore.getState().authenticatingRequestId;
  const isCurrentAuth = requestId === undefined || currentAuthRequestId === requestId;

  const userCode = useAccountStore((state) => state.userCode);
  const verificationUri = useAccountStore((state) => state.verificationUri);
  const authError = useAccountStore((state) => state.authError);
  const authenticatingAccountId = useAccountStore((state) => state.authenticatingAccountId);
  const lastReauthorizedAccountId = useAccountStore((state) => state.lastReauthorizedAccountId);
  const lastReauthorizedRequestId = useAccountStore((state) => state.lastReauthorizedRequestId);
  const accounts = useAccountStore((state) => state.accounts);

  const deviceCode = isCurrentAuth ? userCode : null;
  const deviceVerificationUri = isCurrentAuth ? verificationUri : null;
  const flowError = isCurrentAuth ? authError : null;

  const clearAuthFlow = accountStore.getState().clearAuthFlow;
  const startAccountAuthenticating = accountStore.getState().startAccountAuthenticating;

  const lastDeclined = useAccountStore((state) => state.authIssue?.reason === 'permission_declined');

  const seenCodeRef = useRef<string | null>(deviceCode ?? null);
  const [succeeded, setSucceeded] = useState(false);
  const completedRef = useRef<'running' | 'succeeded'>('running');

  useEffect(() => {
    if (!isCurrentAuth) return;
    if (!lastReauthorizedAccountId) return;
    if (mode === 'add' && kind === 'microsoft') {
      if (account?.id === authenticatingAccountId && lastReauthorizedRequestId === null) onBack();
      return;
    }
    if (lastReauthorizedRequestId === requestId) onBack();
  }, [kind, account?.id, requestId, lastReauthorizedAccountId, lastReauthorizedRequestId, authenticatingAccountId, lastDeclined, mode, onBack, isCurrentAuth]);

  useEffect(() => {
    const cleanup = () => {
      window.setTimeout(() => {
        const state = accountStore.getState();
        if (!state.isAuthenticating || (requestId !== undefined && state.authenticatingRequestId !== requestId)) {
          if (completedRef.current === 'running') {
            void requestCancelLogin().catch(() => {});
            clearAuthFlow();
          } else if (completedRef.current === 'succeeded') {
            clearAuthFlow();
          }
        }
      }, 50);
    };
    return cleanup;
  }, [requestId, clearAuthFlow]);

  const initialAccountIdsRef = useRef(new Set(accounts.map((item) => item.id)));
  const knownHost = deviceHostForKind(kind);
  const completedAuth =
    mode === 'add'
      ? isCurrentAuth &&
        accounts.some(
          (item) =>
            item.kind === kind &&
            (knownHost === undefined || item.host === knownHost) &&
            !initialAccountIdsRef.current.has(item.id),
        )
      : account !== null && lastReauthorizedAccountId === account.id && (requestId === undefined || lastReauthorizedRequestId === requestId);
  const [wasComplete, setWasComplete] = useState(false);
  if (wasComplete !== completedAuth) {
    setWasComplete(completedAuth);
    if (completedAuth) setSucceeded(true);
  }

  useEffect(() => {
    if (succeeded) completedRef.current = 'succeeded';
  }, [succeeded]);

  const refreshing = succeeded && mode === 'refresh';

  useLayoutEffect(() => {
    if (refreshing) focusHeadingOrSection((headingRef?.current ?? null) as HTMLElement | null, true);
  }, [refreshing, headingRef]);

  useEffect(() => {
    if (!succeeded) return;
    const timer = setTimeout(() => {
      const state = accountStore.getState();
      const stillActive =
        requestId !== undefined &&
        (state.isAuthenticating || state.authError !== null || state.authenticatingRequestId !== null) &&
        state.authenticatingRequestId !== requestId &&
        !(state.lastReauthorizedAccountId !== null && state.lastReauthorizedRequestId !== requestId);
      if (!stillActive) {
        clearAuthFlow();
        onBack();
      }
    }, mode === 'add' ? 0 : 1500);
    return () => clearTimeout(timer);
  }, [requestId, mode, clearAuthFlow, onBack, succeeded]);

  const start = () => {
    completedRef.current = 'running';
    let nextRequestId = requestId;
    if (mode === 'refresh' && account) nextRequestId = regenerateRequestId();
    setSucceeded(false);
    startAccountAuthenticating(mode === 'refresh' ? account?.id : undefined, nextRequestId);
    const pending =
      mode === 'refresh' && account
        ? requestRefreshAccountAuth(account.id, nextRequestId ?? '')
        : requestAccountLogin(kind);
    pending.catch((error: unknown) => {
      accountStore.getState().setAuthError(error instanceof Error ? error.message : String(error));
    });
    if (headingRef?.current) headingRef.current.focus();
  };

  const title = flowError
    ? 'Authorization failed'
    : refreshing
      ? 'Authorization refreshed'
      : mode === 'refresh'
        ? 'Update authorization'
        : `Add ${kindDisplayName(kind)} account`;

  const description =
    kind === 'microsoft'
      ? undefined
      : kind === 'google'
        ? "Authorize Google Workspace in your browser. This is a limited preview, and your Google account must be added to Google's allow-list before you can sign in."
        : 'Authorize with GitHub.com in your browser using a device code.';

  const hostLabel = kind === 'github' ? 'GitHub.com' : account?.host ?? 'GitHub.com';

  return (
    <div className="flex flex-col gap-5">
      <SectionHeading title={title} description={description} titleRef={headingRef}>
        {flowError && (
          <div className="animate-fade-in rounded-medium border border-danger px-3 py-2 text-body-small text-danger" role="alert">
            <p data-selectable="true">{flowError}</p>
          </div>
        )}
        {mode === 'refresh' && account && <AccountSummaryRow account={account} refreshed={refreshing} />}
        {!flowError && !refreshing && kind === 'github' && (
          <AccountDeviceCodeView
            deviceCode={deviceCode ?? undefined}
            verificationUri={deviceVerificationUri ?? undefined}
            hostLabel="GitHub.com"
            loadingCode={loadingCode}
            onRetry={start}
          />
        )}
        {!flowError && !refreshing && (kind === 'microsoft' || kind === 'google') && (
          <div className="flex items-center gap-3 text-body-small text-muted animate-fade-in" role="status">
            <SpinnerIcon size={16} className="shrink-0" />
            <span>
              {kind === 'google'
                ? 'Complete Google sign in in your browser. This window will update automatically.'
                : 'Complete Microsoft sign-in. The app will update automatically.'}
            </span>
          </div>
        )}
        {refreshing && (
          <div className="flex items-center gap-2 text-muted text-body-small animate-fade-in" aria-live="polite">
            <SpinnerIcon size={16} className="shrink-0" />
            <span>Authorization refreshed</span>
          </div>
        )}
      </SectionHeading>
      <section>
        <div className="flex items-center gap-2">
          <Button variant="default" size="small" onClick={onBack}>
            {refreshing ? 'Back to accounts' : 'Cancel'}
          </Button>
          {!succeeded && flowError && (
            <Button variant="primary" size="small" onClick={start}>
              Try again
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}

export const ENTERPRISE_CLOUD_HOST_SUFFIX = '.ghe.com';
