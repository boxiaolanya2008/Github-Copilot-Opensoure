import { useNavigate } from 'react-router-dom';

export interface GithubSignInPromptProps {
  message?: string;
  description?: string;
  actionLabel?: string;
  compact?: boolean;
  className?: string;
}

export const GITHUB_SIGN_IN_MESSAGE = 'Sign in to GitHub to continue';

export function GithubSignInPrompt({
  message = GITHUB_SIGN_IN_MESSAGE,
  description = 'Connect your GitHub account to load real data from GitHub.',
  actionLabel = 'Sign in to GitHub',
  compact = false,
  className,
}: GithubSignInPromptProps) {
  const navigate = useNavigate();
  const openAccounts = () => {
    navigate('/settings?section=account');
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('copilot:open-settings-tab', { detail: 'account' }));
    }, 80);
  };

  return (
    <div
      role="status"
      data-github-signin-prompt=""
      className={`flex flex-col items-center justify-center gap-2 rounded-large border border-default bg-default text-center ${
        compact ? 'px-4 py-4' : 'min-h-48 px-8 py-8'
      } ${className ?? ''}`}
    >
      <svg aria-hidden="true" width={compact ? 20 : 24} height={compact ? 20 : 24} viewBox="0 0 16 16" fill="currentColor" className="shrink-0 text-muted">
        <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
      </svg>
      <p className={`m-0 font-semibold text-default ${compact ? 'text-body-ui' : 'text-title-small'}`}>{message}</p>
      {description ? <p className="m-0 max-w-md text-body-small text-muted">{description}</p> : null}
      <button
        type="button"
        onClick={openAccounts}
        className="mt-1 inline-flex h-7 items-center rounded-medium bg-button-primary-rest px-3 text-body-small font-medium text-on-emphasis hover:bg-button-primary-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
      >
        {actionLabel}
      </button>
    </div>
  );
}

export default GithubSignInPrompt;
