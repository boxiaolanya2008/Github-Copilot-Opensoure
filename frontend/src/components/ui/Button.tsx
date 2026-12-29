import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';
import { Kbd } from './Kbd';

export type ButtonVariant = 'default' | 'primary' | 'danger' | 'emphasis' | 'invisible' | 'link';
export type ButtonSize = 'small' | 'medium' | 'large';

const BUTTON_BASE =
  'group relative select-none cursor-default rounded-medium font-semibold align-middle transition-[background-color,color,border-color,box-shadow] duration-150 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed data-[disabled]:cursor-not-allowed focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus:z-raised';

const FOCUS_RING =
  'focus-visible:outline-offset-2! focus-visible:ring-2 focus-visible:ring-[color:var(--background-color-surface)]';

const DANGER_FOCUS =
  'button-enabled:focus-visible:bg-button-danger-hover button-enabled:focus-visible:text-button-danger-hover button-enabled:focus-visible:border-button-danger-hover';

export const BUTTON_VARIANT_CLASSES: Record<ButtonVariant, string> = {
  default: [
    'text-button-default-rest hover:text-button-default-hover active:text-button-default-active disabled:text-button-default-disabled aria-disabled:text-button-default-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none',
    '[background-clip:var(--button-default-background-clip,border-box)] bg-button-default-rest hover:bg-button-default-hover active:bg-button-default-active disabled:bg-button-default-disabled aria-disabled:bg-button-default-disabled',
    'border border-button-default-rest hover:border-button-default-hover active:border-button-default-active disabled:border-button-default-disabled aria-disabled:border-button-default-disabled',
    'button-muted-rest:bg-button-default-rest button-muted-rest:border-button-default-rest button-muted-rest:shadow-button-default-rest',
    'button-enabled:aria-expanded:bg-button-default-active button-enabled:aria-pressed:bg-button-default-active button-enabled:aria-pressed:text-button-default-active button-enabled:aria-pressed:border-button-default-active button-enabled:aria-pressed:hover:bg-button-default-active',
  ].join(' '),
  primary: [
    'text-button-primary-rest disabled:text-button-primary-disabled aria-disabled:text-button-primary-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none',
    'bg-button-primary-rest hover:bg-button-primary-hover active:bg-button-primary-active disabled:bg-button-primary-disabled aria-disabled:bg-button-primary-disabled',
    'border border-button-primary-rest hover:border-button-primary-hover active:border-button-primary-active disabled:border-button-primary-disabled aria-disabled:border-button-primary-disabled',
    'button-muted-rest:text-button-primary-rest button-muted-rest:bg-button-primary-rest button-muted-rest:border-button-primary-rest button-muted-rest:shadow-button-default-rest',
    'button-enabled:aria-expanded:bg-button-primary-active button-enabled:aria-pressed:bg-button-primary-active button-enabled:aria-pressed:border-button-primary-active button-enabled:aria-pressed:hover:bg-button-primary-active',
    FOCUS_RING,
  ].join(' '),
  danger: [
    'text-button-danger-rest hover:text-button-danger-hover active:text-button-danger-active disabled:text-button-danger-disabled aria-disabled:text-button-danger-disabled aria-disabled:active:text-button-danger-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none',
    'bg-button-danger-rest hover:bg-button-danger-hover active:bg-button-danger-active disabled:bg-button-danger-disabled aria-disabled:bg-button-danger-disabled aria-disabled:active:bg-button-danger-disabled',
    'border border-button-danger-rest hover:border-button-danger-hover active:border-button-danger-active disabled:border-button-default-disabled disabled:hover:border-button-default-disabled aria-disabled:border-button-default-disabled aria-disabled:hover:border-button-default-disabled aria-disabled:active:border-button-default-disabled',
    'button-muted-rest:text-button-danger-rest button-muted-rest:bg-button-danger-rest button-muted-rest:border-button-danger-rest button-muted-rest:shadow-button-default-rest',
    'button-enabled:aria-expanded:bg-button-danger-active button-enabled:aria-pressed:bg-button-danger-active button-enabled:aria-pressed:text-button-danger-active button-enabled:aria-pressed:border-button-danger-active button-enabled:aria-pressed:hover:bg-button-danger-active',
    DANGER_FOCUS,
    FOCUS_RING,
  ].join(' '),
  emphasis: [
    'text-on-emphasis shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none',
    'bg-emphasis border border-transparent',
    'motion-safe:transition-[background-color,color,border-color,box-shadow,filter] hover:brightness-125 active:brightness-110 active:duration-0',
    'disabled:opacity-50 disabled:brightness-100 aria-disabled:opacity-50 aria-disabled:brightness-100',
    'button-muted-rest:opacity-60 button-muted-rest:shadow-button-default-rest',
    FOCUS_RING,
  ].join(' '),
  invisible: [
    'text-button-invisible-rest hover:text-button-invisible-hover active:text-button-invisible-active disabled:text-button-invisible-disabled aria-disabled:text-button-invisible-disabled',
    'bg-button-invisible-rest hover:bg-button-invisible-hover active:bg-button-invisible-active disabled:bg-button-invisible-disabled aria-disabled:bg-button-invisible-disabled',
    'border border-button-invisible-rest hover:border-button-invisible-hover disabled:border-button-invisible-disabled aria-disabled:border-button-invisible-disabled',
    'button-muted-rest:bg-button-invisible-rest button-muted-rest:border-button-invisible-rest',
    'button-enabled:aria-expanded:bg-button-invisible-active button-enabled:aria-pressed:bg-button-invisible-active button-enabled:aria-pressed:text-button-invisible-active button-enabled:aria-pressed:hover:bg-button-invisible-active button-enabled:aria-pressed:hover:text-button-invisible-active',
  ].join(' '),
  link: [
    'show-underlines-target',
    'text-link hover:underline active:text-button-link-active disabled:text-disabled aria-disabled:text-disabled',
    'button-muted-rest:text-link button-muted-rest:hover:no-underline',
  ].join(' '),
};

const BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  small: 'text-body-small h-7 px-2',
  medium: 'text-body-ui leading-body-ui h-8 px-3',
  large: 'text-body-medium leading-body-medium h-10 px-4',
};

export const BUTTON_SIZE_ICON_CLASSES: Record<string, string> = {
  xsmall: 'size-5 rounded-small [&_svg]:size-3 [&_svg.lucide]:[stroke-width:2.5]',
  small: 'size-7 [&_svg]:size-4',
  medium: 'size-8 [&_svg]:size-4',
  large: 'size-10 [&_svg]:size-5',
};

const VISUAL_COLOR_CLASSES: Partial<Record<ButtonVariant, string>> = {
  default: [
    'button-muted-rest:text-button-default-rest',
    '**:data-[component="leadingVisual"]:text-muted **:data-[component="trailingVisual"]:text-muted',
    'disabled:**:data-[component="leadingVisual"]:text-button-default-disabled disabled:**:data-[component="trailingVisual"]:text-button-default-disabled',
    'aria-disabled:**:data-[component="leadingVisual"]:text-button-default-disabled aria-disabled:**:data-[component="trailingVisual"]:text-button-default-disabled',
    'button-muted-rest:**:data-[component="leadingVisual"]:text-muted button-muted-rest:**:data-[component="trailingVisual"]:text-muted',
  ].join(' '),
  invisible: [
    'button-muted-rest:text-button-invisible-rest',
    '**:data-[component="leadingVisual"]:text-muted **:data-[component="trailingVisual"]:text-muted',
    'disabled:**:data-[component="leadingVisual"]:text-button-invisible-disabled disabled:**:data-[component="trailingVisual"]:text-button-invisible-disabled',
    'aria-disabled:**:data-[component="leadingVisual"]:text-button-invisible-disabled aria-disabled:**:data-[component="trailingVisual"]:text-button-invisible-disabled',
    'button-muted-rest:**:data-[component="leadingVisual"]:text-muted button-muted-rest:**:data-[component="trailingVisual"]:text-muted',
  ].join(' '),
};

