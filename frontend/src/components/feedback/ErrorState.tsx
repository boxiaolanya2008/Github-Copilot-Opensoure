import type { ReactNode } from 'react';
import { cx } from '../../lib/utils';
import './feedback.css';

export interface ErrorStateProps {
  title: string;
  description?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
  children?: ReactNode;
}

export function ErrorState({ title, description, actionLabel, onAction, className, children }: ErrorStateProps) {
  return (
    <div role="alert" className={cx('feedback-error-state', className)}>
      <h2 className="feedback-error-state-title">{title}</h2>
      {description ? <p className="feedback-error-state-description">{description}</p> : null}
      {children ? <div className="feedback-error-state-content">{children}</div> : null}
      {actionLabel ? (
        <div className="feedback-error-state-actions">
          <button type="button" className="ui-btn ui-btn--primary" onClick={onAction}>
            {actionLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
}
