import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';

export type CounterLabelVariant = 'secondary' | 'primary' | 'accent' | 'onEmphasis';

const COUNTER_LABEL_BASE =
  'inline-flex items-center justify-center rounded-[20px] text-body-small font-semibold leading-none h-[18px] px-[7px]';

const COUNTER_LABEL_VARIANTS: Record<CounterLabelVariant, string> = {
  secondary: 'bg-neutral-muted text-default',
  primary: 'bg-neutral-emphasis text-on-emphasis',
  accent: 'bg-accent-muted text-accent',
  onEmphasis: 'bg-button-primary-counter text-button-primary-rest',
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: CounterLabelVariant;
  children?: ReactNode;
}

export function Badge({ variant = 'secondary', className, children, ...rest }: BadgeProps) {
  return (
    <span className={cn(COUNTER_LABEL_BASE, COUNTER_LABEL_VARIANTS[variant], className)} {...rest}>
      {children}
    </span>
  );
}

export const CounterLabel = Badge;

export type StatusTone = 'neutral' | 'accent' | 'success' | 'attention' | 'danger' | 'muted';

const STATUS_TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-neutral-muted text-default',
  accent: 'bg-accent-muted text-accent',
  success: 'bg-success-muted text-success',
  attention: 'bg-attention-muted text-attention',
  danger: 'bg-danger-muted text-danger',
  muted: 'bg-neutral-muted text-muted',
};

export interface StatusBadgeProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  tone?: StatusTone;
  icon?: ReactNode;
  children: ReactNode;
}

export function StatusBadge({ tone = 'neutral', icon, className, children, ...rest }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-[20px] h-[18px] px-[7px] text-body-small font-semibold leading-none',
        STATUS_TONE_CLASSES[tone],
        className,
      )}
      {...rest}
    >
      {icon ? (
        <span className="flex size-3 shrink-0 items-center justify-center" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children}
    </span>
  );
}
