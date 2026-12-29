import type { CSSProperties, ReactNode } from 'react';
import { cn } from './cn';

export type SpinnerSize = 'small' | 'medium' | 'large';

const SPINNER_PIXELS: Record<SpinnerSize, number> = {
  small: 16,
  medium: 32,
  large: 64,
};

export interface SpinnerProps {
  size?: SpinnerSize;
  srText?: string | null;
  className?: string;
  style?: CSSProperties;
}

export function Spinner({ size = 'medium', srText = 'Loading', className, style }: SpinnerProps) {
  const pixels = SPINNER_PIXELS[size];
  return (
    <span className={cn('inline-flex', className)} style={style}>
      <svg
        height={pixels}
        width={pixels}
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden={srText !== null ? true : undefined}
        data-spinner-visual
        className="shrink-0 app-spinner-rotate app-spinner-rotate-box"
      >
        <g className="app-spinner-rotate">
          <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <path d="M14.5 8A6.5 6.5 0 0 0 8 1.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      {srText !== null ? <span className="sr-only">{srText}</span> : null}
    </span>
  );
}

export interface IconButtonProps {
  icon?: ReactNode;
  variant?: 'default' | 'primary' | 'danger' | 'emphasis' | 'invisible';
  size?: 'xsmall' | 'small' | 'medium' | 'large';
  className?: string;
  loading?: boolean;
  disabled?: boolean;
  'aria-label': string;
  type?: 'button' | 'submit' | 'reset';
  onClick?: () => void;
  title?: string;
}

const ICON_BUTTON_BASE = [
  'group relative select-none cursor-default rounded-medium font-semibold align-middle transition-[background-color,color,border-color,box-shadow] duration-150 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed data-[disabled]:cursor-not-allowed focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus:z-raised',
  'flex items-center justify-center shrink-0',
].join(' ');

const ICON_BUTTON_VARIANTS: Record<NonNullable<IconButtonProps['variant']>, string> = {
  default: [
    'text-button-default-rest hover:text-button-default-hover active:text-button-default-active disabled:text-button-default-disabled aria-disabled:text-button-default-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none',
    '[background-clip:var(--button-default-background-clip,border-box)] bg-button-default-rest hover:bg-button-default-hover active:bg-button-default-active disabled:bg-button-default-disabled aria-disabled:bg-button-default-disabled',
    'border border-button-default-rest hover:border-button-default-hover active:border-button-default-active disabled:border-button-default-disabled aria-disabled:border-button-default-disabled',
    'button-muted-rest:bg-button-default-rest button-muted-rest:border-button-default-rest button-muted-rest:shadow-button-default-rest',
    'text-muted hover:text-muted button-muted-rest:text-muted button-enabled:focus-visible:bg-button-default-hover',
  ].join(' '),
  primary: [
    'text-button-primary-rest disabled:text-button-primary-disabled aria-disabled:text-button-primary-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none',
    'bg-button-primary-rest hover:bg-button-primary-hover active:bg-button-primary-active disabled:bg-button-primary-disabled aria-disabled:bg-button-primary-disabled',
    'border border-button-primary-rest hover:border-button-primary-hover active:border-button-primary-active disabled:border-button-primary-disabled aria-disabled:border-button-primary-disabled',
    'button-muted-rest:text-button-primary-rest button-muted-rest:bg-button-primary-rest button-muted-rest:border-button-primary-rest button-muted-rest:shadow-button-default-rest',
    'button-enabled:focus-visible:bg-button-primary-hover',
  ].join(' '),
  danger: 'text-button-danger-rest hover:text-button-danger-hover active:text-button-danger-active disabled:text-button-danger-disabled aria-disabled:text-button-danger-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none bg-button-danger-rest hover:bg-button-danger-hover active:bg-button-danger-active disabled:bg-button-danger-disabled aria-disabled:bg-button-danger-disabled border border-button-danger-rest hover:border-button-danger-hover active:border-button-danger-active aria-disabled:border-button-default-disabled',
  emphasis: 'text-on-emphasis shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none bg-emphasis border border-transparent motion-safe:transition-[background-color,color,border-color,box-shadow,filter] hover:brightness-125 active:brightness-110 active:duration-0 disabled:opacity-50 disabled:brightness-100 aria-disabled:opacity-50 aria-disabled:brightness-100',
  invisible: [
    'text-button-invisible-rest hover:text-button-invisible-hover active:text-button-invisible-active disabled:text-button-invisible-disabled aria-disabled:text-button-invisible-disabled',
    'bg-button-invisible-rest hover:bg-button-invisible-hover active:bg-button-invisible-active disabled:bg-button-invisible-disabled aria-disabled:bg-button-invisible-disabled',
    'border border-button-invisible-rest hover:border-button-invisible-hover disabled:border-button-invisible-disabled aria-disabled:border-button-invisible-disabled',
    'text-muted hover:text-muted button-muted-rest:text-muted button-enabled:focus-visible:bg-button-invisible-hover',
    'button-enabled:aria-pressed:text-muted button-enabled:aria-pressed:hover:text-muted button-enabled:aria-pressed:active:text-button-invisible-active',
    'button-enabled:aria-pressed:bg-button-invisible-rest button-enabled:aria-pressed:hover:bg-button-invisible-hover button-enabled:aria-pressed:active:bg-button-invisible-active!',
  ].join(' '),
};

const ICON_BUTTON_SIZES: Record<NonNullable<IconButtonProps['size']>, string> = {
  xsmall: 'size-5 rounded-small [&_svg]:size-3 [&_svg.lucide]:[stroke-width:2.5]',
  small: 'size-7 [&_svg]:size-4',
  medium: 'size-8 [&_svg]:size-4',
  large: 'size-10 [&_svg]:size-5',
};

export function IconButton({
  icon,
  variant = 'default',
  size = 'medium',
  className,
  loading = false,
  disabled = false,
  type = 'button',
  onClick,
  title,
  ...aria
}: IconButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-label={aria['aria-label']}
      title={title}
      className={cn(ICON_BUTTON_BASE, ICON_BUTTON_VARIANTS[variant], ICON_BUTTON_SIZES[size], className)}
      data-variant={variant}
      data-size={size}
      aria-busy={loading || undefined}
      onClick={onClick}
    >
      <span className="flex items-center justify-center" aria-hidden="true">
        {loading ? <Spinner size={size === 'xsmall' ? 'small' : size === 'large' ? 'large' : 'small'} srText={null} className={size === 'large' ? 'size-5' : 'size-4'} /> : icon}
      </span>
    </button>
  );
}
