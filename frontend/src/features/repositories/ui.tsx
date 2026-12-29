import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';

export type ButtonVariant = 'default' | 'primary' | 'danger' | 'emphasis' | 'invisible';
export type ButtonSize = 'small' | 'medium' | 'large';

const BUTTON_BASE =
  'group relative select-none cursor-default rounded-medium font-semibold align-middle transition-[background-color,color,border-color,box-shadow] duration-150 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus:z-raised flex items-stretch grid grid-flow-col items-center justify-center gap-1.5';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  default:
    'text-button-default-rest hover:text-button-default-hover active:text-button-default-active disabled:text-button-default-disabled aria-disabled:text-button-default-disabled shadow-button-default-rest bg-button-default-rest hover:bg-button-default-hover active:bg-button-default-active border border-button-default-rest hover:border-button-default-hover active:border-button-default-active **:data-[component=leadingVisual]:text-muted **:data-[component=trailingVisual]:text-muted',
  primary:
    'text-button-primary-rest bg-button-primary-rest hover:bg-button-primary-hover active:bg-button-primary-active disabled:text-button-primary-disabled disabled:bg-button-primary-disabled disabled:border-button-primary-disabled border border-button-primary-rest hover:border-button-primary-hover active:border-button-primary-active shadow-button-default-rest focus-visible:outline-offset-2! focus-visible:ring-2 focus-visible:ring-[color:var(--background-color-surface)]',
  danger:
    'text-button-danger-rest hover:text-button-danger-hover active:text-button-danger-active bg-button-danger-rest hover:bg-button-danger-hover active:bg-button-danger-active border border-button-danger-rest hover:border-button-danger-hover active:border-button-danger-active shadow-button-default-rest focus-visible:outline-offset-2! focus-visible:ring-2 focus-visible:ring-[color:var(--background-color-surface)]',
  emphasis:
    'text-on-emphasis bg-neutral-emphasis border border-transparent shadow-button-default-rest motion-safe:transition-[background-color,color,border-color,box-shadow,filter] hover:brightness-125 active:brightness-110',
  invisible:
    'text-button-invisible-rest hover:text-button-invisible-hover active:text-button-invisible-active disabled:text-button-invisible-disabled bg-button-invisible-rest hover:bg-button-invisible-hover active:bg-button-invisible-active border border-button-invisible-rest hover:border-button-invisible-hover disabled:border-button-invisible-disabled **:data-[component=leadingVisual]:text-muted **:data-[component=trailingVisual]:text-muted',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  small: 'text-body-small h-7 px-2',
  medium: 'text-body-ui leading-body-ui h-8 px-3',
  large: 'text-body-medium leading-body-medium h-10 px-4',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  truncate?: boolean;
  leadingVisual?: ReactNode;
  trailingVisual?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'default', size = 'medium', block = false, truncate = false, leadingVisual, trailingVisual, className = '', children, ...rest },
  ref,
) {
  const classes = [
    BUTTON_BASE,
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    block ? 'w-full' : 'w-auto',
    truncate ? 'min-w-0' : 'min-w-fit',
    'grid-flow-col auto-cols-max',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button ref={ref} type={rest.type ?? 'button'} className={classes} data-variant={variant} data-size={size} {...rest}>
      {leadingVisual ? (
        <span className="flex items-center justify-center text-current" aria-hidden="true" data-component="leadingVisual">
          {leadingVisual}
        </span>
      ) : null}
      <span data-component="label" className={`w-full ${truncate ? 'block min-w-0 truncate' : 'flex items-center'}`}>
        {children}
      </span>
      {trailingVisual ? (
        <span className="flex items-center justify-center text-current" aria-hidden="true" data-component="trailingVisual">
          {trailingVisual}
        </span>
      ) : null}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  description?: string;
  size?: 'small' | 'medium';
  variant?: 'default' | 'invisible';
  children?: ReactNode;
  icon?: ReactNode;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, description, size = 'small', variant = 'invisible', icon, children, className = '', ...rest },
  ref,
) {
  const dimension = size === 'small' ? 'size-7 [&_svg]:size-4' : 'size-8 [&_svg]:size-4';
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={description ?? label}
      className={`${BUTTON_BASE} ${VARIANT_CLASSES[variant]} ${dimension} !gap-0 !grid-flow-col items-center justify-center !p-0 ${className}`}
      {...rest}
    >
      {icon ?? children}
    </button>
  );
});

