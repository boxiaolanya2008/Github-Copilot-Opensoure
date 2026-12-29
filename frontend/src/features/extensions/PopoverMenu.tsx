import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface PopoverAction {
  key: string;
  label: string;
  description?: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  separatorBefore?: boolean;
}

interface PopoverMenuProps {
  label: string;
  trigger: ReactNode;
  actions: PopoverAction[];
  align?: 'start' | 'end';
  triggerClassName?: string;
  menuClassName?: string;
  testId?: string;
}

export function PopoverMenu({ label, trigger, actions, align = 'end', triggerClassName, menuClassName, testId }: PopoverMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (actions.length === 0) return null;

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid={testId}
        disabled={actions.every((action) => action.disabled)}
        onClick={() => setOpen((value) => !value)}
        className={
          triggerClassName ??
          'inline-flex size-7 items-center justify-center rounded-small text-muted hover:bg-neutral-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default disabled:opacity-50'
        }
      >
        {trigger}
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={label}
          className={`absolute top-full z-50 mt-1 min-w-[min(14rem,var(--available-width))] rounded-medium border border-default bg-default p-1 shadow-floating-medium ${
            align === 'end' ? 'right-0' : 'left-0'
          } ${menuClassName ?? ''}`}
        >
          {actions.map((action) => (
            <div key={action.key}>
              {action.separatorBefore ? <div role="separator" className="my-1 border-t border-muted" /> : null}
              <button
                type="button"
                role="menuitem"
                disabled={action.disabled}
                onClick={() => {
                  setOpen(false);
                  action.onClick();
                }}
                className={`flex w-full flex-col items-start rounded-small px-2.5 py-1.5 text-left text-body-ui hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50 ${
                  action.danger ? 'text-danger' : 'text-default'
                }`}
              >
                <span className="font-medium">{action.label}</span>
                {action.description ? <span className="text-caption text-muted">{action.description}</span> : null}
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
