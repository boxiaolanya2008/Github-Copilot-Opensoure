import type { ReactNode } from 'react';
import { cx } from '../../lib/utils';
import './feedback.css';

export interface EmptyStateProps {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  size?: 'small' | 'medium';
  bordered?: boolean;
  className?: string;
  children?: ReactNode;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  size = 'medium',
  bordered = true,
  className,
  children,
}: EmptyStateProps) {
  return (
    <div
      className={cx('feedback-empty-state', `feedback-empty-state--${size}`, bordered && 'feedback-empty-state--bordered', className)}
      data-size={size}
    >
      {icon ? (
        <div className="feedback-empty-state-icon" aria-hidden="true">
          {icon}
        </div>
      ) : null}
      <div className="feedback-empty-state-title">{title}</div>
      {description ? <p className="feedback-empty-state-description">{description}</p> : null}
      {children}
      {action ? <div className="feedback-empty-state-actions">{action}</div> : null}
    </div>
  );
}
