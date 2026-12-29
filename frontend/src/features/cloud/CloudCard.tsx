import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/components/ui';

export type CloudCardPadding = 'none' | 'small' | 'medium' | 'large';

const PADDING_CLASSES: Record<CloudCardPadding, string> = {
  none: '',
  small: 'p-3',
  medium: 'p-4',
  large: 'p-6',
};

export interface CloudCardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: CloudCardPadding;
  interactive?: boolean;
  selected?: boolean;
  children?: ReactNode;
}

export function CloudCard({
  padding = 'medium',
  interactive = false,
  selected = false,
  className,
  children,
  ...rest
}: CloudCardProps) {
  return (
    <div
      data-testid="cloud-card"
      data-selected={selected || undefined}
      className={cn(
        'min-w-0 rounded-large border border-default bg-default text-default',
        interactive && 'cursor-pointer transition-colors duration-100 hover:bg-muted',
        selected && 'border-accent',
        PADDING_CLASSES[padding],
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
