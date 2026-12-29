import { useEffect, useMemo, useRef, useState } from 'react';
import {
  WORKSPACE_ADD_TO_PANEL_DISCOVER,
  WORKSPACE_ADD_TO_PANEL_ITEMS,
  WORKSPACE_ADD_TO_PANEL_PLACEHOLDER,
  WORKSPACE_TAB_KIND_TO_ADD_ITEM,
  type WorkspaceTabKind,
} from '@shared/domain/workspaces';
import { WorkspaceIcon, type WorkspaceIconName } from './WorkspaceIcon';

export interface WorkspacePanelAddMenuProps {
  onAddTab: (kind: WorkspaceTabKind) => void;
  terminalLimitReached?: boolean;
}

const ADD_ITEM_ICONS: Record<string, WorkspaceIconName> = {
  'right-panel-add-overview': 'overview',
  'right-panel-add-library': 'library',
  'right-panel-add-automations': 'automations',
  'right-panel-add-changes': 'changes',
  'right-panel-add-terminal': 'terminal',
  'right-panel-add-browser': 'browser',
  'right-panel-add-cloud-computer': 'computer',
  'right-panel-add-files': 'files',
  'right-panel-add-side-chat': 'side-chat',
  'right-panel-add-gists': 'gists',
  'right-panel-add-plan': 'plan',
  'right-panel-add-my-work': 'my-work',
  'right-panel-add-insights': 'insights',
};

const ITEM_TO_KIND: Record<string, WorkspaceTabKind> = Object.fromEntries(
  Object.entries(WORKSPACE_TAB_KIND_TO_ADD_ITEM).map(([kind, itemId]) => [itemId, kind as WorkspaceTabKind]),
);

export function WorkspacePanelAddMenu({ onAddTab, terminalLimitReached }: WorkspacePanelAddMenuProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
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

  const items = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return WORKSPACE_ADD_TO_PANEL_ITEMS.filter((item) => {
      if (item.id === 'right-panel-add-insights') return false;
      if (!normalized) return true;
      return item.label.toLowerCase().includes(normalized) || item.value.includes(normalized);
    });
  }, [query]);

  const select = (itemId: string) => {
    const kind = ITEM_TO_KIND[itemId];
    if (!kind) return;
    if (itemId === 'right-panel-add-terminal' && terminalLimitReached) return;
    onAddTab(kind);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-label="Add to panel"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Add to panel"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex size-7 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
      >
        <WorkspaceIcon name="add" size={16} />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="Add to panel"
          className="absolute top-full right-0 z-50 mt-1 w-64 rounded-large surface-overlay p-1.5 text-default shadow-[var(--shadow-floating-border-medium)]"
        >
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Add to panel"
            placeholder={WORKSPACE_ADD_TO_PANEL_PLACEHOLDER}
            className="mb-1 h-7 w-full rounded-small border border-muted bg-control-transparent-rest px-2 text-body-ui text-default outline-none placeholder:text-control-placeholder"
          />
          <div className="px-2 py-1 text-caption font-medium text-muted">Built-in</div>
          <div className="max-h-64 overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-2 py-2 text-body-small text-muted">No items reported.</div>
            ) : (
              items.map((item) => {
                const disabled = item.id === 'right-panel-add-terminal' && terminalLimitReached;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    disabled={disabled}
                    title={disabled ? 'Terminal limit reached' : undefined}
                    onClick={() => select(item.id)}
                    className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-default hover:bg-control-transparent-hover disabled:opacity-50"
                  >
                    <WorkspaceIcon name={ADD_ITEM_ICONS[item.id] ?? 'overview'} size={16} className="shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  </button>
                );
              })
            )}
          </div>
          <div className="my-1 h-px bg-border-muted" />
          <div className="px-2 py-1 text-caption font-medium text-muted">Discover more</div>
          {WORKSPACE_ADD_TO_PANEL_DISCOVER.map((item) => (
            <div
              key={item.id}
              role="menuitem"
              aria-disabled="true"
              className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-default opacity-70"
            >
              <WorkspaceIcon name={item.id === 'right-panel-create-canvas' ? 'add' : 'library'} size={16} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default WorkspacePanelAddMenu;
