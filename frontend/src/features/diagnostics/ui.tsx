import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { HealthCheckStatus } from '@shared/domain/diagnostics';
import { CheckIcon, CopyIcon, ErrorIcon, SpinnerIcon, WarningIcon } from './icons';
import { copyTextToClipboard } from './clipboard';
import { showToast } from '@/stores/notificationStore';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

const BUTTON_BASE =
  'group relative select-none cursor-default rounded-medium font-semibold align-middle transition-[background-color,color,border-color,box-shadow] duration-150 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus:z-raised';

const BUTTON_VARIANTS = {
  default:
    'text-button-default-rest hover:text-button-default-hover active:text-button-default-active disabled:text-button-default-disabled aria-disabled:text-button-default-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none bg-button-default-rest hover:bg-button-default-hover active:bg-button-default-active disabled:bg-button-default-disabled border border-button-default-rest hover:border-button-default-hover active:border-button-default-active disabled:border-button-default-disabled',
  primary:
    'text-button-primary-rest hover:text-button-primary-hover active:text-button-primary-active disabled:text-button-primary-disabled aria-disabled:text-button-primary-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none bg-button-primary-rest hover:bg-button-primary-hover active:bg-button-primary-active disabled:bg-button-primary-disabled border border-button-primary-rest hover:border-button-primary-hover active:border-button-primary-active disabled:border-button-primary-disabled',
  danger:
    'text-button-danger-rest hover:text-button-danger-hover active:text-button-danger-active disabled:text-button-danger-disabled aria-disabled:text-button-danger-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none bg-button-danger-rest hover:bg-button-danger-hover active:bg-button-danger-active disabled:bg-button-danger-disabled border border-button-danger-rest hover:border-button-danger-hover active:border-button-danger-active disabled:border-button-default-disabled',
  invisible:
    'text-button-invisible-rest hover:text-button-invisible-hover active:text-button-invisible-active disabled:text-button-invisible-disabled aria-disabled:text-button-invisible-disabled bg-button-invisible-rest hover:bg-button-invisible-hover active:bg-button-invisible-active disabled:bg-button-invisible-disabled border border-button-invisible-rest hover:border-button-invisible-hover disabled:border-button-invisible-disabled',
} as const;

const BUTTON_SIZES = {
  small: 'text-body-small h-7 px-2',
  medium: 'text-body-ui leading-body-ui h-8 px-3',
  large: 'text-body-medium leading-body-medium h-10 px-4',
} as const;

export interface UiButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof BUTTON_VARIANTS;
  size?: keyof typeof BUTTON_SIZES;
  leadingVisual?: ReactNode;
  trailingVisual?: ReactNode;
  block?: boolean;
}

export function UiButton({
  variant = 'default',
  size = 'medium',
  leadingVisual,
  trailingVisual,
  block,
  className,
  children,
  ...rest
}: UiButtonProps) {
  return (
    <button
      {...rest}
      type={rest.type ?? 'button'}
      className={cx(
        BUTTON_BASE,
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        'inline-flex items-center justify-center gap-1.5',
        block ? 'w-full' : 'w-auto',
        className,
      )}
    >
      {leadingVisual ? (
        <span className="flex items-center justify-center text-current" data-component="leadingVisual" aria-hidden="true">
          {leadingVisual}
        </span>
      ) : null}
      <span className="block min-w-0 truncate">{children}</span>
      {trailingVisual ? (
        <span className="flex items-center justify-center text-current" data-component="trailingVisual" aria-hidden="true">
          {trailingVisual}
        </span>
      ) : null}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof BUTTON_VARIANTS;
  size?: 'small' | 'medium' | 'large';
  icon: ReactNode;
  loading?: boolean;
}

export function IconButton({ variant = 'invisible', size = 'small', icon, loading, className, ...rest }: IconButtonProps) {
  const dimension = size === 'small' ? 'size-7' : size === 'large' ? 'size-10' : 'size-8';
  return (
    <button
      {...rest}
      type={rest.type ?? 'button'}
      className={cx(BUTTON_BASE, BUTTON_VARIANTS[variant], dimension, 'inline-flex shrink-0 items-center justify-center', className)}
    >
      {loading ? <SpinnerIcon size={16} /> : <span className="flex items-center justify-center" aria-hidden="true">{icon}</span>}
    </button>
  );
}

export function StatusIcon({ status }: { status: HealthCheckStatus | 'loading' }) {
  if (status === 'ok') return <CheckIcon size={14} className="size-3.5 text-success" />;
  if (status === 'warning') return <WarningIcon size={14} className="size-3.5 text-attention" />;
  if (status === 'error') return <ErrorIcon size={14} className="size-3.5 text-danger" />;
  return <SpinnerIcon size={14} className="size-3.5 text-muted" />;
}

export function statusText(status: HealthCheckStatus): string {
  if (status === 'ok') return 'OK';
  if (status === 'warning') return 'Warning';
  return 'Error';
}

export async function copyValue(value: string, onCopied?: () => void, failureDescription = "Couldn't copy to clipboard."): Promise<boolean> {
  const ok = await copyTextToClipboard(value);
  if (ok) {
    onCopied?.();
  } else {
    showToast({ title: 'Copy failed', description: failureDescription, type: 'error' });
  }
  return ok;
}

export function CopyValueButton({
  value,
  label = 'Copy',
  onCopied,
  failureDescription,
}: {
  value: string;
  label?: string;
  onCopied?: () => void;
  failureDescription?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => void copyValue(value, onCopied, failureDescription)}
      className="inline-flex shrink-0 items-center rounded-small p-0.5 text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
    >
      <CopyIcon size={12} />
    </button>
  );
}
