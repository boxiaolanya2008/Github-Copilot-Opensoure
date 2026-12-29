import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  MAX_DASHBOARD_NAME_LENGTH,
  NEW_DASHBOARD_NAME,
  widgetDisplayName,
  widgetIdsOf,
  type SpaceCatalogEntry,
  type SpaceRecord,
  type SpaceWidget,
  type SpaceWidgetCatalog,
  type SpaceWidgetDatasets,
} from '@shared/domain/spaces';
import { spacesActions, spacesStore, useSpacesStore } from '@/stores/spacesStore';
import { WidgetCard, WidgetPalette } from '@/features/widgets';
import { Button, IconButton, Spinner } from '@/components/ui';

function PlusIcon({ size = 16 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 16 16" fill="currentColor">
      <path d="M7.75 2a.75.75 0 0 1 .75.75V7h4.25a.75.75 0 0 1 0 1.5H8.5v4.25a.75.75 0 0 1-1.5 0V8.5H2.75a.75.75 0 0 1 0-1.5H7V2.75A.75.75 0 0 1 7.75 2Z" />
    </svg>
  );
}

function WidgetsIcon() {
  return (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M3.75 3A.75.75 0 0 0 3 3.75v6.5c0 .414.336.75.75.75h6.5a.75.75 0 0 0 .75-.75v-6.5a.75.75 0 0 0-.75-.75h-6.5Zm10 0a.75.75 0 0 0-.75.75v6.5c0 .414.336.75.75.75h6.5a.75.75 0 0 0 .75-.75v-6.5a.75.75 0 0 0-.75-.75h-6.5Zm-9.25 10a.75.75 0 0 0-.75.75v6.5c0 .414.336.75.75.75h6.5a.75.75 0 0 0 .75-.75v-6.5a.75.75 0 0 0-.75-.75h-6.5Zm9.25 0a.75.75 0 0 0-.75.75v6.5c0 .414.336.75.75.75h6.5a.75.75 0 0 0 .75-.75v-6.5a.75.75 0 0 0-.75-.75h-6.5Z" />
    </svg>
  );
}

function ChevronLeftIcon() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
      <path d="M7.78 2.22a.75.75 0 0 1 0 1.06L4.81 6l2.97 2.72a.75.75 0 1 1-1.06 1.06L3.22 6.53a.75.75 0 0 1 0-1.06l3.5-3.25a.75.75 0 0 1 1.06 0Z" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
      <path d="M4.22 2.22a.75.75 0 0 1 1.06 0l3.5 3.25a.75.75 0 0 1 0 1.06l-3.5 3.25a.75.75 0 1 1-1.06-1.06L7.19 6 4.22 3.28a.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

interface TabContextMenuState {
  spaceId: string;
  x: number;
  y: number;
}

interface DashboardTabsProps {
  spaces: { id: string; name: string }[];
  activeId: string | undefined;
  editingSpaceId: string | null;
  onEditingChange: (spaceId: string | null) => void;
  onSelect: (spaceId: string) => void;
  onNew: () => void;
  onRename: (spaceId: string, name: string) => void;
  onDuplicate: (spaceId: string) => void;
  onDelete: (spaceId: string) => void;
  onReorder: (from: number, to: number) => void;
}

