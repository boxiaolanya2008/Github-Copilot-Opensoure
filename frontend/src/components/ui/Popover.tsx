import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from './cn';
import { Kbd } from './Kbd';

const POPOVER_MOTION =
  'origin-(--transform-origin) transition-[transform,scale,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] data-starting-style:scale-90 data-ending-style:scale-90 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none';

const POPOVER_SURFACE =
  'text-default max-w-64 rounded-large surface-floating shadow-[var(--shadow-floating-border-medium)] p-4 relative flex flex-col gap-1';

const POPOVER_COMPACT_SURFACE = 'p-1';

export interface PopoverProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
  compact?: boolean;
  className?: string;
  contentClassName?: string;
}

export function Popover({
  open: controlledOpen,
  onOpenChange,
  trigger,
  children,
  align = 'start',
  compact = false,
  className,
  contentClassName,
}: PopoverProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const rootRef = useRef<HTMLDivElement>(null);

  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn('relative inline-flex', className)}>
      <span onClick={() => setOpen(!open)}>{trigger}</span>
      {open ? (
        <div
          className={cn(
            'absolute top-full z-overlay mt-1 w-max',
            align === 'end' ? 'right-0' : 'left-0',
          )}
        >
          <div
            role="dialog"
            className={cn(POPOVER_SURFACE, POPOVER_MOTION, compact && POPOVER_COMPACT_SURFACE, contentClassName)}
          >
            {children}
          </div>
        </div>
      ) : null}
    </div>
  );
}

const MENU_SURFACE =
  'min-w-48 rounded-large surface-floating bg-clip-padding px-1 py-2 shadow-[var(--shadow-floating-border-medium)]';
const MENU_MOTION =
  'origin-(--transform-origin) transition-[transform,scale,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0';

export interface MenuProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
  className?: string;
}

export function Menu({ open: controlledOpen, onOpenChange, trigger, children, align = 'start', className }: MenuProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const rootRef = useRef<HTMLDivElement>(null);

  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn('relative inline-flex', className)}>
      <span onClick={() => setOpen(!open)}>{trigger}</span>
      {open ? (
        <div className={cn('absolute top-full z-context-menu mt-1', align === 'end' ? 'right-0' : 'left-0')}>
          <div role="menu" className={cn(MENU_SURFACE, MENU_MOTION)}>
            <div className="group/menu-popup overflow-y-auto overscroll-contain px-0.5 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {children}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export interface MenuItemProps {
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'default' | 'accent' | 'danger';
  leadingVisual?: ReactNode;
  trailingVisual?: ReactNode;
  shortcut?: string;
  description?: ReactNode;
  className?: string;
  children?: ReactNode;
}

export function MenuItem({
  onClick,
  disabled = false,
  variant = 'default',
  leadingVisual,
  trailingVisual,
  shortcut,
  description,
  className,
  children,
}: MenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      data-disabled={disabled ? '' : undefined}
      data-highlighted={undefined}
      onClick={disabled ? undefined : onClick}
      className={cn(
        'group group/item text-body-ui leading-body-ui relative flex min-h-7 w-full cursor-default items-center rounded-medium px-2 py-1 text-left outline-none select-none',
        'data-disabled:pointer-events-none data-disabled:text-muted',
        'hover:bg-control-transparent-hover',
        variant === 'accent' && 'text-accent hover:bg-accent-muted',
        variant === 'danger' && 'text-danger hover:bg-danger-muted',
        className,
      )}
    >
      {leadingVisual ? (
        <span className={cn('mr-2 flex size-3.5 shrink-0 items-center justify-center self-center', variant === 'default' ? 'text-muted' : variant === 'accent' ? 'text-accent' : 'text-danger')}>
          {leadingVisual}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        {children ?? description}
        {children && description ? <span className="text-body-ui leading-body-ui font-normal text-muted">{description}</span> : null}
      </span>
      {shortcut ? (
        <span className="ml-6 flex shrink-0 items-center gap-1">
          {shortcut.split('+').map((key) => (
            <Kbd key={key} variant="menu">
              {key.trim()}
            </Kbd>
          ))}
        </span>
      ) : trailingVisual ? (
        <span className="ml-6 flex shrink-0 items-center self-center text-muted" aria-hidden="true">
          {trailingVisual}
        </span>
      ) : null}
    </button>
  );
}

export function MenuLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('px-2 pt-1.5 pb-1 text-caption font-medium text-muted', className)}>{children}</div>;
}

export function MenuSeparator({ className, edgeToEdge = false }: { className?: string; edgeToEdge?: boolean }) {
  return <div role="none" data-menu-separator="" className={cn(edgeToEdge ? 'mx-0' : 'mx-2', 'my-1 h-px bg-(--border-color-subtle)', className)} />;
}
