import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui';

export interface SignInPromptProps {
  onRetry?: () => void;
}

export function openAccountSettings(): void {
  try {
    window.localStorage.setItem('copilot:settings:active-tab', 'account');
  } catch {
    // Storage may be unavailable; settings still opens on its default tab.
  }
}

export function SignInPrompt({ onRetry }: SignInPromptProps) {
  const navigate = useNavigate();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-body-medium font-medium text-default">Connect your GitHub account</p>
      <p className="max-w-full text-body-small text-muted" data-selectable="true">
        Sign in to GitHub to continue. Pull requests are read from your GitHub account.
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="primary"
          size="small"
          onClick={() => {
            openAccountSettings();
            navigate('/settings');
          }}
        >
          Sign in to GitHub
        </Button>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="h-7 rounded-medium border border-muted px-3 text-body-small text-default hover:bg-muted"
          >
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default SignInPrompt;
