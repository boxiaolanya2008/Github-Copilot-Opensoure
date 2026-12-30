import { useCallback, useEffect, useRef, useState } from 'react';
import { wsInvoke } from '@/protocol/client';
import { requestAccountsList } from '@/stores/accountStore';
import { ACCOUNT_COMMANDS } from '@shared/domain/accounts';
import { Button } from '@/features/auth/Button';
import { ArrowUpRightIcon, SpinnerIcon } from '@/features/auth/icons';

interface GitHubOAuthStartResult {
  started?: boolean;
  authorizeUrl?: string;
  state?: string;
  redirectUri?: string;
  opened?: boolean;
}

interface GitHubOAuthStatusResult {
  status?: 'idle' | 'pending' | 'authorized' | 'error';
  account?: { login?: string };
  message?: string;
}

export interface GitHubBrowserLoginProps {
  onSignedIn?: (login?: string) => void;
  onUseDeviceCode?: () => void;
  host?: string;
  label?: string;
  className?: string;
}

const POLL_INTERVAL_MS = 1200;
const DEFAULT_LABEL = 'Sign in with GitHub in browser';
const REDIRECT_URI_ERROR_MESSAGE =
  'GitHub rejected the redirect URI for this app. Register the callback URL in your GitHub OAuth App settings, or use device code instead.';
const REDIRECT_URI_ERROR_PATTERN = /redirect_uri_mismatch|redirect[_ ]uri|redirect URI/i;

function errorCode(caught: unknown): string | undefined {
  if (typeof caught === 'object' && caught !== null && 'code' in caught) {
    const code = (caught as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return undefined;
}

function describeOAuthError(message: string | undefined, code?: string): string {
  if (code === 'github_oauth_redirect_uri_invalid' || REDIRECT_URI_ERROR_PATTERN.test(message ?? '')) {
    return REDIRECT_URI_ERROR_MESSAGE;
  }
  if (code === 'github_oauth_not_configured' || /oauth.*not configured/i.test(message ?? '')) {
    return 'GitHub OAuth is not configured on this server. Ask an administrator to configure OAuth (GITHUB_OAUTH_CLIENT_ID / GITHUB_OAUTH_CLIENT_SECRET), then try again.';
  }
  return message && message.trim().length > 0 ? message : 'GitHub authorization failed. Try again.';
}

export function GitHubBrowserLogin({ onSignedIn, onUseDeviceCode, host, label = DEFAULT_LABEL, className }: GitHubBrowserLoginProps) {
  const [phase, setPhase] = useState<'idle' | 'pending' | 'error'>('idle');
  const [authorizeUrl, setAuthorizeUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);

  const stopPolling = useCallback(() => {
    if (pollRef.current !== null) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopPolling();
    };
  }, [stopPolling]);

  const startPolling = useCallback(() => {
    stopPolling();
    pollRef.current = setInterval(() => {
      void wsInvoke<GitHubOAuthStatusResult>(ACCOUNT_COMMANDS.githubOAuthStatus, {}, { timeoutMs: 5000 })
        .then(async (result) => {
          if (!mountedRef.current) return;
          if (result?.status === 'authorized') {
            stopPolling();
            setPhase('idle');
            setAuthorizeUrl(null);
            await requestAccountsList().catch(() => {});
            onSignedIn?.(result.account?.login);
          } else if (result?.status === 'error') {
            stopPolling();
            setPhase('error');
            setError(describeOAuthError(result.message));
          } else if (result?.status === 'idle') {
            stopPolling();
            setPhase('idle');
          }
        })
        .catch(() => {});
    }, POLL_INTERVAL_MS);
  }, [onSignedIn, stopPolling]);

  const start = useCallback(async () => {
    setError(null);
    setPhase('pending');
    try {
      const result = await wsInvoke<GitHubOAuthStartResult>(
        ACCOUNT_COMMANDS.githubOAuthStart,
        host ? { host } : {},
        { timeoutMs: 15000 },
      );
      if (!mountedRef.current) return;
      const url = result?.authorizeUrl ?? null;
      setAuthorizeUrl(url);
      if (!result?.opened && url) window.open(url, '_blank', 'noopener,noreferrer');
      startPolling();
    } catch (caught) {
      if (!mountedRef.current) return;
      setPhase('error');
      setError(describeOAuthError(caught instanceof Error ? caught.message : String(caught), errorCode(caught)));
    }
  }, [host, startPolling]);

  const cancel = useCallback(async () => {
    stopPolling();
    setPhase('idle');
    setAuthorizeUrl(null);
    setError(null);
    await wsInvoke(ACCOUNT_COMMANDS.cancelGithubAuth, {}, { timeoutMs: 5000 }).catch(() => {});
  }, [stopPolling]);

  const reopen = useCallback(() => {
    if (!authorizeUrl) return;
    window.open(authorizeUrl, '_blank', 'noopener,noreferrer');
  }, [authorizeUrl]);

  return (
    <div className={className} data-testid="github-browser-login">
      {phase === 'pending' ? (
        <div className="flex flex-col gap-3" aria-live="polite">
          <p className="flex items-center gap-2 text-body-ui font-medium text-default" role="status">
            <SpinnerIcon size={16} className="shrink-0 text-muted" />
            Waiting for you to authorize…
          </p>
          <p className="text-body-small text-muted">Finish signing in with GitHub in your browser, then return here.</p>
          <div className="flex flex-wrap items-center gap-2">
            {authorizeUrl && (
              <Button variant="default" size="small" onClick={reopen} trailingVisual={<ArrowUpRightIcon size={14} />}>
                Open GitHub again
              </Button>
            )}
            <Button variant="invisible" size="small" onClick={() => void cancel()}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="self-start">
            <Button
              variant="primary"
              size="large"
              onClick={() => void start()}
              aria-label={`${label}, opens in your browser`}
              trailingVisual={<ArrowUpRightIcon size={16} />}
            >
              {label}
            </Button>
          </div>
          {phase === 'error' && error && (
            <div className="flex flex-col gap-2">
              <p className="rounded-medium border border-danger px-3 py-2 text-body-small text-danger" role="alert">
                <span data-selectable="true">{error}</span>
              </p>
              {onUseDeviceCode && (
                <div className="self-start">
                  <Button variant="default" size="small" onClick={onUseDeviceCode} data-testid="sign-in-use-device-code">
                    Use device code instead
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default GitHubBrowserLogin;
