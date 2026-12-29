import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  accountStore,
  bindAccountEvents,
  requestAccountLogin,
  requestAccountsList,
  requestSignInWithToken,
  useAccountStore,
} from '@/stores/accountStore';
import { accountKindLabel, type Account } from '@shared/domain/accounts';
import { AccountDeviceCodeView } from './AccountDeviceCodeView';
import { Button } from './Button';
import { SpinnerIcon } from './icons';

export type SignInMethod = 'device' | 'token';

export interface SignInProps {
  host?: string;
  initialMethod?: SignInMethod;
  onSignedIn?: (account: Account) => void;
  onCancel?: () => void;
  compact?: boolean;
}

function hostLabelFor(host: string | undefined): string {
  const trimmed = (host ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  return trimmed.length === 0 || trimmed.toLowerCase() === 'github.com' ? 'GitHub.com' : trimmed;
}

function accountsFingerprint(accounts: Account[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const account of accounts) {
    map.set(account.id, `${account.login}:${account.updatedAt ?? ''}:${account.hasToken === true}`);
  }
  return map;
}

export function SignIn({ host, initialMethod = 'device', onSignedIn, onCancel, compact = false }: SignInProps) {
  const tokenId = useId();
  const tokenErrorId = useId();
  const [method, setMethod] = useState<SignInMethod>(initialMethod);
  const [token, setToken] = useState('');
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [deviceStarting, setDeviceStarting] = useState(false);

  const accounts = useAccountStore((state) => state.accounts);
  const isAuthenticating = useAccountStore((state) => state.isAuthenticating);
  const userCode = useAccountStore((state) => state.userCode);
  const verificationUri = useAccountStore((state) => state.verificationUri);
  const storeAuthError = useAccountStore((state) => state.authError);

  const baselineRef = useRef<Map<string, string> | null>(null);
  const completedRef = useRef(false);
  const onSignedInRef = useRef(onSignedIn);
  onSignedInRef.current = onSignedIn;

  useEffect(() => {
    const unbind = bindAccountEvents();
    if (!accountStore.getState().accountsLoaded) void requestAccountsList().catch(() => {});
    return unbind;
  }, []);

  const startDevice = useCallback(async () => {
    setTokenError(null);
    setDeviceStarting(true);
    completedRef.current = false;
    baselineRef.current = accountsFingerprint(accountStore.getState().accounts);
    accountStore.getState().startAccountAuthenticating(null, null);
    try {
      await requestAccountLogin('github', host);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      accountStore.getState().setAuthError(message);
    } finally {
      setDeviceStarting(false);
    }
  }, [host]);

  useEffect(() => {
    const baseline = baselineRef.current;
    if (!baseline || completedRef.current) return;
    const matched = accounts.find((account) => {
      const fingerprint = `${account.login}:${account.updatedAt ?? ''}:${account.hasToken === true}`;
      return baseline.get(account.id) !== fingerprint;
    });
    if (!matched) return;
    completedRef.current = true;
    baselineRef.current = null;
    accountStore.getState().clearAuthFlow();
    onSignedInRef.current?.(matched);
  }, [accounts]);

  useEffect(() => {
    if (method === 'device' && !isAuthenticating && !userCode) {
      baselineRef.current = null;
    }
  }, [method, isAuthenticating, userCode]);

  const submitToken = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = token.trim();
    if (!trimmed) {
      setTokenError('Enter a GitHub personal access token.');
      return;
    }
    setTokenError(null);
    setTokenBusy(true);
    try {
      const payload = await requestSignInWithToken(host, trimmed);
      setToken('');
      accountStore.getState().clearAuthFlow();
      onSignedInRef.current?.(payload.account);
    } catch (error) {
      setTokenError(error instanceof Error ? error.message : String(error));
    } finally {
      setTokenBusy(false);
    }
  };

  const label = hostLabelFor(host);
  const deviceError = method === 'device' ? storeAuthError : null;
  const deviceActive = method === 'device' && (isAuthenticating || Boolean(userCode));

  return (
    <div className={`flex flex-col ${compact ? 'gap-3' : 'gap-4'}`}>
      <div role="tablist" aria-label="Sign-in method" className="flex items-center gap-1 self-start rounded-medium border border-muted p-0.5">
        <button
          type="button"
          role="tab"
          aria-selected={method === 'device'}
          onClick={() => setMethod('device')}
          className={`cursor-pointer rounded-small px-2.5 py-1 text-body-small font-medium transition-colors ${
            method === 'device' ? 'bg-neutral-muted text-default' : 'text-muted hover:text-default'
          }`}
        >
          Device code
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={method === 'token'}
          onClick={() => setMethod('token')}
          className={`cursor-pointer rounded-small px-2.5 py-1 text-body-small font-medium transition-colors ${
            method === 'token' ? 'bg-neutral-muted text-default' : 'text-muted hover:text-default'
          }`}
        >
          Personal access token
        </button>
      </div>

      {method === 'device' ? (
        <div className="flex flex-col gap-3">
          {deviceError ? (
            <div role="alert" className="rounded-medium border border-danger px-3 py-2 text-body-small text-danger">
              <p data-selectable="true">{deviceError}</p>
            </div>
          ) : null}
          {deviceActive ? (
            <AccountDeviceCodeView
              deviceCode={userCode ?? undefined}
              verificationUri={verificationUri ?? undefined}
              hostLabel={label}
              onRetry={() => void startDevice()}
            />
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-body-ui text-muted">
                {deviceError
                  ? 'Browser sign-in is unavailable. Fix the problem above, or sign in with a personal access token.'
                  : `Authorize with ${label} in your browser using a device code.`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size={compact ? 'small' : 'medium'}
                  onClick={() => void startDevice()}
                  disabled={deviceStarting}
                  leadingVisual={deviceStarting ? <SpinnerIcon size={14} /> : undefined}
                >
                  {deviceError ? 'Try browser sign-in again' : 'Sign in with browser'}
                </Button>
                {deviceError && (
                  <Button variant="invisible" size={compact ? 'small' : 'medium'} onClick={() => setMethod('token')}>
                    Use a personal access token
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <form className="flex flex-col gap-3" onSubmit={(event) => void submitToken(event)}>
          <div className="space-y-1">
            <label htmlFor={tokenId} className="block text-body-ui font-medium text-default">
              Personal access token
            </label>
            <p className="text-body-small text-muted">
              Create a classic or fine-grained token for {label} with <code>repo</code>, <code>read:user</code>, <code>user:email</code>, <code>read:org</code> and <code>notifications</code> access. The token is stored only in the local database and never sent back to the browser.
            </p>
            <input
              id={tokenId}
              type="password"
              value={token}
              onChange={(event) => {
                setToken(event.target.value);
                if (tokenError) setTokenError(null);
              }}
              placeholder="ghp_… or github_pat_…"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={Boolean(tokenError)}
              aria-describedby={tokenError ? tokenErrorId : undefined}
              disabled={tokenBusy}
              className="w-full rounded-medium border border-default bg-default px-3 py-2 font-mono text-body-ui text-default placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            />
          </div>
          {tokenError && (
            <p id={tokenErrorId} role="alert" className="text-body-small text-danger" data-selectable="true">
              {tokenError}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              variant="primary"
              size={compact ? 'small' : 'medium'}
              disabled={tokenBusy || token.trim().length === 0}
              leadingVisual={tokenBusy ? <SpinnerIcon size={14} /> : undefined}
            >
              {tokenBusy ? 'Verifying token…' : `Sign in to ${accountKindLabel('github')}`}
            </Button>
            <Button variant="invisible" size={compact ? 'small' : 'medium'} onClick={() => setMethod('device')} disabled={tokenBusy}>
              Use device code instead
            </Button>
          </div>
        </form>
      )}

      {onCancel && (
        <div className="flex items-center gap-2">
          <Button variant="default" size={compact ? 'small' : 'medium'} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}
