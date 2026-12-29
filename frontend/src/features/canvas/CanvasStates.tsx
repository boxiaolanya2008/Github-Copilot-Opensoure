import type { ReactNode } from 'react';

export interface CanvasLoadingStateProps {
  label?: string;
}

export function CanvasLoadingState({ label = 'Loading canvas…' }: CanvasLoadingStateProps) {
  return (
    <div className="canvas-state canvas-state--loading" role="status" aria-live="polite">
      <span className="ui-spinner" aria-hidden="true" />
      <p className="canvas-state-description">{label}</p>
    </div>
  );
}

export interface CanvasEmptyStateProps {
  title?: string;
  description?: string;
  action?: ReactNode;
}

export function CanvasEmptyState({
  title = 'No canvas open',
  description = 'Choose a canvas type to open a new workspace surface.',
  action,
}: CanvasEmptyStateProps) {
  return (
    <div className="canvas-state canvas-state--empty" data-testid="canvas-empty-state">
      <p className="canvas-state-title">{title}</p>
      <p className="canvas-state-description">{description}</p>
      {action ? <div className="canvas-state-actions">{action}</div> : null}
    </div>
  );
}

export interface CanvasErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
}

export function CanvasErrorState({
  title = 'Canvas unavailable',
  message = 'This canvas is unavailable. Open it again to recover.',
  onRetry,
  retryLabel = 'Try again',
  action,
}: CanvasErrorStateProps) {
  return (
    <div className="canvas-state canvas-state--error" role="alert" data-testid="canvas-error-state">
      <p className="canvas-state-title">{title}</p>
      <p className="canvas-state-description">{message}</p>
      {onRetry || action ? (
        <div className="canvas-state-actions">
          {onRetry ? (
            <button type="button" className="ui-btn" onClick={onRetry}>
              {retryLabel}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}
