import { useEffect, useRef, type ReactNode } from 'react';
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
}

// Floating menu anchored to a `relative` wrapper; closes on outside pointerdown or Escape.
// Surface and viewport classes mirror the original menu popup (button-group-C7CH_e9N.js `Vr`/menu surface).
export function ComposerMenu({ open, onClose, children, align = 'start', side = 'bottom', className, role = 'menu', ariaLabel }: ComposerMenuProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.parentElement?.contains(event.target as Node)) onClose();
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

  return (
    <div
      ref={containerRef}
      role={role}
      aria-label={ariaLabel}
      className={joinClassNames(
        'absolute z-context-menu flex min-w-48 flex-col rounded-large surface-floating bg-clip-padding px-1 py-2 shadow-[var(--shadow-floating-border-medium)]',
        side === 'top' ? 'bottom-full mb-1' : 'top-full mt-1',
        align === 'end' ? 'right-0' : 'left-0',
        className,
      )}
    >
      <div className="group/menu-popup flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-0.5 py-1">
        {children}
      </div>
    </div>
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
        'group group/item text-body-ui leading-body-ui rounded-medium flex min-h-7 w-full cursor-default items-center px-2 py-1 text-left outline-none select-none',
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
