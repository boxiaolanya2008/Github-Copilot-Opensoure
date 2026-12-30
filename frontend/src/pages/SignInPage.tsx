import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  accountStore,
  bindAccountEvents,
  requestAccountLogin,
  requestAccountsList,
  requestCancelLogin,
  useAccountStore,
} from '@/stores/accountStore';
import { pickDefaultGitHubAccount } from '@shared/domain/accounts';
import { CloudBrowserLogin } from '@/features/cloudAuth/CloudBrowserLogin';
import { GitHubBrowserLogin } from '@/features/auth/GitHubBrowserLogin';
import { AccountDeviceCodeView } from '@/features/auth/AccountDeviceCodeView';
import { Button } from '@/features/auth/Button';
import { EnterpriseAccountForm } from '@/features/auth/EnterpriseAccountForm';
import { onboardingStore } from '@/features/onboarding/onboardingStore';
import { writePersistedAuth } from '@/lib/authPersistence';

type SignInPhase = 'idle' | 'enterprise' | 'login' | 'success';

const BRAND_TITLE_CLASS =
  'font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] lg:text-title-large lg:leading-[44px] font-medium tracking-[-0.5px]';

function resolveReturnTarget(state: unknown): string {
  if (typeof state === 'object' && state !== null && 'from' in state) {
    const from = (state as { from?: unknown }).from;
    if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && !from.startsWith('/sign-in')) return from;
  }
  return '/';
}

