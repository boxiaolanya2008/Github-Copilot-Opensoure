import { useNavigate } from 'react-router-dom';
import { INBOX_CONNECT_PROMPT } from '@shared/domain/inbox';

export function GitHubSignInPrompt({ message }: { message?: string | null }) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-10 text-center">
      <p className="text-body-ui font-medium text-default">Connect your GitHub account</p>
      <p className="max-w-md text-body-small text-muted">{message && message.length > 0 ? message : INBOX_CONNECT_PROMPT}</p>
      <button
        type="button"
        className="mt-1 inline-flex h-7 items-center rounded-medium bg-accent-emphasis px-2.5 text-body-ui font-medium text-on-emphasis hover:opacity-90"
        onClick={() => navigate('/onboarding')}
      >
        Sign in to GitHub
      </button>
    </div>
  );
}
