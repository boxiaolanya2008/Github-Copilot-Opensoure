import { useLocation, useNavigate } from 'react-router-dom';
import './navigation.css';

export interface NotFoundViewProps {
  title?: string;
  description?: string;
}

export default function NotFoundView({
  title = 'Page not found',
  description = "The page you're looking for doesn't exist.",
}: NotFoundViewProps) {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div className="nav-error-state" role="alert">
      <div className="nav-error-state-code" aria-hidden="true">404</div>
      <h1 className="nav-error-state-title">{title}</h1>
      <p className="nav-error-state-description">{description}</p>
      {location.pathname !== '/' && (
        <p className="nav-error-state-path">
          <code>{location.pathname}</code>
        </p>
      )}
      <button type="button" className="ui-btn ui-btn--primary" onClick={() => navigate('/', { replace: true })}>
        Go home
      </button>
    </div>
  );
}
