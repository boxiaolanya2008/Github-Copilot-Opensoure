import type { ReactNode } from 'react';
import { cn } from '@/components/ui';

export interface CloudEmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function CloudEmptyState({ title, description, icon, action, className }: CloudEmptyStateProps) {
  return (
    <div
      data-testid="cloud-empty-state"
      className={cn(
        'flex h-full min-h-40 w-full flex-col items-center justify-center gap-3 p-6 text-center',
        className,
      )}
    >
      {icon ? <div className="flex items-center justify-center text-muted">{icon}</div> : null}
      <span className="text-body-large font-semibold text-default">{title}</span>
      {description ? <span className="max-w-md text-body-small text-muted">{description}</span> : null}
      {action ? <div className="flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}
