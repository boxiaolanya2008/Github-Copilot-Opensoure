import { useNavigate } from 'react-router-dom';

const SETTINGS_ACTIVE_TAB_KEY = 'copilot:settings:active-tab';

export interface SignInPromptProps {
  onRetry?: () => void;
  description?: string;
}

export function SignInPrompt({ onRetry, description = 'Connect your GitHub account to view and manage issues.' }: SignInPromptProps) {
  const navigate = useNavigate();

  const openAccountSettings = () => {
    try {
      window.localStorage.setItem(SETTINGS_ACTIVE_TAB_KEY, 'account');
    } catch {
      // Storage can be unavailable in restricted webviews; the settings modal still opens.
    }
    navigate('/settings');
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-10 text-center">
      <p className="text-body-ui font-medium text-default">Sign in to GitHub to continue</p>
      <p className="max-w-md text-body-small text-muted">{description}</p>
      <div className="mt-1 flex items-center gap-2">
        <button
          type="button"
          className="inline-flex h-7 items-center rounded-medium bg-accent-emphasis px-2.5 text-body-ui font-medium text-on-emphasis"
          onClick={openAccountSettings}
        >
          Connect your GitHub account
        </button>
        {onRetry ? (
          <button
            type="button"
            className="inline-flex h-7 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover"
            onClick={onRetry}
          >
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}
