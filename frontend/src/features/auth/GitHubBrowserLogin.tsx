import { useCallback, useEffect, useRef, useState } from 'react';
import { wsInvoke } from '@/protocol/client';
import { requestAccountsList } from '@/stores/accountStore';
import { ACCOUNT_COMMANDS } from '@shared/domain/accounts';
import { Button } from '@/features/auth/Button';
import { ArrowUpRightIcon } from '@/features/auth/icons';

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
  host?: string;
  className?: string;
}

const POLL_INTERVAL_MS = 1200;

export function GitHubBrowserLogin({ onSignedIn, host, className }: GitHubBrowserLoginProps) {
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
            setError(result.message ?? 'GitHub authorization failed. Try again.');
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
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [host, startPolling]);

  const cancel = useCallback(async () => {
    stopPolling();
    setPhase('idle');
    setAuthorizeUrl(null);
    setError(null);
    await wsInvoke(ACCOUNT_COMMANDS.cancelGithubAuth, {}, { timeoutMs: 5000 }).catch(() => {});
  }, [stopPolling]);

  return (
    <div className={className} data-testid="github-browser-login">
      {phase === 'pending' ? (
        <div className="flex flex-col gap-2">
          <p className="text-body-ui text-default" role="status">
            Waiting for you to authorize with GitHub in your browser…
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {authorizeUrl && (
              <a
                href={authorizeUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-body-ui text-default underline underline-offset-2"
              >
                Open GitHub again
                <ArrowUpRightIcon size={14} />
              </a>
            )}
            <Button variant="default" size="small" onClick={() => void cancel()}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Button
            variant="primary"
            size="large"
            onClick={() => void start()}
            aria-label="Sign in with GitHub in browser"
            trailingVisual={<ArrowUpRightIcon size={16} />}
          >
            Sign in with GitHub in browser
          </Button>
          {phase === 'error' && error && (
            <p className="text-body-small text-danger" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default GitHubBrowserLogin;
