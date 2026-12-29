import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from '@/lib/utils';

export interface MenuItem {
  id: string;
  label: ReactNode;
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
  onSelect?: () => void;
}

export interface MenuProps {
  trigger: ReactNode;
  items: MenuItem[];
  label?: ReactNode;
  align?: 'start' | 'end';
  className?: string;
  onOpenChange?: (open: boolean) => void;
}

export function Menu({ trigger, items, label, align = 'end', className, onOpenChange }: MenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const setOpenState = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        onOpenChange?.(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        onOpenChange?.(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onOpenChange]);

  return (
    <div className={cx('ui-menu', className)} ref={containerRef}>
      <span
        className="ui-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpenState(!open)}
      >
        {trigger}
      </span>
      {open && (
        <div role="menu" className={cx('ui-menu-popup', align === 'start' && 'ui-menu-popup--start')}>
          {label !== undefined && <div className="ui-menu-label">{label}</div>}
          {items.map((item) => (
            <Fragment key={item.id}>
              {item.dividerBefore && <div className="ui-menu-divider" role="separator" />}
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className={cx('ui-menu-item', item.danger && 'ui-menu-item--danger')}
                onClick={() => {
                  if (item.disabled) return;
                  setOpenState(false);
                  item.onSelect?.();
                }}
              >
                {item.icon !== undefined && <span className="ui-menu-item-icon" aria-hidden="true">{item.icon}</span>}
                <span className="ui-menu-item-label">{item.label}</span>
                {item.shortcut !== undefined && <span className="ui-menu-item-shortcut">{item.shortcut}</span>}
              </button>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
