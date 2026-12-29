import { useState } from 'react';
import {
  WIDGET_NAME_MAX_LENGTH,
  trimWidgetName,
  widgetDisplayName,
  type SpaceWidget,
  type SpaceWidgetSize,
  type WidgetDataset,
} from '@shared/domain/spaces';
import { ConfirmDialog, IconButton, Menu, MenuItem } from '@/components/ui';
import { cx } from '@/lib/utils';
import { WidgetBody } from './WidgetBody';

export interface WidgetCardProps {
  widget: SpaceWidget;
  data?: WidgetDataset | null;
  size?: SpaceWidgetSize;
  maximized?: boolean;
  menuActions?: {
    onRename?: (name: string) => void;
    onDuplicate?: () => void;
    onEditLayout?: () => void;
    onMoveTo?: () => void;
    onDelete?: () => void;
  };
  onChange?: (widget: SpaceWidget) => void;
}

export function WidgetCard({ widget, data, size, maximized = false, menuActions, onChange }: WidgetCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const title = widgetDisplayName(widget);
  const hasMenu = Boolean(
    menuActions && (menuActions.onRename || menuActions.onDuplicate || menuActions.onEditLayout || menuActions.onMoveTo || menuActions.onDelete),
  );

  const startEditing = () => {
    if (!menuActions?.onRename) return;
    setDraft(title);
    setEditing(true);
    setMenuOpen(false);
  };

  const submitName = () => {
    if (!editing) return;
    setEditing(false);
    const next = trimWidgetName(draft);
    if (next && next !== title) menuActions?.onRename?.(next);
  };

  const style = size
    ? { flex: `${size.rows} 1 0px`, minHeight: maximized ? 0 : 320 }
    : maximized
      ? undefined
      : { minHeight: 320 };

  return (
    <div
      data-widget-card={widget.id}
      data-widget-id={widget.id}
      className={cx(
        '@container/widget group/widget relative isolate flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-large border border-default bg-default',
      )}
      style={style}
    >
      <div
        data-widget-header
        className="flex min-h-9 min-w-0 shrink-0 touch-none items-center gap-x-2 px-3 py-1"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-body-ui font-semibold">
          {editing ? (
            <input
              autoFocus
              aria-label="Widget name"
              maxLength={WIDGET_NAME_MAX_LENGTH}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={submitName}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitName();
                if (event.key === 'Escape') setEditing(false);
              }}
              className="relative z-20 -mx-1 w-[calc(100%+0.5rem)] min-w-0 rounded-small border border-default bg-default px-1 text-body-ui font-semibold text-default outline-none"
            />
          ) : (
            <button
              type="button"
              data-widget-title=""
              data-widget-drag-handle=""
              onDoubleClick={startEditing}
              className="flex min-w-0 flex-1 cursor-grab items-center justify-start border-0 bg-transparent p-0 text-left text-body-ui font-semibold text-default focus-visible:outline-none"
            >
              <span data-widget-title-text="" className="truncate">
                {title}
              </span>
            </button>
          )}
        </div>
        {hasMenu ? (
          <div className="shrink-0" data-widget-options="">
            <Menu
              open={menuOpen}
              onOpenChange={setMenuOpen}
              align="end"
              trigger={
                <IconButton
                  variant="invisible"
                  size="small"
                  aria-label={`Options for ${title}`}
                  icon={
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
                      <circle cx="3" cy="8" r="1.3" />
                      <circle cx="8" cy="8" r="1.3" />
                      <circle cx="13" cy="8" r="1.3" />
                    </svg>
                  }
                />
              }
            >
              {menuActions?.onRename ? <MenuItem onClick={startEditing}>Rename</MenuItem> : null}
              {menuActions?.onDuplicate ? (
                <MenuItem
                  onClick={() => {
                    setMenuOpen(false);
                    menuActions.onDuplicate?.();
                  }}
                >
                  Duplicate
                </MenuItem>
              ) : null}
              {menuActions?.onEditLayout ? (
                <MenuItem
                  onClick={() => {
                    setMenuOpen(false);
                    menuActions.onEditLayout?.();
                  }}
                >
                  Edit layout
                </MenuItem>
              ) : null}
              {menuActions?.onMoveTo ? (
                <MenuItem
                  onClick={() => {
                    setMenuOpen(false);
                    menuActions.onMoveTo?.();
                  }}
                >
                  Move to
                </MenuItem>
              ) : null}
              {menuActions?.onDelete ? (
                <MenuItem
                  variant="danger"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmDelete(true);
                  }}
                >
                  Delete
                </MenuItem>
              ) : null}
            </Menu>
          </div>
        ) : null}
      </div>
      <div className="relative z-20 flex min-h-0 flex-1 flex-col">
        <WidgetBody widget={widget} data={data} onChange={onChange} />
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${title} widget?`}
        destructive
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => menuActions?.onDelete?.()}
      >
        This will remove the widget from your space. Your issues and pull requests will not be deleted.
      </ConfirmDialog>
    </div>
  );
}
