import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import {
  accountStore,
  requestAccountLogin,
  requestCancelLogin,
  requestRefreshAccountAuth,
  useAccountStore,
} from '@/stores/accountStore';
import type { Account, AccountKind } from '@shared/domain/accounts';
import { Button } from './Button';
import { AccountDeviceCodeView } from './AccountDeviceCodeView';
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

function AccountSummaryRow({ mode, account, succeeded }: { mode: 'add' | 'refresh'; account: Account | null; succeeded: boolean }) {
  if (mode !== 'refresh' || !account) return null;
  const name = account.name || account.login;
  const secondary = account.kind === 'microsoft' ? account.secondaryLabel : `@${account.login} · ${account.host}`;
  return (
    <div className="flex items-center gap-3 rounded-medium bg-muted p-3">
      <AuthAvatar src={account.avatarUrl} fullName={name} size={40} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="min-w-0 truncate text-body-ui font-medium text-default">{name}</p>
          {!succeeded && (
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
    const requestId = crypto.randomUUID();
    setState({ initialRequestId, requestId });
    return requestId;
  };

  return [state.requestId, regenerate];
}

function kindDisplayName(kind: AccountKind): string {
  if (kind === 'microsoft') return 'Microsoft';
  if (kind === 'google') return 'Google Workspace';
  return 'GitHub';
}

function kindHost(kind: AccountKind): string | undefined {
  if (kind === 'microsoft') return 'dev.azure.com';
  if (kind === 'google') return 'googleapis.com';
  return undefined;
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
  loadingCode,
  expectedAuthRequestId,
  announcementRegion,
  headingRef,
}: AccountAuthFlowProps) {
  const kind: AccountKind = accountKind ?? 'github';
  const account = accountToRefresh ?? null;
  const [requestId, regenerateRequestId] = useRequestIdState(expectedAuthRequestId);
  const authenticatingRequestId = useAccountStore((state) => state.authenticatingRequestId);
  const isAuthenticating = useAccountStore((state) => state.isAuthenticating);
  const userCode = useAccountStore((state) => state.userCode);
  const verificationUri = useAccountStore((state) => state.verificationUri);
  const authError = useAccountStore((state) => state.authError);
  const lastReauthorizedAccountId = useAccountStore((state) => state.lastReauthorizedAccountId);
  const lastReauthorizedRequestId = useAccountStore((state) => state.lastReauthorizedRequestId);
  const accounts = useAccountStore((state) => state.accounts);
  const [initialAccountIds] = useState<Set<string>>(() => new Set(accounts.map((item) => item.id)));
  const [succeeded, setSucceeded] = useState(false);
  const statusRef = useRef<'running' | 'succeeded'>('running');
  const fallbackHeadingRef = useRef<HTMLHeadingElement>(null);

  const requestMatches = requestId === undefined || authenticatingRequestId === requestId;
  const deviceCode = requestMatches ? userCode ?? undefined : undefined;
  const deviceVerificationUri = requestMatches ? verificationUri ?? undefined : undefined;
  const errorMessage = requestMatches ? authError : null;
  const refreshed = succeeded && mode === 'refresh';

  useEffect(() => {
    if (!announcementRegion) return;
    announcementRegion.textContent = mode === 'add' && succeeded ? 'Account added' : '';
  }, [announcementRegion, mode, succeeded]);

  const cancelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (cancelTimerRef.current) clearTimeout(cancelTimerRef.current);
      cancelTimerRef.current = setTimeout(() => {
        cancelTimerRef.current = null;
        const state = accountStore.getState();
        if (!state.isAuthenticating) return;
        if (requestId !== undefined && state.authenticatingRequestId !== requestId) return;
        if (statusRef.current === 'running') {
          void requestCancelLogin().catch(() => {});
          state.clearAuthFlow();
        } else if (statusRef.current === 'succeeded') {
          state.clearAuthFlow();
        }
      }, 50);
    };
  }, [requestId]);

  const expectedHost = kindHost(kind);
  const completed =
    mode === 'add'
      ? requestMatches &&
        accounts.some(
          (item) => item.kind === kind && (expectedHost === undefined || item.host === expectedHost) && !initialAccountIds.has(item.id),
        )
      : account !== null &&
        lastReauthorizedAccountId === account.id &&
        (requestId === undefined || lastReauthorizedRequestId === requestId);

  useEffect(() => {
    if (completed !== succeeded) {
      setSucceeded(completed);
    }
  }, [completed, succeeded]);

  useEffect(() => {
    if (succeeded) statusRef.current = 'succeeded';
  }, [succeeded]);

  useLayoutEffect(() => {
    if (!refreshed) return;
    focusHeadingOrSection((headingRef ?? fallbackHeadingRef).current, true);
  }, [refreshed, headingRef]);

  useEffect(() => {
    if (!succeeded) return;
    const timer = setTimeout(
      () => {
        const state = accountStore.getState();
        if (requestId !== undefined) {
          const stillAuthenticatingOrFailed =
            state.isAuthenticating || state.authError !== null || state.authenticatingRequestId !== null;
          const requestStillCurrent = state.authenticatingRequestId !== requestId;
          const refreshMismatch =
            state.lastReauthorizedAccountId !== null && state.lastReauthorizedRequestId !== requestId;
          if (stillAuthenticatingOrFailed && !requestStillCurrent) return;
          if (refreshMismatch && mode === 'refresh') return;
        }
        state.clearAuthFlow();
        onBack();
      },
      mode === 'add' ? 0 : 1500,
    );
    return () => clearTimeout(timer);
  }, [succeeded, mode, requestId, onBack]);

  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    start();
  }, []);

  const start = () => {
    statusRef.current = 'running';
    let activeRequestId = requestId;
    setSucceeded(false);
    if (mode === 'refresh' && account) activeRequestId = regenerateRequestId();
    accountStore.getState().startAccountAuthenticating(mode === 'refresh' && account ? account.id : undefined, activeRequestId);
    const heading = headingRef?.current ?? fallbackHeadingRef.current;
    heading?.focus();
    const pending =
      mode === 'refresh' && account
        ? requestRefreshAccountAuth(account.id, activeRequestId ?? crypto.randomUUID())
        : requestAccountLogin(kind, host);
    void pending.catch((caught: unknown) => {
      const message = caught instanceof Error ? caught.message : String(caught);
      accountStore.getState().setAuthError(message);
    });
  };

  const title = errorMessage
    ? 'Authorization failed'
    : refreshed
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
  const titleRef = headingRef ?? fallbackHeadingRef;
  const latestAccount = account ? accounts.find((item) => item.id === account.id) ?? account : null;

  return (
    <div className="flex flex-col gap-5">
      <SectionHeading title={title} description={description} titleRef={titleRef}>
        {errorMessage && (
          <div className="animate-fade-in rounded-medium border border-danger px-3 py-2 text-body-small text-danger" role="alert">
            <p data-selectable="true">{errorMessage}</p>
          </div>
        )}
        <AccountSummaryRow mode={mode} account={latestAccount} succeeded={refreshed} />
        {!errorMessage && !refreshed && kind === 'github' && (
          <AccountDeviceCodeView
            deviceCode={deviceCode}
            verificationUri={deviceVerificationUri}
            hostLabel="GitHub.com"
            loadingCode={loadingCode}
            onRetry={start}
          />
        )}
        {!errorMessage && !refreshed && (kind === 'microsoft' || kind === 'google') && (
          <div className="flex items-center gap-3 text-body-small text-muted animate-fade-in" role="status">
            <SpinnerIcon size={16} className="shrink-0" aria-hidden="true" />
            <span>
              {kind === 'google'
                ? 'Complete Google sign in in your browser. This window will update automatically.'
                : 'Complete Microsoft sign-in. The app will update automatically.'}
            </span>
          </div>
        )}
        {refreshed && (
          <div className="flex items-center gap-2 text-muted text-body-small animate-fade-in" aria-live="polite">
            <SpinnerIcon size={16} className="shrink-0" aria-hidden="true" />
            <span>Authorization refreshed</span>
          </div>
        )}
      </SectionHeading>
      <section>
        <div className="flex items-center gap-2">
          <Button variant="default" size="small" onClick={onBack}>
            {refreshed ? 'Back to accounts' : 'Cancel'}
          </Button>
          {!succeeded && errorMessage && (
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