export default function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const accounts = useAccountStore((state) => state.accounts);
  const authError = useAccountStore((state) => state.authError);
  const userCode = useAccountStore((state) => state.userCode);
  const verificationUri = useAccountStore((state) => state.verificationUri);
  const [phase, setPhase] = useState<SignInPhase>('idle');
  const [pendingHost, setPendingHost] = useState<string | null>(null);
  const initialIdsRef = useRef<Set<string> | null>(null);
  const sawCodeRef = useRef(false);
  const phaseRef = useRef<SignInPhase>(phase);
  phaseRef.current = phase;

  const returnTarget = resolveReturnTarget(location.state);
  const returnTargetRef = useRef(returnTarget);
  returnTargetRef.current = returnTarget;

  const finishSignIn = useCallback(() => {
    const account = pickDefaultGitHubAccount(accountStore.getState().accounts);
    if (account) writePersistedAuth(account);
    const destination = onboardingStore.getState().hasCompletedOnboarding ? returnTargetRef.current : '/onboarding';
    navigate(destination, { replace: true });
  }, [navigate]);

  useEffect(() => {
    const unbind = bindAccountEvents();
    void requestAccountsList().catch(() => {});
    return () => {
      unbind();
      if (phaseRef.current === 'login') {
        void requestCancelLogin().catch(() => {});
        accountStore.getState().clearAuthFlow();
      }
    };
  }, []);

  useEffect(() => {
    if (phase !== 'login') return;
    if (userCode) sawCodeRef.current = true;
    if (authError || !sawCodeRef.current) return;
    const initialIds = initialIdsRef.current;
    const added = accounts.some((account) => account.kind === 'github' && !initialIds?.has(account.id));
    if (!added) return;
    accountStore.getState().clearAuthFlow();
    setPhase('success');
  }, [phase, userCode, authError, accounts]);

  const startLogin = useCallback((host?: string) => {
    sawCodeRef.current = false;
    initialIdsRef.current = new Set(accountStore.getState().accounts.map((account) => account.id));
    accountStore.getState().clearAuthFlow();
    accountStore.getState().startAccountAuthenticating(undefined, null);
    setPendingHost(host ?? null);
    setPhase('login');
    void requestAccountLogin('github', host).catch((caught: unknown) => {
      accountStore.getState().setAuthError(caught instanceof Error ? caught.message : String(caught));
    });
  }, []);

  const cancelLogin = useCallback(() => {
    void requestCancelLogin().catch(() => {});
    accountStore.getState().clearAuthFlow();
    sawCodeRef.current = false;
    setPendingHost(null);
    setPhase('idle');
  }, []);

  const defaultAccount = pickDefaultGitHubAccount(accounts);
  const hostLabel = pendingHost ?? 'GitHub.com';
  const failed = Boolean(authError);

  const brand = (
    <div className="flex flex-col gap-2">
      <p className={BRAND_TITLE_CLASS}>
        <span className="text-default font-medium">GitHub</span>
        <span className="text-muted">
          , the fastest way from idea to done. Run sessions in parallel, track your progress, and keep your work moving.
        </span>
      </p>
    </div>
  );

  let content: JSX.Element;

  if (phase === 'login') {
    content = (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h1 className="text-body-ui leading-body-ui font-semibold text-default">
            {failed ? 'Authorization failed' : 'Sign in to GitHub'}
          </h1>
          {!failed && (
            <p className="text-body-ui text-muted">Authorize with GitHub.com in your browser using a device code.</p>
          )}
        </div>
        {failed ? (
          <>
            <div className="animate-fade-in rounded-medium border border-danger px-3 py-2 text-body-small text-danger" role="alert">
              <p data-selectable="true">{authError}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="primary" size="small" onClick={() => startLogin(pendingHost ?? undefined)}>
                Try again
              </Button>
              <Button variant="default" size="small" onClick={cancelLogin}>
                Cancel
              </Button>
            </div>
          </>
        ) : (
          <>
            <AccountDeviceCodeView
              deviceCode={userCode ?? undefined}
              verificationUri={verificationUri ?? undefined}
              hostLabel={hostLabel}
              onRetry={() => startLogin(pendingHost ?? undefined)}
            />
            <div>
              <Button variant="default" size="small" onClick={cancelLogin}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </div>
    );
  } else if (phase === 'enterprise') {
    content = (
      <div className="flex flex-col gap-5">
        <EnterpriseAccountForm kind="cloud" onBack={() => setPhase('idle')} onAuthorizing={(host) => startLogin(host)} />
      </div>
    );
  } else if (phase === 'success' && defaultAccount) {
    content = (
      <div className="flex flex-col gap-5" role="status">
        <div className="flex flex-col gap-1">
          <h1 className="text-body-ui leading-body-ui font-semibold text-default">Authorization complete</h1>
        </div>
        <div className="flex items-center gap-3 rounded-medium bg-muted p-3">
          {defaultAccount.avatarUrl && (
            <img src={defaultAccount.avatarUrl} alt="" width={40} height={40} className="shrink-0 rounded-full" />
          )}
          <div className="min-w-0 flex-1">
            <p className="min-w-0 truncate text-body-ui font-medium text-default">{defaultAccount.name || defaultAccount.login}</p>
            <p className="text-body-ui text-muted">
              @{defaultAccount.login} · {defaultAccount.host}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="large" onClick={finishSignIn}>
            Continue as @{defaultAccount.login}
          </Button>
        </div>
      </div>
    );
  } else {
    content = (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-4">
          <h1 className="sr-only">Sign in to GitHub</h1>
          {brand}
          <div className="flex flex-col gap-3">
            {defaultAccount && (
              <div className="flex items-center gap-3">
                {defaultAccount.avatarUrl && (
                  <img src={defaultAccount.avatarUrl} alt="" width={32} height={32} className="shrink-0 rounded-full" />
                )}
                <Button variant="primary" size="large" onClick={finishSignIn}>
                  Continue as @{defaultAccount.login}
                </Button>
              </div>
            )}
            <GitHubBrowserLogin
              onSignedIn={finishSignIn}
              label={defaultAccount ? 'Use a different account' : undefined}
            />
            {!defaultAccount && (
              <p className="text-body-ui text-muted">
                Sign-in opens your default browser. Authorize the app there, then return here to continue.
              </p>
            )}
          </div>
        </div>
        <details className="group border-t border-muted pt-4" data-testid="sign-in-more-options">
          <summary className="cursor-pointer select-none text-body-ui text-muted hover:text-default">
            Other sign-in options
          </summary>
          <div className="mt-4 flex flex-col gap-5">
            <section className="flex flex-col gap-3">
              <h2 className="text-body-ui leading-body-ui font-semibold text-default">Use device code instead</h2>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="default" size="medium" onClick={() => startLogin()}>
                  Sign in with device code
                </Button>
                <Button variant="invisible" size="medium" onClick={() => setPhase('enterprise')}>
                  Sign in to GitHub Enterprise Cloud (*.ghe.com)
                </Button>
              </div>
            </section>
            <section className="border-t border-muted pt-4">
              <h2 className="mb-2 text-body-ui leading-body-ui font-semibold text-default">Cloud sign-in</h2>
              <CloudBrowserLogin />
            </section>
          </div>
        </details>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-full w-full items-start justify-center overflow-y-auto bg-default px-6 py-12 text-default md:items-center"
      data-testid="sign-in-page"
    >
      <main className="w-full max-w-[520px] rounded-large border border-default surface-overlay p-6 shadow-floating-medium md:p-8">
        {content}
      </main>
    </div>
  );
}
