import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { joinClassNames } from './composerStrings';

export interface ComposerMenuProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  align?: 'start' | 'end';
  side?: 'top' | 'bottom';
  className?: string;
  role?: 'menu' | 'listbox';
  ariaLabel?: string;
  anchorWidth?: boolean;
}

export interface MenuPosition {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  width?: number;
  maxHeight: number;
}

export interface MenuAnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
}

export interface MenuViewport {
  width: number;
  height: number;
}

export interface MenuPositionInput {
  rect: MenuAnchorRect;
  viewport: MenuViewport;
  side: 'top' | 'bottom';
  align: 'start' | 'end';
  anchorWidth?: boolean;
}

const GAP = 4;
const EDGE = 8;

export function computeComposerMenuPosition({ rect, viewport, side, align, anchorWidth = false }: MenuPositionInput): MenuPosition {
  const next: MenuPosition = { maxHeight: 320 };
  if (side === 'top') {
    next.bottom = viewport.height - rect.top + GAP;
    next.maxHeight = Math.max(120, rect.top - GAP - EDGE);
  } else {
    next.top = rect.bottom + GAP;
    next.maxHeight = Math.max(120, viewport.height - rect.bottom - GAP - EDGE);
  }
  if (anchorWidth) {
    next.left = Math.max(EDGE, Math.min(rect.left, viewport.width - rect.width - EDGE));
    next.width = rect.width;
  } else if (align === 'end') {
    next.right = Math.max(EDGE, viewport.width - rect.right);
  } else {
    next.left = Math.max(EDGE, Math.min(rect.left, viewport.width - EDGE));
  }
  return next;
}

// Rendered in place only as a zero-size anchor marker; the menu itself is portaled to document.body
// so it floats above the composer box and is never clipped by the input bar or its overflow contexts.
// Surface and viewport classes mirror the original menu popup (button-group-C7CH_e9N.js `Vr`/menu surface).
export function ComposerMenu({
  open,
  onClose,
  children,
  align = 'start',
  side = 'bottom',
  className,
  role = 'menu',
  ariaLabel,
  anchorWidth = false,
}: ComposerMenuProps) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<MenuPosition | null>(null);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    setPosition(
      computeComposerMenuPosition({
        rect,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        side,
        align,
        anchorWidth,
      }),
    );
  }, [side, align, anchorWidth]);

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (anchorRef.current?.parentElement?.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, onClose]);

  if (!open) return null;

  const style: CSSProperties = {
    position: 'fixed',
    zIndex: 80,
    ...(position?.top !== undefined ? { top: position.top } : {}),
    ...(position?.bottom !== undefined ? { bottom: position.bottom } : {}),
    ...(position?.left !== undefined ? { left: position.left } : {}),
    ...(position?.right !== undefined ? { right: position.right } : {}),
    ...(position?.width !== undefined ? { width: position.width } : {}),
    minWidth: 192,
    maxHeight: position?.maxHeight ?? 320,
    overflowY: 'auto',
    backgroundColor: 'var(--background-color-floating, var(--surface-fill-floating, var(--background-color-default, #ffffff)))',
    color: 'var(--text-color-default, #1f2328)',
    border: '1px solid var(--border-color-muted, var(--shadow-border-ring-color, #d1d9e0))',
    borderRadius: 'var(--border-radius-large, 12px)',
    boxShadow: 'var(--shadow-floating-border-medium, 0 8px 24px rgba(0, 0, 0, 0.16))',
    visibility: position ? undefined : 'hidden',
  };

  return (
    <>
      <span ref={anchorRef} aria-hidden="true" className="pointer-events-none absolute inset-0" />
      {createPortal(
        <div
          ref={menuRef}
          data-composer-menu=""
          role={role}
          aria-label={ariaLabel}
          style={style}
          className={joinClassNames(
            'z-context-menu flex min-w-48 flex-col rounded-large surface-floating bg-clip-padding px-1 py-2 shadow-[var(--shadow-floating-border-medium)]',
            className,
          )}
        >
          <div className="group/menu-popup flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-0.5 py-1">
            {children}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

export interface ComposerMenuItemProps {
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
  description?: string;
  onSelect: () => void;
  onPointerEnter?: () => void;
  leadingVisual?: ReactNode;
  trailingVisual?: ReactNode;
  role?: 'menuitem' | 'menuitemradio' | 'option';
  ariaChecked?: boolean;
}

// Item classes mirror the original menu item (`Br`/`Vr`/`Ur` in button-group-C7CH_e9N.js).
export function ComposerMenuItem({
  children,
  active,
  disabled,
  description,
  onSelect,
  onPointerEnter,
  leadingVisual,
  trailingVisual,
  role = 'menuitem',
  ariaChecked,
}: ComposerMenuItemProps) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={ariaChecked}
      disabled={disabled}
      data-disabled={disabled ? '' : undefined}
      data-highlighted={active ? '' : undefined}
      onMouseEnter={(event) => {
        if (!active) event.currentTarget.setAttribute('data-highlighted', '');
        onPointerEnter?.();
      }}
      onMouseLeave={(event) => {
        if (!active) event.currentTarget.removeAttribute('data-highlighted');
      }}
      onClick={(event) => {
        event.preventDefault();
        if (!disabled) onSelect();
      }}
      className={joinClassNames(
        'group group/item text-body-ui leading-body-ui rounded-medium flex min-h-7 w-full shrink-0 cursor-default items-center px-2 py-1 text-left outline-none select-none',
        'data-highlighted:relative data-highlighted:z-base data-highlighted:before:absolute data-highlighted:before:inset-x-0 data-highlighted:before:inset-y-0 data-highlighted:before:z-underlay data-highlighted:before:rounded-medium data-highlighted:before:bg-control-transparent-hover',
        'data-disabled:pointer-events-none data-disabled:text-muted',
        active && 'relative z-base before:absolute before:inset-x-0 before:inset-y-0 before:z-underlay before:rounded-medium before:bg-control-transparent-hover',
      )}
    >
      {leadingVisual ? (
        <span className="mr-2 flex size-3.5 shrink-0 items-center justify-center self-center text-muted">{leadingVisual}</span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate has-[~[data-menu-description]]:font-medium">{children}</span>
        {description ? (
          <span data-menu-description="" className="truncate text-body-ui leading-body-ui font-normal text-muted">
            {description}
          </span>
        ) : null}
      </span>
      {trailingVisual ? <span className="ml-6 flex shrink-0 items-center self-center text-muted">{trailingVisual}</span> : null}
    </button>
  );
}