function DashboardTabs({
  spaces,
  activeId,
  editingSpaceId,
  onEditingChange,
  onSelect,
  onNew,
  onRename,
  onDuplicate,
  onDelete,
  onReorder,
}: DashboardTabsProps) {
  const [draftName, setDraftName] = useState('');
  const [contextMenu, setContextMenu] = useState<TabContextMenuState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [reorderMode, setReorderMode] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editingSpaceId) return;
    const target = spaces.find((space) => space.id === editingSpaceId);
    setDraftName(target?.name ?? '');
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, [editingSpaceId, spaces]);

  useEffect(() => {
    if (spaces.length <= 1 && reorderMode) setReorderMode(false);
  }, [spaces.length, reorderMode]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [contextMenu]);

  const commitRename = () => {
    if (!editingSpaceId) return;
    const trimmed = draftName.trim().slice(0, MAX_DASHBOARD_NAME_LENGTH);
    if (trimmed) onRename(editingSpaceId, trimmed);
    onEditingChange(null);
  };

  return (
    <div
      data-tauri-drag-region=""
      className="relative flex min-w-0 max-w-full items-center gap-1"
      onMouseDownCapture={(event) => {
        if (event.button === 0 && event.target instanceof Element && event.target.closest('[role="tab"]')) event.preventDefault();
      }}
    >
      <div role="tablist" aria-label="Dashboards" data-tauri-drag-region="" className="flex min-w-0 items-center gap-1 overflow-x-auto">
        {spaces.map((space, index) => {
          const active = space.id === activeId;
          const editing = editingSpaceId === space.id;
          if (editing) {
            return (
              <div key={space.id} className="relative flex h-8 min-w-16 max-w-[12rem] shrink-0 items-center bg-default">
                <input
                  ref={inputRef}
                  aria-label="Dashboard name"
                  maxLength={MAX_DASHBOARD_NAME_LENGTH}
                  value={draftName}
                  onChange={(event) => setDraftName(event.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') commitRename();
                    if (event.key === 'Escape') onEditingChange(null);
                  }}
                  className="h-full w-full rounded-small bg-default px-2 py-1 text-left text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default"
                />
              </div>
            );
          }
          return (
            <Fragment key={space.id}>
              <button
                type="button"
                role="tab"
                aria-selected={active}
                data-space-id={space.id}
                title={space.name}
                onClick={() => {
                  if (reorderMode) return;
                  onSelect(space.id);
                }}
                onDoubleClick={() => {
                  onEditingChange(space.id);
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setContextMenu({ spaceId: space.id, x: event.clientX, y: event.clientY });
                }}
                className={`flex h-8 min-w-16 max-w-[12rem] shrink-0 items-center truncate whitespace-pre rounded-small px-3 py-1 text-body-ui focus-visible:outline-2 focus-visible:outline-focus-default ${
                  active ? 'bg-default font-semibold text-default shadow-floating-small' : 'text-muted hover:bg-default/60 hover:text-default'
                }`}
              >
                {space.name}
              </button>
              {reorderMode ? (
                <span className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={`Move ${space.name} left`}
                    disabled={index === 0}
                    onClick={() => onReorder(index, index - 1)}
                    className="inline-flex size-5 items-center justify-center rounded-small text-muted hover:bg-muted hover:text-default disabled:opacity-40"
                  >
                    <ChevronLeftIcon />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${space.name} right`}
                    disabled={index === spaces.length - 1}
                    onClick={() => onReorder(index, index + 1)}
                    className="inline-flex size-5 items-center justify-center rounded-small text-muted hover:bg-muted hover:text-default disabled:opacity-40"
                  >
                    <ChevronRightIcon />
                  </button>
                </span>
              ) : null}
            </Fragment>
          );
        })}
      </div>
      <span data-tauri-drag-region="false" className="inline-flex shrink-0">
        <IconButton
          aria-label="New dashboard"
          title="New dashboard"
          variant="invisible"
          size="small"
          icon={<PlusIcon size={16} />}
          onClick={onNew}
        />
      </span>
      {contextMenu ? (
        <div
          role="menu"
          aria-label="Dashboard options"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-context-menu w-44 rounded-medium surface-floating py-1 shadow-[var(--shadow-floating-border-medium)]"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onEditingChange(contextMenu.spaceId);
              setContextMenu(null);
            }}
            className="flex w-full items-center px-2 py-1.5 text-left text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:outline-focus-default"
          >
            Rename
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = contextMenu.spaceId;
              setContextMenu(null);
              onDuplicate(target);
            }}
            className="flex w-full items-center px-2 py-1.5 text-left text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:outline-focus-default"
          >
            Duplicate
          </button>
          {spaces.length > 1 ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setReorderMode(true);
                setContextMenu(null);
              }}
              className="flex w-full items-center px-2 py-1.5 text-left text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:outline-focus-default"
            >
              Reorder
            </button>
          ) : null}
          <div className="my-1 h-px bg-muted" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = spaces.find((space) => space.id === contextMenu.spaceId);
              if (target) setDeleteTarget(target);
              setContextMenu(null);
            }}
            className="flex w-full items-center px-2 py-1.5 text-left text-body-ui text-danger hover:bg-muted focus-visible:outline-2 focus-visible:outline-focus-default"
          >
            Delete
          </button>
        </div>
      ) : null}
      {reorderMode ? (
        <button
          type="button"
          onClick={() => setReorderMode(false)}
          className="ml-1 inline-flex h-6 shrink-0 items-center rounded-small px-2 text-caption text-muted hover:bg-default hover:text-default"
        >
          Done
        </button>
      ) : null}
      {deleteTarget ? (
        <div className="fixed inset-0 z-dialog flex items-center justify-center bg-primary-backdrop p-4" role="presentation">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Delete dashboard?"
            className="flex w-full max-w-md flex-col gap-2 rounded-large surface-overlay p-4 text-default shadow-[var(--shadow-floating-border-medium)]"
          >
            <h2 className="m-0 text-title-small font-semibold text-default">Delete dashboard?</h2>
            <p className="m-0 text-body-ui text-muted">
              Delete &quot;{deleteTarget.name}&quot; and all its widgets? This cannot be undone.
            </p>
            <div className="mt-2 flex justify-end gap-2">
              <Button size="small" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                size="small"
                onClick={() => {
                  const target = deleteTarget;
                  setDeleteTarget(null);
                  onDelete(target.id);
                }}
              >
                Delete dashboard
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

interface MoveWidgetDialogProps {
  widgetName: string;
  targets: { id: string; name: string }[];
  onCancel: () => void;
  onMove: (toSpaceId: string) => void;
}

function MoveWidgetDialog({ widgetName, targets, onCancel, onMove }: MoveWidgetDialogProps) {
  return (
    <div className="fixed inset-0 z-dialog flex items-center justify-center bg-primary-backdrop p-4" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Move ${widgetName}`}
        className="flex w-full max-w-md flex-col gap-2 rounded-large surface-overlay p-4 text-default shadow-[var(--shadow-floating-border-medium)]"
      >
        <h2 className="m-0 text-title-small font-semibold text-default">Move {widgetName}</h2>
        <div className="flex flex-col gap-1">
          {targets.map((target) => (
            <button
              key={target.id}
              type="button"
              onClick={() => onMove(target.id)}
              className="flex w-full items-center truncate rounded-medium px-2 py-1.5 text-left text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:outline-focus-default"
            >
              {target.name}
            </button>
          ))}
        </div>
        <div className="mt-2 flex justify-end">
          <Button size="small" onClick={onCancel}>Cancel</Button>
        </div>
      </div>
    </div>
  );
}

interface SpaceContentProps {
  space: SpaceRecord;
  datasets: SpaceWidgetDatasets;
  catalog: SpaceWidgetCatalog;
  spaces: { id: string; name: string }[];
  onSaveSpace: (space: SpaceRecord) => void;
  onAddWidget: (entry: SpaceCatalogEntry) => void;
  onRenameWidget: (widgetId: string, name: string) => void;
  onUpdateWidget: (widget: SpaceWidget) => void;
  onDuplicateWidget: (widgetId: string) => void;
  onDeleteWidget: (widgetId: string) => void;
  onMoveWidget: (widgetId: string, toSpaceId: string) => void;
}

function SpaceContent({
  space,
  datasets,
  catalog,
  spaces,
  onSaveSpace,
  onAddWidget,
  onRenameWidget,
  onUpdateWidget,
  onDuplicateWidget,
  onDeleteWidget,
  onMoveWidget,
}: SpaceContentProps) {
  const [moveTarget, setMoveTarget] = useState<SpaceWidget | null>(null);
  const widgetMap = useMemo(() => {
    const map = new Map<string, SpaceWidget>();
    for (const widget of [...space.widgets, ...space.builtinWidgets, ...space.customWidgets]) map.set(widget.id, widget);
    return map;
  }, [space]);
  const allIds = useMemo(() => widgetIdsOf(space), [space]);

  const columns = useMemo(() => {
    const base: string[][] = space.layout.columns.length > 0 ? space.layout.columns.map((column) => [...column]) : [[]];
    const placed = new Set(base.flat());
    for (const id of allIds) {
      if (placed.has(id)) continue;
      base[0].push(id);
      placed.add(id);
    }
    return base.map((column) => column.filter((id) => widgetMap.has(id)));
  }, [space.layout.columns, allIds, widgetMap]);

  const hasWidgets = allIds.length > 0;
  const columnWidths = space.layout.columnWidths;

  const resizeColumns = (columnIndex: number, delta: number) => {
    const widths = space.layout.columnWidths.length === space.layout.columns.length
      ? [...space.layout.columnWidths]
      : space.layout.columns.map(() => 1);
    const target = columnIndex + delta;
    if (target < 0 || target >= widths.length) return;
    const total = widths[columnIndex] + widths[target];
    const nextWidth = Math.max(0.15, Math.min(total - 0.15, widths[columnIndex] + delta * 0.15));
    widths[columnIndex] = nextWidth;
    widths[target] = total - nextWidth;
    onSaveSpace({ ...space, layout: { ...space.layout, columnWidths: widths } });
  };

  const addButton = <WidgetPalette catalog={catalog} onAdd={onAddWidget} align="end" />;

  return (
    <div data-space-view="" role="tabpanel" aria-label={space.name} className="flex h-full min-h-0 flex-col">
      <h1 className="sr-only">{space.name}</h1>
      <div
        data-space-grid=""
        className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-2 bg-muted px-3 py-2 [[data-theme-tone=light]_&]:bg-[color-mix(in_srgb,var(--background-color-muted)_50%,var(--background-color-default))]"
      >
        <div
          data-tauri-drag-region=""
          data-window-caption-padding=""
          className="@container flex min-h-8 shrink-0 flex-wrap items-center justify-end gap-2"
        >
          {hasWidgets ? addButton : null}
        </div>
        <div data-space-scroll="" className="relative flex min-h-0 min-w-0 flex-1 scroll-px-[32px] overflow-auto">
          {hasWidgets ? (
            <div className="flex min-h-0 min-w-full flex-1">
              {columns.map((column, index) => (
                <Fragment key={index}>
                  <div
                    data-space-column={index}
                    className="flex min-h-0 shrink-0 flex-col overflow-y-auto rounded-large"
                    style={{ flex: `${columnWidths[index] ?? 1} 1 0px`, minWidth: 320 }}
                  >
                    <ul
                      aria-label={`Column ${index + 1}`}
                      className="m-0 flex flex-1 list-none flex-col p-0"
                      style={{ minHeight: column.length * 96 + Math.max(0, column.length - 1) * 12 }}
                    >
                      {column.map((widgetId) => {
                        const widget = widgetMap.get(widgetId);
                        if (!widget) return null;
                        return (
                          <li key={widget.id} className="contents">
                            <div className="mb-3 flex min-h-24 min-w-0 flex-1" style={{ flex: `${space.layout.weights[widget.id] ?? 1} 1 0px` }}>
                              <WidgetCard
                                widget={widget}
                                data={datasets[widget.id]}
                                menuActions={{
                                  onRename: (name) => onRenameWidget(widget.id, name),
                                  onDuplicate: () => onDuplicateWidget(widget.id),
                                  onMoveTo: spaces.length > 1 ? () => setMoveTarget(widget) : undefined,
                                  onDelete: () => onDeleteWidget(widget.id),
                                }}
                                onChange={(updated) => onUpdateWidget(updated)}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                  {index < columns.length - 1 ? (
                    <div className="group/space-insert flex shrink-0 items-center justify-center" aria-hidden="true">
                      <div className="flex flex-col items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Resize columns ${index + 1} and ${index + 2}`}
                          tabIndex={-1}
                          onClick={() => resizeColumns(index, -1)}
                          className="text-muted hover:text-default"
                        >
                          <ChevronLeftIcon />
                        </button>
                        <div className="w-1 rounded-full bg-muted" style={{ height: 48 }} />
                        <button
                          type="button"
                          aria-label={`Resize columns ${index + 1} and ${index + 2}`}
                          tabIndex={-1}
                          onClick={() => resizeColumns(index, 1)}
                          className="text-muted hover:text-default"
                        >
                          <ChevronRightIcon />
                        </button>
                      </div>
                    </div>
                  ) : null}
                </Fragment>
              ))}
            </div>
          ) : (
            <div
              data-space-empty=""
              className="flex min-h-0 min-w-0 flex-1 items-center justify-center rounded-large border border-dashed border-default p-8 text-center text-body-ui text-muted"
            >
              <div className="flex max-w-lg flex-col items-center gap-2">
                <span className="text-muted">
                  <WidgetsIcon />
                </span>
                <p className="m-0 text-title-small font-semibold text-default">Build your space</p>
                <p className="m-0">Add notes, tasks, links, a clock, GitHub lists or recent activity.</p>
                <div className="mt-2">
                  <WidgetPalette catalog={catalog} onAdd={onAddWidget} align="center" />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      {moveTarget ? (
        <MoveWidgetDialog
          widgetName={widgetDisplayName(moveTarget)}
          targets={spaces.filter((entry) => entry.id !== space.id)}
          onCancel={() => setMoveTarget(null)}
          onMove={(toSpaceId) => {
            const target = moveTarget;
            setMoveTarget(null);
            if (target) onMoveWidget(target.id, toSpaceId);
          }}
        />
      ) : null}
    </div>
  );
}

export default function SpacesPage() {
  const params = useParams<{ spaceId?: string }>();
  const navigate = useNavigate();

  const spaces = useSpacesStore((state) => state.spaces);
  const lastSpaceId = useSpacesStore((state) => state.lastSpaceId);
  const catalog = useSpacesStore((state) => state.catalog);
  const activeSpace = useSpacesStore((state) => state.activeSpace);
  const datasets = useSpacesStore((state) => state.datasets);
  const initialized = useSpacesStore((state) => state.initialized);
  const loadingList = useSpacesStore((state) => state.loadingList);
  const loadingSpace = useSpacesStore((state) => state.loadingSpace);
  const error = useSpacesStore((state) => state.error);
  const [editingSpaceId, setEditingSpaceId] = useState<string | null>(null);

  useEffect(() => {
    if (!spacesStore.getState().initialized) void spacesActions.init();
  }, []);

  const resolvedSpaceId = params.spaceId ?? lastSpaceId ?? spaces[0]?.id ?? null;

  useEffect(() => {
    if (!initialized) return;
    if (params.spaceId && !loadingList && !spaces.some((space) => space.id === params.spaceId)) {
      navigate('/spaces', { replace: true });
    }
  }, [initialized, loadingList, params.spaceId, spaces, navigate]);

  useEffect(() => {
    if (!resolvedSpaceId) return;
    const state = spacesStore.getState();
    if (state.activeSpaceId === resolvedSpaceId && state.activeSpace?.id === resolvedSpaceId) return;
    void spacesActions.openSpace(resolvedSpaceId);
  }, [resolvedSpaceId]);

  const selectSpace = (spaceId: string) => {
    navigate(`/spaces/${encodeURIComponent(spaceId)}`);
  };

  const createDashboard = () => {
    void (async () => {
      try {
        const created = await spacesActions.createSpace(NEW_DASHBOARD_NAME);
        setEditingSpaceId(created.id);
        navigate(`/spaces/${encodeURIComponent(created.id)}`);
      } catch (err) {
        spacesActions.setError(err instanceof Error ? err.message : 'Could not create a dashboard.');
      }
    })();
  };

  const renameDashboard = (spaceId: string, name: string) => {
    void spacesActions.renameSpace(spaceId, name);
  };

  const duplicateDashboard = (spaceId: string) => {
    void (async () => {
      const created = await spacesActions.duplicateSpace(spaceId);
      if (!created) return;
      setEditingSpaceId(created.id);
      navigate(`/spaces/${encodeURIComponent(created.id)}`);
    })();
  };

  const deleteDashboard = (spaceId: string) => {
    void (async () => {
      const wasActive = resolvedSpaceId === spaceId;
      const result = await spacesActions.deleteSpace(spaceId);
      if (!result || !wasActive) return;
      const next = result.lastSpaceId ?? result.spaces[0]?.id;
      navigate(next ? `/spaces/${encodeURIComponent(next)}` : '/spaces');
    })();
  };

  const reorderDashboards = (from: number, to: number) => {
    if (from < 0 || to < 0 || from >= spaces.length || to >= spaces.length) return;
    const next = [...spaces];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    void spacesActions.reorderSpaces(next.map((space) => space.id));
  };

  if (!initialized) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 p-8">
        <Spinner size="small" />
        <span className="text-body-ui text-muted">Loading Dashboards...</span>
      </div>
    );
  }

  return (
    <div className="@container relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
      {spaces.length > 0 ? (
        <div
          data-tauri-drag-region=""
          data-content-leading-inset=""
          data-space-tabs-caption-offset=""
          className="absolute top-2 right-64 left-[var(--content-leading-inset)] z-raised flex h-8 min-w-0 items-center justify-start @max-[40rem]:static @max-[40rem]:shrink-0"
        >
          <div data-space-tabs-caption-padding="" className="min-w-0 max-w-full">
            <DashboardTabs
              spaces={spaces}
              activeId={resolvedSpaceId ?? undefined}
              editingSpaceId={editingSpaceId}
              onEditingChange={setEditingSpaceId}
              onSelect={selectSpace}
              onNew={createDashboard}
              onRename={renameDashboard}
              onDuplicate={duplicateDashboard}
              onDelete={deleteDashboard}
              onReorder={reorderDashboards}
            />
          </div>
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="absolute top-12 right-4 left-4 z-raised flex items-center justify-between gap-2 rounded-medium border border-default surface-floating px-3 py-2 text-body-small text-danger"
        >
          <span>{error}</span>
          <button type="button" onClick={() => spacesActions.setError(null)} className="shrink-0 rounded-small px-1.5 text-muted hover:text-default">
            ×
          </button>
        </div>
      ) : null}
      {spaces.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 pt-16">
          <h1 className="m-0 text-title-small">No dashboards yet</h1>
          <p className="m-0 text-body-ui text-muted">Create a dashboard to collect notes, tasks, links and GitHub items.</p>
          <Button size="medium" onClick={createDashboard}>New dashboard</Button>
        </div>
      ) : resolvedSpaceId && activeSpace?.id !== resolvedSpaceId && loadingSpace ? (
        <div className="flex flex-1 items-center justify-center gap-2 p-8">
          <Spinner size="small" />
          <span className="text-body-ui text-muted">Loading Dashboards...</span>
        </div>
      ) : activeSpace ? (
        <SpaceContent
          key={activeSpace.id}
          space={activeSpace}
          datasets={datasets}
          catalog={catalog}
          spaces={spaces}
          onSaveSpace={(next) => void spacesActions.saveActiveSpace(next)}
          onAddWidget={(entry) => void spacesActions.addWidget(entry)}
          onRenameWidget={(widgetId, name) => void spacesActions.renameWidget(widgetId, name)}
          onUpdateWidget={(widget) => void spacesActions.updateWidget(widget)}
          onDuplicateWidget={(widgetId) => void spacesActions.duplicateWidget(widgetId)}
          onDeleteWidget={(widgetId) => void spacesActions.removeWidget(widgetId)}
          onMoveWidget={(widgetId, toSpaceId) => void spacesActions.moveWidget(widgetId, toSpaceId)}
        />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 pt-16">
          <h1 className="m-0 text-title-small">Dashboard unavailable</h1>
          <p className="m-0 text-body-ui text-muted">This dashboard could not be opened.</p>
          <Button size="medium" onClick={createDashboard}>New dashboard</Button>
        </div>
      )}
    </div>
  );
}
