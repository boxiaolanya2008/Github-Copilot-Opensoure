import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { CLOUD_AUTH_RETURN_URL, type CloudUser } from '@shared/domain/cloud';
import { useAccountStore } from '@/stores/accountStore';
import { openExternalUrl } from '@/lib/native';
import { Button } from '@/features/auth/Button';
import { GitHubBrowserLogin } from '@/features/auth/GitHubBrowserLogin';
import { CautionIcon, CheckIcon, SpinnerIcon } from '@/features/auth/icons';
import { extractCloudAuthTicket } from './deepLink';
import { useCloudAuth } from './useCloudAuth';

export interface CloudBrowserLoginProps {
  onSignedIn?: (user: CloudUser | null) => void;
  className?: string;
  onRequestGitHubSignIn?: () => void;
}

const TITLE = 'Cloud sync';
const DESCRIPTION =
  'Optional. Cloud sync keeps projects, workflows, and cloud runs in sync across devices. It uses your GitHub account, so sign in with GitHub first.';

function classNames(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function CloudBrowserLogin({ onSignedIn, className, onRequestGitHubSignIn }: CloudBrowserLoginProps) {
  const inputId = useId();
  const statusId = useId();
  const { phase, authUrl, ticket, user, error, start, complete, cancel } = useCloudAuth();
  const githubUser = useAccountStore((state) => state.user);
  const githubAuthenticated = useAccountStore((state) => state.isAuthenticated);
  const [manualInput, setManualInput] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [showGitHubSignIn, setShowGitHubSignIn] = useState(false);
  const [showCloudFlow, setShowCloudFlow] = useState(false);
  const onSignedInRef = useRef(onSignedIn);
  onSignedInRef.current = onSignedIn;
  const notifiedRef = useRef(false);

  useEffect(() => {
    if (phase !== 'signed_in') {
      notifiedRef.current = false;
      return;
    }
    if (notifiedRef.current) return;
    notifiedRef.current = true;
    onSignedInRef.current?.(user);
  }, [phase, user]);

  const handleStart = () => {
    setPasteError(null);
    void start();
  };

  const handleManualSubmit = (event: FormEvent) => {
    event.preventDefault();
    setPasteError(null);
    if (!extractCloudAuthTicket(manualInput)) {
      setPasteError('Enter the callback URL (myapp://auth/callback?ticket=...) or the ticket from your browser.');
      return;
    }
    void complete(manualInput).then((result) => {
      if (result) setManualInput('');
    });
  };

  const handleReopenBrowser = () => {
    if (!authUrl) return;
    void openExternalUrl(authUrl).catch(() => {
      window.open(authUrl, '_blank', 'noopener,noreferrer');
    });
  };

  const handleGitHubSignedIn = () => {
    setShowGitHubSignIn(false);
    onSignedInRef.current?.(null);
  };

  const githubSignedIn = githubAuthenticated || githubUser !== null;
  const busy = phase === 'starting' || phase === 'completing';
  const waiting = phase === 'waiting';
  const cloudSignedIn = phase === 'signed_in';
  const cloudFlowExpanded = githubSignedIn || showCloudFlow || phase !== 'idle';

  return (
    <section
      className={classNames('flex flex-col gap-3', className)}
      data-testid="cloud-browser-login"
      aria-busy={busy || undefined}
    >
      <div>
        <h2 className="text-body-ui leading-body-ui font-semibold text-default">{TITLE}</h2>
        <p className="mt-0.5 text-body-small text-muted">{DESCRIPTION}</p>
      </div>

      {githubSignedIn ? (
        githubUser?.login ? (
          <p className="text-body-small text-muted" data-testid="cloud-browser-login-github-account">
            GitHub account: @{githubUser.login}
          </p>
        ) : null
      ) : (
        <div className="flex flex-col gap-2">
          {showGitHubSignIn && !onRequestGitHubSignIn ? (
            <GitHubBrowserLogin onSignedIn={handleGitHubSignedIn} />
          ) : (
            <div className="self-start">
              <Button
                variant="primary"
                size="small"
                onClick={() => {
                  if (onRequestGitHubSignIn) onRequestGitHubSignIn();
                  else setShowGitHubSignIn(true);
                }}
              >
                Sign in with GitHub
              </Button>
            </div>
          )}
        </div>
      )}

      {cloudSignedIn ? (
        <div id={statusId} aria-live="polite" className="text-body-small">
          <p className="flex items-center gap-1.5 text-success" role="status" data-testid="cloud-browser-login-signed-in">
            <CheckIcon size={14} className="shrink-0" aria-hidden="true" />
            {user?.login
              ? `Cloud sync connected as ${user.login}`
              : user?.name
                ? `Cloud sync connected as ${user.name}`
                : 'Cloud sync connected.'}
          </p>
        </div>
      ) : cloudFlowExpanded ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={githubSignedIn || showCloudFlow ? 'default' : 'invisible'}
              size="small"
              onClick={handleStart}
              disabled={busy}
              leadingVisual={busy ? <SpinnerIcon size={16} className="shrink-0" aria-hidden="true" /> : undefined}
            >
              {phase === 'starting' ? 'Opening browser…' : 'Connect cloud sync'}
            </Button>
            {waiting && (
              <>
                <Button variant="default" size="small" onClick={handleReopenBrowser}>
                  Open browser again
                </Button>
                <Button variant="invisible" size="small" onClick={() => void cancel()}>
                  Cancel
                </Button>
              </>
            )}
          </div>

          <div id={statusId} aria-live="polite" className="text-body-small">
            {waiting && (
              <p className="flex items-center gap-1.5 text-muted" data-testid="cloud-browser-login-waiting">
                <SpinnerIcon size={14} className="shrink-0" aria-hidden="true" />
                Waiting for cloud sync authorization in your browser…
              </p>
            )}
            {phase === 'completing' && (
              <p className="flex items-center gap-1.5 text-muted" data-testid="cloud-browser-login-completing">
                <SpinnerIcon size={14} className="shrink-0" aria-hidden="true" />
                Connecting cloud sync…
              </p>
            )}
            {phase === 'error' && error && (
              <p className="flex items-start gap-1.5 text-danger" role="alert" data-testid="cloud-browser-login-error">
                <CautionIcon size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </p>
            )}
          </div>

          {waiting && authUrl && (
            <div className="flex flex-col gap-1">
              <span className="text-body-small font-medium text-default">
                If your browser didn’t open, open this link to finish cloud sync:
              </span>
              <code
                className="block break-all rounded-medium border border-default bg-muted px-2 py-1 text-body-small text-muted select-all"
                data-testid="cloud-browser-login-auth-url"
              >
                {authUrl}
              </code>
            </div>
          )}

          {!cloudSignedIn && (
            <form onSubmit={handleManualSubmit} className="flex flex-col gap-2">
              <label htmlFor={inputId} className="block text-body-small font-medium text-default">
                Paste the callback URL or ticket
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id={inputId}
                  type="text"
                  value={manualInput}
                  onChange={(event) => {
                    setManualInput(event.target.value);
                    if (pasteError) setPasteError(null);
                  }}
                  placeholder={`${CLOUD_AUTH_RETURN_URL}?ticket=...`}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={pasteError ? true : undefined}
                  aria-describedby={pasteError ? `${inputId}-error` : undefined}
                  className="min-w-0 flex-1 rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                />
                <Button type="submit" variant="default" size="small" disabled={busy || !manualInput.trim()}>
                  Complete cloud sync
                </Button>
              </div>
              {pasteError && (
                <p id={`${inputId}-error`} className="text-body-small text-danger">
                  {pasteError}
                </p>
              )}
              {ticket && phase === 'error' && (
                <p className="text-body-small text-muted">The last ticket we tried: {ticket}</p>
              )}
            </form>
          )}
        </div>
      ) : (
        <div className="self-start">
          <Button variant="invisible" size="small" onClick={() => setShowCloudFlow(true)}>
            Connect cloud sync in browser instead
          </Button>
        </div>
      )}
    </section>
  );
}

export default CloudBrowserLogin;
