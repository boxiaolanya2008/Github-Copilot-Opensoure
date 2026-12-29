import type { ReactNode } from 'react';
import './repositories.css';

export function RepositoryLoading({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="repo-state repo-state--loading" data-testid="repository-loading" role="status" aria-live="polite">
      <span className="ui-spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function RepositoryEmpty({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="repo-state repo-state--empty ui-empty">
      <strong className="repo-state-title">{title}</strong>
      {description ? <span className="repo-state-description">{description}</span> : null}
      {action ? <div className="repo-state-action">{action}</div> : null}
    </div>
  );
}

export function RepositoryError({
  title,
  description,
  onRetry,
  retryLabel = 'Retry',
  action,
}: {
  title: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
}) {
  return (
    <div className="repo-state repo-state--error ui-error" role="alert">
      <strong className="repo-state-title">{title}</strong>
      {description ? <span className="repo-state-description">{description}</span> : null}
      {onRetry || action ? (
        <div className="repo-state-action">
          {onRetry ? (
            <button type="button" className="ui-btn ui-btn--sm" onClick={onRetry}>
              {retryLabel}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}
