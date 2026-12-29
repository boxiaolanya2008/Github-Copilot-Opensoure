import { useEffect, useRef, useState } from 'react';
import { CloseIcon } from './SecurityIcons';

export interface ReorderViewItem {
  id: string;
  name: string;
}

export interface ReorderViewsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  views: ReorderViewItem[];
  itemType?: 'views' | 'dashboards' | 'tabs';
  onReorder: (fromIndex: number, toIndex: number) => void;
  finalFocus?: () => Element | null;
}

function ArrowUpIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 12.5v-9M4.2 7.2L8 3.4l3.8 3.8" />
    </svg>
  );
}

function ArrowDownIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 3.5v9M4.2 8.8L8 12.6l3.8-3.8" />
    </svg>
  );
}

export function ReorderViewsDialog({ open, onOpenChange, views, itemType = 'views', onReorder, finalFocus }: ReorderViewsDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [announcement, setAnnouncement] = useState('');
  const label = itemType === 'views' ? 'Views' : itemType === 'dashboards' ? 'Dashboards' : 'Tabs';
  const canReorder = views.length >= 2;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onOpenChange(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const target = finalFocus?.() ?? previous;
      if (target instanceof HTMLElement && target.isConnected) target.focus();
    };
  }, [open, onOpenChange, finalFocus]);

  if (!open) return null;

  const move = (index: number, delta: number) => {
    const next = index + delta;
    if (next < 0 || next >= views.length) return;
    const moved = views[index];
    onReorder(index, next);
    if (moved) setAnnouncement(`${moved.name} moved to position ${next + 1} of ${views.length}.`);
    requestAnimationFrame(() => {
      const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>(`[data-reorder-row="${CSS.escape(views[next]?.id ?? '')}"] button`);
      if (!buttons) return;
      const target = delta < 0 ? buttons[0] : buttons[buttons.length - 1];
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest' });
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
      <div className="bg-[var(--background-color-overlay-backdrop)] absolute inset-0" onClick={() => onOpenChange(false)} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Reorder ${itemType}`}
        tabIndex={-1}
        className="shadow-floating-medium relative z-10 flex max-h-[70vh] w-full max-w-md flex-col overflow-hidden rounded-large border border-default bg-default outline-none"
      >
        <div className="flex items-center gap-2 border-b border-muted px-4 py-3">
          <h2 className="m-0 min-w-0 flex-1 text-body-medium font-semibold text-default">Reorder {itemType}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => onOpenChange(false)}
            className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
          >
            <CloseIcon size={14} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          <p className="sr-only" aria-live="polite">
            {announcement || label}
          </p>
          {!canReorder ? (
            <p className="m-0 px-2 py-1 text-body-small text-muted">At least two {itemType} are required to reorder</p>
          ) : null}
          <ul role="list" aria-label={label} className="m-0 flex list-none flex-col gap-0.5 p-0">
            {views.map((view, index) => (
              <li
                key={view.id}
                data-reorder-row={view.id}
                className="relative flex min-h-9 shrink-0 items-center gap-2 rounded-medium border border-transparent px-2 py-1 text-body-ui text-default hover:bg-muted"
              >
                <span data-view-name="" className="min-w-0 flex-1 truncate">{view.name}</span>
                <span className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={`Move ${view.name} up`}
                    title={index === 0 ? 'Already first' : undefined}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ArrowUpIcon />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${view.name} down`}
                    title={index === views.length - 1 ? 'Already last' : undefined}
                    disabled={index === views.length - 1}
                    onClick={() => move(index, 1)}
                    className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ArrowDownIcon />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex shrink-0 items-center justify-end border-t border-muted px-4 py-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="inline-flex h-7 items-center rounded-medium bg-button-primary-rest px-3 text-body-small font-medium text-on-emphasis hover:opacity-90 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
