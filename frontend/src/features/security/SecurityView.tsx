import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { RepoTargetPicker, parseRepoInput, type RepoTarget } from '@/features/activity/RepoTargetPicker';
import { ReorderViewsDialog } from './ReorderViewsDialog';
import { SecurityAlertsWidget } from './SecurityAlertsWidget';
import { SecurityOverviewBar } from './SecurityOverviewBar';
import { PlusIcon } from './SecurityIcons';
import {
  NEW_SECURITY_VIEW_NAME,
  SECURITY_VIEW_LABEL,
  SECURITY_VIEW_PRESETS,
  SECURITY_VIEW_TITLE,
  SECURITY_WIDGET_NAME,
  createDefaultSecurityViews,
  type SecurityAlertSource,
  type SecurityView as SecurityViewDefinition,
} from './types';

const STORAGE_KEY = 'copilot:security-views';

function readViewParam(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('view');
}

function writeViewParam(viewId: string): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.searchParams.set('view', viewId);
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

function isSecurityView(value: unknown): value is SecurityViewDefinition {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string' && typeof record.name === 'string' && typeof record.widgetId === 'string';
}

function readStoredViews(): SecurityViewDefinition[] | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const views = parsed.filter(isSecurityView).map((view) => ({
      id: view.id,
      name: view.name,
      source: view.source,
      assignees: view.assignees,
      widgetId: view.widgetId,
      widgetName: view.widgetName ?? SECURITY_WIDGET_NAME,
    }));
    return views.length > 0 ? views : null;
  } catch {
    return null;
  }
}

function writeStoredViews(views: SecurityViewDefinition[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(views));
  } catch {
    return;
  }
}

function uniqueName(base: string, existing: string[]): string {
  const taken = new Set(existing);
  const trimmed = Array.from(base.trim()).slice(0, 80).join('').trimEnd() || NEW_SECURITY_VIEW_NAME;
  let candidate = trimmed;
  for (let suffix = 2; taken.has(candidate); suffix += 1) candidate = `${trimmed} ${suffix}`;
  return candidate;
}

function newViewId(): string {
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `security-view-${id}`;
}

function createSecurityView(name: string, source?: SecurityAlertSource, assignees?: string): SecurityViewDefinition {
  const id = newViewId();
  return { id, name, source, assignees, widgetId: `${id}:widget`, widgetName: SECURITY_WIDGET_NAME };
}

interface TabContextMenuState {
  viewId: string;
  x: number;
  y: number;
}

function resolveQueryScope(searchParams: URLSearchParams): RepoTarget | null {
  const owner = searchParams.get('owner')?.trim() ?? '';
  const repoRaw = searchParams.get('repo')?.trim() ?? '';
  if (repoRaw.includes('/')) {
    const parsed = parseRepoInput(repoRaw);
    if (parsed) return parsed;
  }
  if (owner && repoRaw) return { owner, repo: repoRaw };
  return null;
}

