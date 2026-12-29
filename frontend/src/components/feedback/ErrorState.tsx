import type { ReactNode } from 'react';
import { Button } from './Button';

export interface ErrorStateProps {
  title: ReactNode;
  description?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
}

export function ErrorState({ title, description, actionLabel, onAction, children }: ErrorStateProps) {
  return (
    <div role="alert" className="flex flex-1 flex-col items-center overflow-y-auto w-full">
      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center w-full min-w-0">
        <div className="flex max-w-2xl w-full min-w-0 flex-col items-center overflow-x-hidden">
          <h2 className="font-semibold text-default text-title-small">{title}</h2>
          {description && <p className="mt-1.5 text-body-ui text-muted break-words">{description}</p>}
          {children && <div className="mt-4 w-full min-w-0">{children}</div>}
          {actionLabel && (
            <div className="mt-4 flex gap-2">
              <Button onClick={onAction}>{actionLabel}</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
