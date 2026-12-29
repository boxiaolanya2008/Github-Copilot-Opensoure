import type { ReactNode } from 'react';
import { Button, cn } from '@/components/ui';

export interface CloudErrorProps {
  title?: string;
  message?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
  children?: ReactNode;
}

export function CloudError({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Retry',
  className,
  children,
}: CloudErrorProps) {
  return (
    <div
      role="alert"
      data-testid="cloud-error"
      className={cn(
        'flex h-full min-h-40 w-full flex-col items-center justify-center gap-3 p-6 text-center',
        className,
      )}
    >
      <span className="text-body-large font-semibold text-default">{title}</span>
      <span className="max-w-md text-body-small text-danger">
        {message || 'The cloud request failed. Check your connection and try again.'}
      </span>
      {onRetry || children ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {onRetry ? (
            <Button variant="default" data-testid="cloud-error-retry" onClick={onRetry}>
              {retryLabel}
            </Button>
          ) : null}
          {children}
        </div>
      ) : null}
    </div>
  );
}
