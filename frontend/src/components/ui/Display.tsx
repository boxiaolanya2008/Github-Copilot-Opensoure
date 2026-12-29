import { forwardRef, useEffect, useId, useRef, useState, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { cx } from '@/lib/utils';

export type BadgeTone = 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger' | 'error' | 'purple' | 'open' | 'closed' | 'merged';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  variant?: 'default' | 'outline';
  dot?: boolean;
  icon?: ReactNode;
}

export function Badge({ tone = 'neutral', variant = 'default', dot = false, icon, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cx(
        'ui-badge',
        tone !== 'neutral' && `ui-badge--${tone}`,
        variant === 'outline' && 'ui-badge--outline',
        className,
      )}
      {...rest}
    >
      {dot && <span className="ui-badge-dot" aria-hidden="true" />}
      {icon}
      {children}
    </span>
  );
}

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface AvatarProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  src?: string;
  name?: string;
  alt?: string;
  size?: AvatarSize | number;
  square?: boolean;
}

const AVATAR_SIZES: Record<AvatarSize, number> = { xs: 20, sm: 24, md: 28, lg: 40, xl: 56 };

function avatarInitials(name?: string): string {
  if (!name) return '?';
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export function Avatar({ src, name, alt, size = 'md', square = false, className, style, ...rest }: AvatarProps) {
  const sizeKey = typeof size === 'number' ? undefined : size;
  const pixels = typeof size === 'number' ? size : AVATAR_SIZES[size];
  const label = alt ?? name ?? 'Avatar';

  return (
    <span
      role="img"
      aria-label={label}
      className={cx('ui-avatar', sizeKey && `ui-avatar--${sizeKey}`, square && 'ui-avatar--square', className)}
      style={{ ...(typeof size === 'number' ? { width: pixels, height: pixels, fontSize: Math.max(10, Math.round(pixels * 0.4)) } : null), ...style }}
      {...rest}
    >
      {src ? <img src={src} alt={alt ?? name ?? ''} /> : avatarInitials(name)}
    </span>
  );
}

export interface SpinnerProps extends HTMLAttributes<HTMLSpanElement> {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}

export function Spinner({ size = 'md', label = 'Loading', className, ...rest }: SpinnerProps) {
  return (
    <span className={cx('ui-spinner-wrap', className)} role="status" aria-live="polite" {...rest}>
      <span className={cx('ui-spinner', size === 'sm' && 'ui-spinner--sm', size === 'lg' && 'ui-spinner--lg')} aria-hidden="true" />
      <span className="ui-visually-hidden">{label}</span>
    </span>
  );
}

export interface SkeletonProps extends HTMLAttributes<HTMLSpanElement> {
  width?: number | string;
  height?: number | string;
  radius?: 'sm' | 'md' | 'lg' | 'full';
  circle?: boolean;
}

function toCssSize(value: number | string | undefined): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === 'number' ? `${value}px` : value;
}

export function Skeleton({ width, height, radius, circle = false, className, style, ...rest }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={cx('ui-skeleton', circle && 'ui-skeleton--circle', radius === 'full' && 'ui-skeleton--full', className)}
      style={{
        width: toCssSize(width) ?? (circle ? toCssSize(height ?? 28) : '100%'),
        height: toCssSize(height) ?? '14px',
        ...(radius && radius !== 'full' ? { borderRadius: `var(--radius-${radius})` } : null),
        ...style,
      }}
      {...rest}
    />
  );
}

export type TooltipSide = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  side?: TooltipSide;
  delayMs?: number;
  disabled?: boolean;
  className?: string;
}

export function Tooltip({ content, children, side = 'top', delayMs = 150, disabled = false, className }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipId = useId();

  const clearTimer = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const show = () => {
    if (disabled) return;
    clearTimer();
    timer.current = setTimeout(() => setVisible(true), delayMs);
  };

  const hide = () => {
    clearTimer();
    setVisible(false);
  };

  useEffect(() => clearTimer, []);

  return (
    <span className={cx('ui-tooltip', className)} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>
      {children}
      {visible && !disabled && (
        <span id={tooltipId} role="tooltip" className={cx('ui-tooltip-popup', `ui-tooltip-popup--${side}`)}>
          {content}
        </span>
      )}
    </span>
  );
}

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  interactive?: boolean;
  selected?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { title, subtitle, actions, interactive = false, selected = false, padding = 'md', className, children, onClick, onKeyDown, ...rest },
  ref,
) {
  const keyboardInteractive = interactive && onClick !== undefined;
  return (
    <div
      ref={ref}
      role={keyboardInteractive ? 'button' : undefined}
      tabIndex={keyboardInteractive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        onKeyDown?.(event);
        if (keyboardInteractive && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          onClick(event as unknown as MouseEvent<HTMLDivElement>);
        }
      }}
      className={cx(
        'ui-card',
        padding === 'none' && 'ui-card--padding-none',
        padding === 'sm' && 'ui-card--padding-sm',
        padding === 'lg' && 'ui-card--padding-lg',
        interactive && 'ui-card--interactive',
        selected && 'ui-card--selected',
        className,
      )}
      {...rest}
    >
      {(title !== undefined || actions !== undefined) && (
        <div className="ui-card-header">
          <div className="ui-card-heading">
            {title !== undefined && <div className="ui-card-title">{title}</div>}
            {subtitle !== undefined && <div className="ui-card-subtitle">{subtitle}</div>}
          </div>
          {actions !== undefined && <div className="ui-card-actions">{actions}</div>}
        </div>
      )}
      <div className="ui-card-body">{children}</div>
    </div>
  );
});