export function SecurityView() {
  const { owner: routeOwner, repo: routeRepo } = useParams<{ owner?: string; repo?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const scopeLocked = Boolean(routeOwner && routeRepo);
  const queryScope = scopeLocked ? null : resolveQueryScope(searchParams);
  const owner = scopeLocked ? routeOwner : queryScope?.owner;
  const repo = scopeLocked ? routeRepo : queryScope?.repo;
  const handleScopeChange = useCallback(
    (target: RepoTarget | null) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (target) {
            next.set('owner', target.owner);
            next.set('repo', target.repo);
          } else {
            next.delete('owner');
            next.delete('repo');
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );
  const [views, setViews] = useState<SecurityViewDefinition[] | null>(null);
  const [requestedViewId, setRequestedViewId] = useState<string | null>(() => readViewParam());
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [menu, setMenu] = useState<TabContextMenuState | null>(null);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setViews(readStoredViews() ?? createDefaultSecurityViews());
  }, []);

  useEffect(() => {
    if (views === null) return;
    writeStoredViews(views);
  }, [views]);

  useEffect(() => {
    const handlePopState = () => setRequestedViewId(readViewParam());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!renamingId) return;
    const frame = requestAnimationFrame(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [renamingId]);

  useEffect(() => {
    if (!menu) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenu(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(null);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menu]);

  const activePath = useMemo(() => {
    if (!views || views.length === 0) return null;
    if (requestedViewId && views.some((view) => view.id === requestedViewId)) return requestedViewId;
    return views[0]?.id ?? null;
  }, [views, requestedViewId]);

  const activeView = useMemo(() => (views && activePath ? views.find((view) => view.id === activePath) ?? null : null), [views, activePath]);

  const selectView = useCallback((viewId: string) => {
    setRequestedViewId(viewId);
    writeViewParam(viewId);
    setMenu(null);
  }, []);

  const startRename = useCallback(
    (view: SecurityViewDefinition) => {
      setRenamingId(view.id);
      setRenameDraft(view.name);
      setMenu(null);
    },
    [],
  );

  const cancelRename = useCallback(() => {
    setRenamingId(null);
    setRenameDraft('');
  }, []);

  const saveRename = useCallback(
    (viewId: string) => {
      const nextName = renameDraft.trim();
      setRenamingId(null);
      setRenameDraft('');
      if (!nextName) return;
      setViews((current) => {
        if (!current) return current;
        const collision = current.some((view) => view.id !== viewId && view.name === nextName);
        const target = current.find((view) => view.id === viewId);
        if (!target || collision) return current;
        return current.map((view) => (view.id === viewId ? { ...view, name: nextName } : view));
      });
    },
    [renameDraft],
  );

  const addView = useCallback(() => {
    if (!views) return;
    const name = uniqueName(NEW_SECURITY_VIEW_NAME, views.map((view) => view.name));
    const created = createSecurityView(name, undefined);
    setViews([...views, created]);
    setRequestedViewId(created.id);
    writeViewParam(created.id);
    setMenu(null);
  }, [views]);

  const duplicateView = useCallback(
    (view: SecurityViewDefinition) => {
      setMenu(null);
      if (!views) return;
      const name = uniqueName(`${view.name} (copy)`, views.map((item) => item.name));
      const created = createSecurityView(name, view.source, view.assignees);
      setViews([...views, created]);
      setRequestedViewId(created.id);
      writeViewParam(created.id);
      setRenamingId(created.id);
      setRenameDraft(created.name);
    },
    [views],
  );

  const canResetToDefault = useCallback((view: SecurityViewDefinition): boolean => {
    const preset = SECURITY_VIEW_PRESETS.find((item) => item.id === view.id);
    if (!preset) return false;
    return view.name !== preset.name || view.source !== preset.source || view.assignees !== preset.assignees;
  }, []);

  const resetToDefault = useCallback((view: SecurityViewDefinition) => {
    setMenu(null);
    const preset = SECURITY_VIEW_PRESETS.find((item) => item.id === view.id);
    if (!preset) return;
    setViews((current) =>
      current
        ? current.map((item) =>
            item.id === view.id ? { ...item, name: preset.name, source: preset.source, assignees: preset.assignees } : item,
          )
        : current,
    );
  }, []);

  const reorderViews = useCallback((fromIndex: number, toIndex: number) => {
    setViews((current) => {
      if (!current || fromIndex === toIndex) return current;
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= current.length || toIndex >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return current;
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const confirmDeleteView = useCallback(() => {
    const targetId = deleteTargetId;
    setDeleteTargetId(null);
    if (!targetId || !views || views.length <= 1) return;
    const index = views.findIndex((view) => view.id === targetId);
    if (index < 0) return;
    const next = views.filter((view) => view.id !== targetId);
    setViews(next);
    if (activePath === targetId) {
      const fallback = next[Math.min(index, next.length - 1)] ?? next[0];
      if (fallback) {
        setRequestedViewId(fallback.id);
        writeViewParam(fallback.id);
      }
    }
    setAnnouncement('View deleted.');
  }, [deleteTargetId, activePath, views]);

  const deleteTarget = useMemo(() => (views && deleteTargetId ? views.find((view) => view.id === deleteTargetId) ?? null : null), [views, deleteTargetId]);
  const menuView = useMemo(() => (views && menu ? views.find((view) => view.id === menu.viewId) ?? null : null), [views, menu]);

  if (views === null || activePath === null) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-body-small text-muted">Loading Security…</p>
      </div>
    );
  }

  return (
    <div ref={rootRef} className="@container relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <header
        className="flex h-11 shrink-0 items-center gap-2 border-b border-transparent pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]"
        data-f6-nav=""
        data-content-leading-inset=""
        aria-label={SECURITY_VIEW_TITLE}
      >
        <div className="flex min-w-0 items-baseline pl-[max(0px,calc(14px-var(--content-leading-inset)))] text-body-medium">
          <h1 className="text-body-medium font-medium">{SECURITY_VIEW_TITLE}</h1>
        </div>
        <div className="flex-1" data-tauri-drag-region="" />
      </header>

      <div className="relative shrink-0 -mt-2">
        <div
          data-space-dashboard-tabs=""
          aria-label={SECURITY_VIEW_LABEL}
          className="relative flex min-w-0 gap-0.5 border-b border-muted pl-2 !h-11 shrink-0 !items-center"
        >
          <div className="relative flex min-w-0 flex-1">
            <div
              data-tab-row-scroller=""
              className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <div role="tablist" aria-label={SECURITY_VIEW_LABEL} data-tauri-drag-region="" className="flex items-center gap-0.5">
                {views.map((view) => {
                  const selected = view.id === activePath;
                  const renaming = renamingId === view.id;
                  return (
                    <div key={view.id} className="group/tab relative flex shrink-0 items-center">
                      {renaming ? (
                        <form
                          className="absolute z-raised flex min-w-0 items-center bg-default"
                          onSubmit={(event) => {
                            event.preventDefault();
                            saveRename(view.id);
                          }}
                        >
                          <input
                            ref={renameInputRef}
                            aria-label="View name"
                            spellCheck={false}
                            value={renameDraft}
                            onChange={(event) => setRenameDraft(Array.from(event.target.value).slice(0, 80).join(''))}
                            onBlur={() => saveRename(view.id)}
                            onKeyDown={(event) => {
                              if (event.key === 'Escape') {
                                event.preventDefault();
                                cancelRename();
                              }
                            }}
                            className="h-full w-full rounded-small border border-default bg-default px-2 text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default"
                          />
                        </form>
                      ) : null}
                      <button
                        type="button"
                        role="tab"
                        data-space-id={view.id}
                        aria-selected={selected}
                        tabIndex={selected ? 0 : -1}
                        data-tauri-drag-region="false"
                        onClick={() => selectView(view.id)}
                        onContextMenu={(event) => {
                          event.preventDefault();
                          selectView(view.id);
                          setMenu({ viewId: view.id, x: event.clientX, y: event.clientY });
                        }}
                        className={`group/tab relative flex shrink-0 select-none items-center gap-1.5 rounded-medium border-0 px-2 py-1 text-body-ui no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default ${
                          selected ? 'bg-control-transparent-selected font-normal text-default' : 'bg-transparent text-muted hover:bg-muted hover:text-default'
                        }`}
                      >
                        <span className="relative z-raised flex min-w-0 items-center gap-1.5">
                          <span className="relative overflow-hidden">
                            <span className="invisible block truncate font-normal" aria-hidden="true">
                              {view.name}
                            </span>
                            <span className="absolute inset-0 flex min-w-0 items-center justify-center">
                              <span className="block w-full truncate text-center">{view.name}</span>
                            </span>
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Options for ${view.name} view`}
                        aria-haspopup="menu"
                        onClick={(event) => {
                          selectView(view.id);
                          const rect = event.currentTarget.getBoundingClientRect();
                          setMenu({ viewId: view.id, x: rect.left, y: rect.bottom + 4 });
                        }}
                        className="ml-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-small text-muted opacity-0 hover:bg-control-transparent-hover hover:text-default focus-visible:opacity-100 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default group-hover/tab:opacity-100"
                      >
                        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
                          <circle cx="3" cy="8" r="1.3" />
                          <circle cx="8" cy="8" r="1.3" />
                          <circle cx="13" cy="8" r="1.3" />
                        </svg>
                      </button>
                    </div>
                  );
                })}
                <button
                  type="button"
                  data-new-view=""
                  aria-label="New view"
                  title="New view"
                  onClick={addView}
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
                >
                  <PlusIcon size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {!scopeLocked ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-muted px-3 py-2">
          <RepoTargetPicker
            owner={owner}
            repo={repo}
            onChange={handleScopeChange}
            allowAll
            allLabel="All repositories"
          />
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
        {!repo ? <SecurityOverviewBar owner={owner} repo={repo} /> : null}
        {activeView ? <SecurityAlertsWidget key={activeView.id} view={activeView} owner={owner} repo={repo} /> : null}
      </div>

      {menu ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`Options for ${(menuView?.name ?? 'View')} view`}
          style={{ position: 'fixed', left: Math.min(menu.x, window.innerWidth - 200), top: Math.min(menu.y, window.innerHeight - 220) }}
          className="shadow-floating-small z-50 min-w-44 rounded-medium border border-default bg-default p-1"
        >
          {menuView ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => startRename(menuView)}
                className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
              >
                Rename
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => duplicateView(menuView)}
                className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
              >
                Duplicate
              </button>
              {canResetToDefault(menuView) ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => resetToDefault(menuView)}
                  className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                >
                  Reset to default
                </button>
              ) : null}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(null);
                  setReorderOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
              >
                Reorder views
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={views.length <= 1}
                onClick={() => {
                  setMenu(null);
                  setDeleteTargetId(menuView.id);
                }}
                className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-danger hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50"
              >
                Delete
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      <ReorderViewsDialog
        open={reorderOpen}
        onOpenChange={setReorderOpen}
        views={views.map((view) => ({ id: view.id, name: view.name }))}
        onReorder={reorderViews}
        finalFocus={() => (activePath ? rootRef.current?.querySelector(`[role="tab"][data-space-id="${CSS.escape(activePath)}"]`) ?? null : null)}
      />

      {deleteTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
          <div className="bg-[var(--background-color-overlay-backdrop)] absolute inset-0" onClick={() => setDeleteTargetId(null)} aria-hidden="true" />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-security-view-title"
            className="shadow-floating-medium relative z-10 w-full max-w-md rounded-large border border-default bg-default p-4"
          >
            <h2 id="delete-security-view-title" className="m-0 text-body-medium font-semibold text-default">
              Delete view?
            </h2>
            <p className="mt-2 mb-4 text-body-ui text-default">
              Delete &quot;{deleteTarget.name}&quot; and all its widgets? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetId(null)}
                className="inline-flex h-7 items-center rounded-medium border border-default bg-default px-3 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteView}
                className="inline-flex h-7 items-center rounded-medium bg-button-danger-rest px-3 text-body-small font-medium text-on-emphasis hover:opacity-90 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
              >
                Delete view
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>
    </div>
  );
}

export default SecurityView;