export function Spinner({ size = 'small', srText, className = '' }: { size?: 'small' | 'medium'; srText?: string | null; className?: string }) {
  return (
    <span role="status" aria-label={srText ?? undefined} className={`inline-flex items-center justify-center ${className}`}>
      <span
        aria-hidden="true"
        className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${size === 'small' ? 'size-3.5' : 'size-5'}`}
      />
      {srText ? <span className="sr-only">{srText}</span> : null}
    </span>
  );
}

export function RepositoryLoading() {
  return (
    <div className="flex min-h-40 flex-1 items-center justify-center" data-testid="repository-loading">
      <div className="flex items-center gap-2 text-body-ui text-muted">
        <Spinner size="small" srText={null} />
        <span>Loading...</span>
      </div>
    </div>
  );
}

export interface ErrorStateProps {
  title: string;
  description: string;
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
          <p className="mt-1.5 text-body-ui text-muted break-words">{description}</p>
          {children ? <div className="mt-4 w-full min-w-0">{children}</div> : null}
          {actionLabel && onAction ? (
            <div className="mt-4 flex gap-2">
              <Button onClick={onAction}>{actionLabel}</Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function SignInRequiredState({ onSignIn, onRetry }: { onSignIn: () => void; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-1 flex-col items-center justify-center px-8 text-center">
      <h2 className="text-title-small font-semibold text-default">Connect your GitHub account</h2>
      <p className="mt-1.5 max-w-md break-words text-body-ui text-muted">
        Sign in to GitHub to continue. Your repositories, branches, and commits appear here once your account is connected.
      </p>
      <div className="mt-4 flex gap-2">
        <Button variant="primary" onClick={onSignIn}>
          Connect GitHub account
        </Button>
        {onRetry ? <Button onClick={onRetry}>Retry</Button> : null}
      </div>
    </div>
  );
}

export function RepositoryEmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
      <h2 className="text-title-small font-semibold text-default">{title}</h2>
      <p className="mt-1.5 max-w-md break-words text-body-ui text-muted">{description}</p>
      {actionLabel && onAction ? (
        <div className="mt-4">
          <Button onClick={onAction}>{actionLabel}</Button>
        </div>
      ) : null}
    </div>
  );
}

export type BannerTone = 'info' | 'warning' | 'error';

const BANNER_TONE: Record<BannerTone, string> = {
  info: 'border-muted bg-muted text-default',
  warning: 'border-attention-muted bg-attention-muted text-default',
  error: 'border-danger-muted bg-danger-muted text-default',
};

export function InlineBanner({
  tone = 'info',
  variant = 'inset',
  className = '',
  children,
}: {
  tone?: BannerTone;
  variant?: 'inset' | 'card' | 'compact' | 'full-width';
  className?: string;
  children: ReactNode;
}) {
  const padding =
    variant === 'full-width'
      ? 'border-b px-4 py-2'
      : variant === 'card'
        ? 'rounded-large border px-4 py-3'
        : variant === 'compact'
          ? 'rounded-medium border px-2 py-2'
          : 'rounded-medium border px-3 py-2';
  const role = tone === 'error' ? 'alert' : tone === 'warning' ? 'status' : undefined;
  return (
    <div role={role} className={`flex items-start gap-2 text-body-small ${padding} ${BANNER_TONE[tone]} ${className}`}>
      {children}
    </div>
  );
}

export type LabelVariant = 'default' | 'success' | 'danger' | 'attention' | 'accent' | 'outline';

const LABEL_VARIANT: Record<LabelVariant, string> = {
  default: 'border border-muted bg-muted text-muted',
  success: 'border border-success-muted bg-success-muted text-success',
  danger: 'border border-danger-muted bg-danger-muted text-danger',
  attention: 'border border-attention-muted bg-attention-muted text-attention',
  accent: 'border border-accent-muted bg-accent-muted text-accent',
  outline: 'border border-muted text-muted',
};

export function Label({
  variant = 'default',
  className = '',
  children,
  ...rest
}: { variant?: LabelVariant; className?: string; children: ReactNode } & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={`inline-flex h-5 items-center justify-center gap-1 align-middle rounded-full px-1.5 text-badge font-semibold ${LABEL_VARIANT[variant]} ${className}`}
      {...rest}
    >
      {children}
    </span>
  );
}

export function Avatar({
  src,
  fullName,
  size = 20,
  square = false,
  className = '',
}: {
  src?: string | null;
  fullName: string;
  size?: number;
  square?: boolean;
  className?: string;
}) {
  const initial = (fullName || '?').slice(0, 1).toUpperCase();
  const style = { width: size, height: size };
  if (src) {
    return (
      <img
        src={src}
        alt={fullName}
        style={style}
        className={`${square ? 'rounded-small' : 'rounded-full'} shrink-0 object-cover ${className}`}
      />
    );
  }
  return (
    <span
      role="img"
      aria-label={fullName}
      style={style}
      className={`inline-flex shrink-0 items-center justify-center bg-neutral-muted text-[10px] font-semibold text-muted ${square ? 'rounded-small' : 'rounded-full'} ${className}`}
    >
      {initial}
    </span>
  );
}
