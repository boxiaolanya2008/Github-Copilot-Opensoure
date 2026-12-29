import { useState, type ReactNode } from 'react';

export interface WorkViewTab {
  id: string;
  name: string;
  query: string;
  builtIn?: boolean;
}

export interface WorkViewTabsProps {
  views: WorkViewTab[];
  activeViewId: string | null;
  onSelect: (view: WorkViewTab) => void;
  activeQuery?: string;
  onCreateView?: (name: string, query: string) => void;
  ariaLabel?: string;
  trailing?: ReactNode;
}

export function WorkViewTabs({ views, activeViewId, onSelect, activeQuery = '', onCreateView, ariaLabel = 'My work filters', trailing }: WorkViewTabsProps) {
  const [creating, setCreating] = useState(false);
  const [draftName, setDraftName] = useState('');

  const submitNewView = () => {
    const name = draftName.trim() || 'New view';
    onCreateView?.(name, activeQuery);
    setCreating(false);
    setDraftName('');
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-testid="my-work-filter-bar"
      className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-muted pl-2"
    >
      {views.map((view) => {
        const active = view.id === activeViewId;
        return (
          <button
            key={view.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-unsaved={active && activeQuery !== view.query ? 'true' : undefined}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-medium px-2 text-body-ui transition-colors ${
              active ? 'bg-muted font-medium text-default' : 'text-muted hover:bg-control-transparent-hover hover:text-default'
            }`}
            onClick={() => onSelect(view)}
          >
            <span className={active && activeQuery !== view.query ? 'text-muted' : undefined}>{view.name}</span>
          </button>
        );
      })}
      {creating ? (
        <form
          className="mx-1 flex items-center"
          onSubmit={(event) => {
            event.preventDefault();
            submitNewView();
          }}
        >
          <input
            autoFocus
            value={draftName}
            placeholder="Filter name"
            aria-label="Filter name"
            onChange={(event) => setDraftName(event.target.value)}
            onBlur={submitNewView}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                setCreating(false);
                setDraftName('');
              }
            }}
            className="h-7 w-40 rounded-small border border-default bg-default px-1.5 text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default"
          />
        </form>
      ) : onCreateView ? (
        <button
          type="button"
          aria-label="New view"
          title="New view"
          data-new-view=""
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
          onClick={() => setCreating(true)}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path fill="currentColor" d="M7.75 2a.75.75 0 0 1 .75.75V7h4.25a.75.75 0 0 1 0 1.5H8.5v4.25a.75.75 0 0 1-1.5 0V8.5H2.75a.75.75 0 0 1 0-1.5H7V2.75A.75.75 0 0 1 7.75 2Z" />
          </svg>
        </button>
      ) : null}
      {trailing ? <div className="ml-1 flex items-center pr-3">{trailing}</div> : null}
    </div>
  );
}
