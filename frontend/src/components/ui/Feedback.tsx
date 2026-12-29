import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '@/lib/utils';

export type BannerTone = 'info' | 'success' | 'warning' | 'danger' | 'error';

export interface BannerProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  tone?: BannerTone;
  title?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  dismissible?: boolean;
  onDismiss?: () => void;
  dismissLabel?: string;
}

function defaultBannerIcon(tone: BannerTone): ReactNode {
  if (tone === 'danger' || tone === 'error') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v4" />
        <path d="M12 16h.01" />
      </svg>
    );
  }
  if (tone === 'warning') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </svg>
    );
  }
  if (tone === 'success') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

export function Banner({
  tone = 'info',
  title,
  icon,
  actions,
  dismissible = false,
  onDismiss,
  dismissLabel = 'Dismiss',
  className,
  children,
  ...rest
}: BannerProps) {
  const normalizedTone: 'info' | 'success' | 'warning' | 'danger' = tone === 'error' ? 'danger' : tone;
  return (
    <div
      role={normalizedTone === 'danger' ? 'alert' : 'status'}
      className={cx('ui-banner', `ui-banner--${normalizedTone}`, className)}
      {...rest}
    >
      <span className="ui-banner-icon" aria-hidden="true">{icon ?? defaultBannerIcon(normalizedTone)}</span>
      <div className="ui-banner-content">
        {title !== undefined && <div className="ui-banner-title">{title}</div>}
        {children !== undefined && <div className="ui-banner-message">{children}</div>}
      </div>
      {(actions !== undefined || dismissible) && (
        <div className="ui-banner-actions">
          {actions}
          {dismissible && (
            <button type="button" className="ui-icon-btn ui-icon-btn--sm" aria-label={dismissLabel} onClick={onDismiss}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export interface EmptyStateProps {
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  size?: 'sm' | 'md';
  bordered?: boolean;
  className?: string;
  children?: ReactNode;
}

export function EmptyState({ title, description, icon, action, size = 'md', bordered = true, className, children }: EmptyStateProps) {
  return (
    <div className={cx('ui-empty-state', bordered && 'ui-empty-state--bordered', size === 'sm' && 'ui-empty-state--sm', className)}>
      {icon !== undefined && <div className="ui-empty-state-icon" aria-hidden="true">{icon}</div>}
      {title !== undefined && <div className="ui-empty-state-title">{title}</div>}
      {description !== undefined && <div className="ui-empty-state-description">{description}</div>}
      {children}
      {action !== undefined && <div className="ui-empty-state-action">{action}</div>}
    </div>
  );
}

export interface ErrorStateProps {
  title?: ReactNode;
  description?: ReactNode;
  message?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
  children?: ReactNode;
}

export function ErrorState({
  title = 'Something went wrong',
  description,
  message,
  icon,
  action,
  onRetry,
  retryLabel = 'Try again',
  className,
  children,
}: ErrorStateProps) {
  const details = description ?? message;
  return (
    <div role="alert" className={cx('ui-error-state', className)}>
      <div className="ui-error-state-icon" aria-hidden="true">
        {icon ?? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 8v4" />
            <path d="M12 16h.01" />
          </svg>
        )}
      </div>
      <div className="ui-error-state-title">{title}</div>
      {details !== undefined && <div className="ui-error-state-description">{details}</div>}
      {children}
      {(action !== undefined || onRetry !== undefined) && (
        <div className="ui-error-state-actions">
          {action}
          {onRetry !== undefined && (
            <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" onClick={onRetry}>
              {retryLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
