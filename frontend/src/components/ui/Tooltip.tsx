import { useRef, useState, type ReactNode } from 'react';
import { cn } from './cn';

export type TooltipSurface = 'emphasis' | 'floating';

const TOOLTIP_MOTION: Record<TooltipSurface, string> = {
  emphasis:
    'origin-(--transform-origin) transition-[transform,scale,opacity] duration-150 motion-reduce:transition-none data-starting-style:scale-90 data-starting-style:opacity-0 data-ending-style:scale-90 data-ending-style:opacity-0 data-instant:duration-0',
  floating:
    'origin-(--transform-origin) transition-[transform,scale,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 data-instant:duration-0',
};

const TOOLTIP_SURFACES: Record<TooltipSurface, string> = {
  emphasis: 'rounded-medium bg-emphasis px-2 py-1 text-body-small text-on-emphasis text-center',
  floating:
    'rounded-medium surface-floating px-3 py-2 text-caption text-default text-left shadow-[var(--shadow-floating-border-small)]',
};

export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  surface?: TooltipSurface;
  side?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
  disabled?: boolean;
  className?: string;
}

export function Tooltip({ content, children, surface = 'emphasis', side = 'top', delay = 300, disabled = false, className }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const show = () => {
    if (disabled || !content) return;
    clearTimer();
    timerRef.current = window.setTimeout(() => setOpen(true), delay);
  };

  const hide = () => {
    clearTimer();
    setOpen(false);
  };

  if (!content) return <>{children}</>;

  const positionClass =
    side === 'bottom'
      ? 'absolute top-full left-1/2 z-context-menu mt-1 -translate-x-1/2'
      : side === 'left'
        ? 'absolute top-1/2 right-full z-context-menu mr-1 -translate-y-1/2'
        : side === 'right'
          ? 'absolute top-1/2 left-full z-context-menu ml-1 -translate-y-1/2'
          : 'absolute bottom-full left-1/2 z-context-menu mb-1 -translate-x-1/2';

  return (
    <span
      className={cn('relative inline-flex', className)}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onKeyDown={(event) => {
        if (event.key === 'Escape') hide();
      }}
    >
      {children}
      {open ? (
        <span role="tooltip" className={cn('pointer-events-none max-w-64', positionClass)}>
          <span className={cn('block', TOOLTIP_MOTION[surface], TOOLTIP_SURFACES[surface])}>
            <span className="wrap-anywhere">{content}</span>
          </span>
        </span>
      ) : null}
    </span>
  );
}
