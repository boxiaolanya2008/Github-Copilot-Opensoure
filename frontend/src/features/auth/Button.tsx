import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type AuthButtonVariant = 'default' | 'primary' | 'danger' | 'invisible';
export type AuthButtonSize = 'small' | 'medium' | 'large';

const BUTTON_BASE =
  'group relative select-none cursor-default rounded-medium font-semibold align-middle transition-[background-color,color,border-color,box-shadow] duration-150 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1 flex items-stretch';

const VARIANT_CLASSES: Record<AuthButtonVariant, string> = {
  default:
    'text-button-default-rest hover:text-button-default-hover active:text-button-default-active disabled:text-button-default-disabled aria-disabled:text-button-default-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none bg-button-default-rest hover:bg-button-default-hover active:bg-button-default-active disabled:bg-button-default-disabled aria-disabled:bg-button-default-disabled border border-button-default-rest hover:border-button-default-hover active:border-button-default-active disabled:border-button-default-disabled aria-disabled:border-button-default-disabled',
  primary:
    'text-button-primary-rest disabled:text-button-primary-disabled aria-disabled:text-button-primary-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none bg-button-primary-rest hover:bg-button-primary-hover active:bg-button-primary-active disabled:bg-button-primary-disabled aria-disabled:bg-button-primary-disabled border border-button-primary-rest hover:border-button-primary-hover active:border-button-primary-active disabled:border-button-primary-disabled aria-disabled:border-button-primary-disabled',
  danger:
    'text-button-danger-rest hover:text-button-danger-hover active:text-button-danger-active disabled:text-button-danger-disabled aria-disabled:text-button-danger-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none bg-button-danger-rest hover:bg-button-danger-hover active:bg-button-danger-active disabled:bg-button-danger-disabled aria-disabled:bg-button-danger-disabled border border-button-danger-rest hover:border-button-danger-hover active:border-button-danger-active disabled:border-button-default-disabled aria-disabled:border-button-default-disabled',
  invisible:
    'text-button-invisible-rest hover:text-button-invisible-hover active:text-button-invisible-active disabled:text-button-invisible-disabled aria-disabled:text-button-invisible-disabled bg-button-invisible-rest hover:bg-button-invisible-hover active:bg-button-invisible-active disabled:bg-button-invisible-disabled aria-disabled:bg-button-invisible-disabled border border-button-invisible-rest hover:border-button-invisible-hover disabled:border-button-invisible-disabled aria-disabled:border-button-invisible-disabled',
};

const SIZE_CLASSES: Record<AuthButtonSize, string> = {
  small: 'text-body-small h-7 px-2',
  medium: 'text-body-ui leading-body-ui h-8 px-3',
  large: 'text-body-medium leading-body-medium h-10 px-4',
};

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export interface AuthButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AuthButtonVariant;
  size?: AuthButtonSize;
  block?: boolean;
  leadingVisual?: ReactNode;
  trailingVisual?: ReactNode;
  disabledAppearance?: 'muted' | 'default';
  focusableWhenDisabled?: boolean;
}

export function Button({
  variant = 'default',
  size = 'medium',
  block = false,
  leadingVisual,
  trailingVisual,
  disabledAppearance,
  focusableWhenDisabled,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: AuthButtonProps) {
  const effectiveDisabled = disabled || rest['aria-disabled'] === true;
  const ariaDisabled = disabled && focusableWhenDisabled ? true : undefined;
  return (
    <button
      type={type}
      disabled={disabled && !focusableWhenDisabled}
      aria-disabled={ariaDisabled ?? rest['aria-disabled']}
      className={cx(
        BUTTON_BASE,
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        block && 'w-full',
        effectiveDisabled && disabledAppearance === 'muted' && 'opacity-60',
        className,
      )}
      data-variant={variant}
      data-size={size}
      {...rest}
    >
      <span className="grid grid-flow-col items-center justify-center gap-1.5 w-full auto-cols-max">
        {leadingVisual && (
          <span className="flex items-center justify-center text-current" aria-hidden="true" data-component="leadingVisual">
            {leadingVisual}
          </span>
        )}
        {children && (
          <span data-component="label" className="w-full flex items-center">
            {children}
          </span>
        )}
        {trailingVisual && (
          <span className="flex items-center justify-center text-current" aria-hidden="true" data-component="trailingVisual">
            {trailingVisual}
          </span>
        )}
      </span>
    </button>
  );
}