export function buttonClassName(options: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  truncate?: boolean;
  className?: string;
} = {}): string {
  const { variant = 'default', size = 'medium', block = false, truncate = false, className } = options;
  return cn(
    BUTTON_BASE,
    'flex items-stretch',
    BUTTON_VARIANT_CLASSES[variant],
    VISUAL_COLOR_CLASSES[variant],
    block ? 'w-full' : 'w-auto',
    BUTTON_SIZE_CLASSES[size],
    truncate ? 'min-w-0' : 'min-w-fit',
    className,
  );
}

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  type?: 'button' | 'submit' | 'reset';
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  truncate?: boolean;
  leadingVisual?: ReactNode;
  trailingVisual?: ReactNode;
  trailingAction?: ReactNode;
  keyShortcut?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
}

export function Button({
  type = 'button',
  variant = 'default',
  size = 'medium',
  block = false,
  truncate = false,
  leadingVisual,
  trailingVisual,
  trailingAction,
  keyShortcut,
  disabled = false,
  focusableWhenDisabled = false,
  className,
  children,
  onClick,
  ...rest
}: ButtonProps) {
  const focusable = disabled && focusableWhenDisabled;
  const classes = buttonClassName({
    variant,
    size,
    block,
    truncate,
    className: cn(disabled && !focusable && 'opacity-60'),
  });
  return (
    <button
      type={type}
      disabled={disabled && !focusable}
      aria-disabled={focusable || undefined}
      className={classes}
      data-variant={variant}
      data-size={size}
      aria-label={rest['aria-label']}
      onClick={disabled ? undefined : onClick}
      {...rest}
    >
      <span
        data-component="content"
        className={cn(
          'grid grid-flow-col items-center justify-center gap-1.5 w-full',
          truncate ? '[grid-auto-columns:minmax(0,max-content)]' : 'auto-cols-max',
        )}
      >
        {leadingVisual ? (
          <span
            className="flex items-center justify-center text-current"
            aria-hidden="true"
            data-component="leadingVisual"
          >
            {leadingVisual}
          </span>
        ) : null}
        {children ? (
          <span
            data-component="label"
            className={cn('w-full', truncate ? 'block min-w-0 truncate' : 'flex items-center')}
          >
            {children}
          </span>
        ) : null}
        {trailingVisual ? (
          <span
            className="flex items-center justify-center text-current"
            aria-hidden="true"
            data-component="trailingVisual"
          >
            {trailingVisual}
          </span>
        ) : null}
        {trailingAction ? (
          <span
            className="flex items-center justify-center text-current"
            aria-hidden="true"
            data-component="trailingAction"
          >
            {trailingAction}
          </span>
        ) : null}
        {keyShortcut ? (
          <span
            className={cn(
              'inline-flex items-center transition-opacity',
              ...(variant === 'danger'
                ? [
                    'group-[&:enabled:not([aria-disabled=true]):is(:hover,:focus-visible)]:[&_kbd]:bg-black/25',
                    'group-[&:enabled:not([aria-disabled=true]):is(:hover,:focus-visible)]:[&_kbd]:text-on-emphasis',
                  ]
                : []),
              disabled ? 'opacity-50' : 'opacity-100',
            )}
            aria-hidden="true"
            data-component="keyShortcut"
          >
            {keyShortcut.split('+').map((key) => (
              <Kbd
                key={key}
                variant={variant === 'primary' ? 'button' : variant === 'danger' ? 'buttonDanger' : 'buttonSecondary'}
              >
                {key.trim()}
              </Kbd>
            ))}
          </span>
        ) : null}
      </span>
    </button>
  );
}
