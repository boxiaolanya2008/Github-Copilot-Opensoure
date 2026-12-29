import { useNavigate } from 'react-router-dom';
import { ErrorState } from './ErrorState';

export const NOT_FOUND_TITLE = 'Page not found';
export const NOT_FOUND_DESCRIPTION = "The page you're looking for doesn't exist.";

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <div className="flex h-screen flex-col bg-default text-default">
      <div data-tauri-drag-region="" className="h-[44px] w-full shrink-0" />
      <ErrorState
        title={NOT_FOUND_TITLE}
        description={NOT_FOUND_DESCRIPTION}
        actionLabel="Go home"
        onAction={() => navigate('/', { replace: false })}
      />
    </div>
  );
}

export default NotFoundPage;
