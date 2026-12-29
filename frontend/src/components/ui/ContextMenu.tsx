import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';

const CONTEXT_MENU_MOTION =
  'origin-(--transform-origin) transition-[transform,scale,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0';

const CONTEXT_MENU_SURFACE = 'z-context-menu outline-none rounded-large surface-floating bg-clip-padding px-1 py-2';

export type ContextMenuItemVariant = 'default' | 'accent' | 'danger';

const ITEM_BASE = [
  'group group/item text-body-ui leading-body-ui',
  'rounded-medium flex min-h-7 w-full cursor-default items-center px-2 py-1 text-left outline-none select-none',
  'data-disabled:text-control-disabled data-disabled:font-normal',
  'hover:bg-control-transparent-hover data-highlighted:relative data-highlighted:z-base',
].join(' ');

const ITEM_VARIANTS: Record<ContextMenuItemVariant, string> = {
  default: '',
  accent: 'text-accent hover:bg-accent-muted',
  danger: 'text-danger hover:bg-danger-muted',
};

const ITEM_VISUAL_TONE: Record<ContextMenuItemVariant, string> = {
  default: 'text-muted',
  accent: 'text-accent',
  danger: 'text-danger',
};

export interface ContextMenuPosition {
  x: number;
  y: number;
}

export interface ContextMenuProps {
  open: boolean;
  position: ContextMenuPosition;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  className?: string;
  'aria-label'?: string;
}

export function ContextMenu({ open, position, onOpenChange, children, className, ...aria }: ContextMenuProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(position);

  useLayoutEffect(() => {
    if (open) setOffset(position);
  }, [open, position.x, position.y]);

  useEffect(() => {
    if (!open) return;
    const popup = popupRef.current;
    if (popup && typeof window !== 'undefined') {
      const rect = popup.getBoundingClientRect();
      const x = Math.min(position.x, Math.max(0, window.innerWidth - rect.width - 4));
      const y = Math.min(position.y, Math.max(0, window.innerHeight - rect.height - 4));
      if (x !== offset.x || y !== offset.y) setOffset({ x, y });
    }
    const handlePointerDown = (event: MouseEvent | globalThis.MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(event.target as Node)) onOpenChange(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, position.x, position.y, onOpenChange]);

  if (!open || typeof document === 'undefined') return null;

  const style = { left: offset.x, top: offset.y } as CSSProperties;
  return createPortal(
    <div
      ref={popupRef}
      role="menu"
      aria-label={aria['aria-label']}
      data-popup-open=""
      className={cn('fixed', CONTEXT_MENU_SURFACE, CONTEXT_MENU_MOTION, className)}
      style={style}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="flex min-w-0 flex-col">{children}</div>
    </div>,
    document.body,
  );
}

export interface ContextMenuItemProps {
  onClick?: () => void;
  disabled?: boolean;
  variant?: ContextMenuItemVariant;
  leadingVisual?: ReactNode;
  trailingVisual?: ReactNode;
  shortcut?: ReactNode;
  description?: ReactNode;
  className?: string;
  children?: ReactNode;
}

export function ContextMenuItem({
  onClick,
  disabled = false,
  variant = 'default',
  leadingVisual,
  trailingVisual,
  shortcut,
  description,
  className,
  children,
}: ContextMenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      data-disabled={disabled ? '' : undefined}
      data-menu-description={description ? '' : undefined}
      onClick={disabled ? undefined : onClick}
      className={cn(ITEM_BASE, ITEM_VARIANTS[variant], className)}
    >
      {leadingVisual ? (
        <span
          className={cn(
            'mr-2 flex size-3.5 shrink-0 items-center justify-center self-center group-has-[[data-menu-description]]/item:mt-[2px] group-has-[[data-menu-description]]/item:self-start [&_[data-component=Avatar]]:size-3.5',
            ITEM_VISUAL_TONE[variant],
          )}
          aria-hidden="true"
        >
          {leadingVisual}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        {children}
        {description ? <span className="text-body-ui leading-body-ui font-normal text-muted">{description}</span> : null}
      </span>
      {shortcut ? <span className="ml-6 flex shrink-0 items-center gap-1">{shortcut}</span> : null}
      {trailingVisual ? (
        <span className="ml-6 flex shrink-0 items-center self-center text-muted" aria-hidden="true">
          {trailingVisual}
        </span>
      ) : null}
    </button>
  );
}

export function ContextMenuSeparator({ className }: { className?: string }) {
  return <div role="none" data-menu-separator="" className={cn('mx-2 my-1 h-px bg-(--border-color-subtle)', className)} />;
}

export function ContextMenuLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('px-2 pt-1.5 pb-1 text-caption font-medium text-muted select-none', className)}>{children}</div>;
}
