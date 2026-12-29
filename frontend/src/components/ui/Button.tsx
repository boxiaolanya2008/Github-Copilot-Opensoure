import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cx } from '@/lib/utils';

export type ButtonVariant = 'default' | 'primary' | 'danger' | 'danger-solid' | 'ghost' | 'outline' | 'invisible';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  block?: boolean;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  default: '',
  primary: 'ui-btn--primary',
  danger: 'ui-btn--danger',
  'danger-solid': 'ui-btn--danger-solid',
  ghost: 'ui-btn--ghost',
  outline: 'ui-btn--outline',
  invisible: 'ui-btn--invisible',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'default', size = 'md', loading = false, leadingIcon, trailingIcon, block = false, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'ui-btn',
        VARIANT_CLASS[variant],
        size === 'sm' && 'ui-btn--sm',
        size === 'lg' && 'ui-btn--lg',
        block && 'ui-btn--block',
        !children && 'ui-btn--icon-only',
        loading && 'is-loading',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <span className="ui-btn-spinner" aria-hidden="true" />
      ) : (
        leadingIcon && <span className="ui-btn-icon" aria-hidden="true">{leadingIcon}</span>
      )}
      {children}
      {trailingIcon && <span className="ui-btn-icon" aria-hidden="true">{trailingIcon}</span>}
    </button>
  );
});

export type IconButtonVariant = 'ghost' | 'default' | 'primary' | 'danger';
export type IconButtonSize = 'sm' | 'md' | 'lg';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> {
  label: string;
  icon?: ReactNode;
  children?: ReactNode;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  active?: boolean;
}

const ICON_BUTTON_VARIANT_CLASS: Record<IconButtonVariant, string> = {
  ghost: '',
  default: 'ui-icon-btn--default',
  primary: 'ui-icon-btn--primary',
  danger: 'ui-icon-btn--danger',
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, children, variant = 'ghost', size = 'md', active = false, className, type = 'button', title, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={title ?? label}
      aria-pressed={active || undefined}
      className={cx(
        'ui-icon-btn',
        ICON_BUTTON_VARIANT_CLASS[variant],
        size === 'sm' && 'ui-icon-btn--sm',
        size === 'lg' && 'ui-icon-btn--lg',
        active && 'is-active',
        className,
      )}
      {...rest}
    >
      {icon ?? children}
    </button>
  );
});
