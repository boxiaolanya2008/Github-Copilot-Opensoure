import type { ButtonHTMLAttributes } from 'react';

export interface ViewerButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary';
  size?: 'small' | 'medium';
}

const BASE_CLASS =
  'inline-flex shrink-0 items-center justify-center gap-1 rounded-medium border text-body-small font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-60';

const VARIANT_CLASS = {
  default:
    'border-button-default-rest bg-button-default-rest text-button-default-rest shadow-button-default-rest hover:border-button-default-hover hover:bg-button-default-hover hover:text-button-default-hover active:border-button-default-active active:bg-button-default-active',
  primary:
    'border-button-primary-rest bg-button-primary-rest text-button-primary-rest shadow-button-default-rest hover:border-button-primary-hover hover:bg-button-primary-hover active:border-button-primary-active active:bg-button-primary-active disabled:bg-button-primary-disabled',
};

const SIZE_CLASS = {
  small: 'h-6 px-2',
  medium: 'h-7 px-2.5',
};

export function ViewerButton({ variant = 'default', size = 'small', className, children, ...props }: ViewerButtonProps) {
  const classes = [BASE_CLASS, VARIANT_CLASS[variant], SIZE_CLASS[size], className ?? ''].filter(Boolean).join(' ');
  return (
    <button type="button" className={classes} {...props}>
      {children}
    </button>
  );
}
