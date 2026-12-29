import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { REPOSITORY_COMMANDS, type RepositorySummary } from '@shared/domain/repositories';
import { wsInvoke } from '@/protocol/client';
import { PlusIcon } from '@/features/diagnostics/icons';
import { UiButton } from '@/features/diagnostics/ui';
import { ReorderViewsDialog } from '@/features/security/ReorderViewsDialog';

const STORAGE_KEY = 'copilot-repo-dashboards-v1';
const RESERVED_SEGMENTS = new Set([
  'dashboard',
  'dashboards',
  'health',
  'pulls',
  'issues',
  'settings',
  'extensions',
  'activity',
  'pulse',
  'security',
  'templates',
  'workflows',
  'new',
  'chats',
  'workspaces',
  'spaces',
  'search',
  'recent',
  'mywork',
  'inbox',
  'commits',
  'code',
  'groups',
  'preview-repositories',
  'cloud-projects',
  'cloud',
  'software-factories',
  'projects',
  'takeoff',
  'dreaming',
]);

interface DashboardView {
  id: string;
  name: string;
}

interface StoredDashboards {
  pagesByOwner: Record<string, { viewIds: string[]; activeViewId?: string }>;
  dashboardViewNames: Record<string, string>;
}

function loadStored(): StoredDashboards {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredDashboards;
      if (parsed && typeof parsed === 'object' && parsed.pagesByOwner && parsed.dashboardViewNames) return parsed;
    }
  } catch {
    // Fall back to defaults when storage is unavailable or corrupt.
  }
  return { pagesByOwner: {}, dashboardViewNames: {} };
}

function saveStored(state: StoredDashboards): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota failures; in-memory state still works.
  }
}

function resolveOwnerRepo(pathname: string): { owner: string; repo: string; ownerKey: string } | null {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length >= 2 && !RESERVED_SEGMENTS.has(segments[0]) && !RESERVED_SEGMENTS.has(segments[1])) {
    return { owner: segments[0], repo: segments[1], ownerKey: `${segments[0]}/${segments[1]}` };
  }
  return null;
}

function nextViewName(existing: DashboardView[]): string {
  const base = 'New view';
  if (!existing.some((view) => view.name === base)) return base;
  for (let index = 2; index < 1000; index += 1) {
    const candidate = `${base} ${index}`;
    if (!existing.some((view) => view.name === candidate)) return candidate;
  }
  return `${base} ${Date.now()}`;
}

type RepositoryState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; repository: RepositorySummary }
  | { status: 'error'; message: string };

export default function DashboardPage() {
  const { dashboardTabId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const target = useMemo(() => resolveOwnerRepo(location.pathname), [location.pathname]);
  const owner = target?.owner ?? '';
  const repo = target?.repo ?? '';
  const ownerKey = target?.ownerKey ?? '';
  const [stored, setStored] = useState<StoredDashboards>(loadStored);
  const [repositoryState, setRepositoryState] = useState<RepositoryState>({ status: 'idle' });

  const loadRepository = useCallback(async () => {
    if (!target) {
      setRepositoryState({ status: 'idle' });
      return;
    }
    setRepositoryState({ status: 'loading' });
    try {
      const repository = await wsInvoke<RepositorySummary>(REPOSITORY_COMMANDS.get, {
        owner: target.owner,
        repo: target.repo,
      });
      setRepositoryState({ status: 'ready', repository });
    } catch (err) {
      setRepositoryState({ status: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }, [target]);

  useEffect(() => {
    void loadRepository();
  }, [loadRepository]);

  const page = ownerKey ? stored.pagesByOwner[ownerKey] : undefined;
  const viewIds = page?.viewIds?.length ? page.viewIds : ['pulse'];
  const views = useMemo<DashboardView[]>(
    () =>
      viewIds.map((id) => ({
        id,
        name: stored.dashboardViewNames[id] ?? (id === 'pulse' ? 'Pulse' : 'New view'),
      })),
    [viewIds, stored.dashboardViewNames],
  );

  const requestedId = dashboardTabId ?? searchParams.get('view') ?? page?.activeViewId ?? 'pulse';
  const activeView = views.find((view) => view.id === requestedId) ?? views[0];
  const activeViewId = activeView?.id ?? 'pulse';
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [menuId, setMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DashboardView | null>(null);
  const [reorderOpen, setReorderOpen] = useState(false);

  useEffect(() => {
    if (!ownerKey) return;
    setStored((current) => {
      const existing = current.pagesByOwner[ownerKey];
      if (existing?.viewIds?.length && existing.activeViewId === activeViewId) return current;
      const next: StoredDashboards = {
        ...current,
        pagesByOwner: {
          ...current.pagesByOwner,
          [ownerKey]: {
            viewIds: existing?.viewIds?.length ? existing.viewIds : ['pulse'],
            activeViewId,
          },
        },
      };
      saveStored(next);
      return next;
    });
  }, [ownerKey, activeViewId]);

  const selectView = (id: string) => {
    const nextSearch = new URLSearchParams(searchParams);
    nextSearch.set('view', id);
    setSearchParams(nextSearch, { replace: true });
    if (location.pathname.startsWith('/dashboards/')) {
      navigate(`/dashboards/${id}${nextSearch.toString() ? `?${nextSearch}` : ''}`, { replace: true });
    }
  };

  const addView = () => {
    if (!ownerKey) return;
    const existing = views;
    const id = `view-${Date.now().toString(36)}`;
    const name = nextViewName(existing);
    setStored((current) => {
      const currentPage = current.pagesByOwner[ownerKey];
      const nextIds = [...(currentPage?.viewIds?.length ? currentPage.viewIds : ['pulse']), id];
      const next: StoredDashboards = {
        ...current,
        pagesByOwner: {
          ...current.pagesByOwner,
          [ownerKey]: { viewIds: nextIds, activeViewId: id },
        },
        dashboardViewNames: { ...current.dashboardViewNames, [id]: name },
      };
      saveStored(next);
      return next;
    });
    selectView(id);
  };

  const duplicateView = (sourceId: string) => {
    if (!ownerKey) return;
    const source = views.find((view) => view.id === sourceId);
    if (!source) return;
    const id = `view-${Date.now().toString(36)}`;
    const name = nextViewName(views);
    setStored((current) => {
      const currentPage = current.pagesByOwner[ownerKey];
      const nextIds = [...(currentPage?.viewIds?.length ? currentPage.viewIds : ['pulse']), id];
      const next: StoredDashboards = {
        ...current,
        pagesByOwner: {
          ...current.pagesByOwner,
          [ownerKey]: { viewIds: nextIds, activeViewId: id },
        },
        dashboardViewNames: { ...current.dashboardViewNames, [id]: name },
      };
      saveStored(next);
      return next;
    });
    selectView(id);
  };

  const deleteView = (viewId: string) => {
    if (!ownerKey || views.length <= 1) return;
    const targetView = views.find((view) => view.id === viewId);
    if (targetView) setDeleteTarget(targetView);
  };

  const confirmDeleteView = () => {
    if (!deleteTarget || !ownerKey || views.length <= 1) return;
    const viewId = deleteTarget.id;
    setDeleteTarget(null);
    setStored((current) => {
      const currentPage = current.pagesByOwner[ownerKey];
      const existingIds = currentPage?.viewIds?.length ? currentPage.viewIds : ['pulse'];
      const nextIds = existingIds.filter((id) => id !== viewId);
      const nextActive = activeViewId === viewId ? nextIds[0] : activeViewId;
      const nextNames = { ...current.dashboardViewNames };
      delete nextNames[viewId];
      const next: StoredDashboards = {
        ...current,
        pagesByOwner: {
          ...current.pagesByOwner,
          [ownerKey]: { viewIds: nextIds, activeViewId: nextActive },
        },
        dashboardViewNames: nextNames,
      };
      saveStored(next);
      return next;
    });
    if (activeViewId === viewId) {
      const remaining = views.find((view) => view.id !== viewId);
      if (remaining) selectView(remaining.id);
    }
  };

  const reorderViews = (fromIndex: number, toIndex: number) => {
    if (!ownerKey) return;
    setStored((current) => {
      const currentPage = current.pagesByOwner[ownerKey];
      const existingIds = currentPage?.viewIds?.length ? currentPage.viewIds : ['pulse'];
      if (fromIndex < 0 || fromIndex >= existingIds.length || toIndex < 0 || toIndex >= existingIds.length) return current;
      const nextIds = existingIds.slice();
      const [moved] = nextIds.splice(fromIndex, 1);
      nextIds.splice(toIndex, 0, moved);
      const next: StoredDashboards = {
        ...current,
        pagesByOwner: {
          ...current.pagesByOwner,
          [ownerKey]: { viewIds: nextIds, activeViewId: currentPage?.activeViewId ?? activeViewId },
        },
      };
      saveStored(next);
      return next;
    });
  };

  const startRename = (view: DashboardView) => {
    setMenuId(null);
    setRenamingId(view.id);
    setRenameValue(view.name);
  };

  const commitRename = () => {
    if (!renamingId) return;
    const trimmed = renameValue.trim();
    if (trimmed) {
      setStored((current) => {
        const next: StoredDashboards = {
          ...current,
          dashboardViewNames: { ...current.dashboardViewNames, [renamingId]: trimmed },
        };
        saveStored(next);
        return next;
      });
    }
    setRenamingId(null);
  };

  const displayOwner = repositoryState.status === 'ready' ? repositoryState.repository.owner : owner;
  const displayRepo = repositoryState.status === 'ready' ? repositoryState.repository.name : repo;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <header className="flex h-11 shrink-0 items-center gap-2 pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]">
        <h1 className="min-w-0 truncate text-body-medium font-medium text-default">
          {target ? `${displayOwner}/${displayRepo}` : 'Dashboard'}
        </h1>
        <div className="h-full min-w-0 flex-1" data-tauri-drag-region="deep" />
      </header>
      {!target ? (
        <div className="flex min-h-0 flex-1 items-center justify-center p-8">
          <div className="flex max-w-md flex-col items-center gap-3 text-center">
            <p className="m-0 text-title-small font-semibold text-default">No repository selected</p>
            <p className="m-0 text-body-ui text-muted">
              Open a repository dashboard from a repository page to view and manage its dashboards.
            </p>
            <UiButton size="small" variant="default" onClick={() => navigate('/')}>
              Go to Home
            </UiButton>
          </div>
        </div>
      ) : repositoryState.status === 'loading' || repositoryState.status === 'idle' ? (
        <div className="flex min-h-0 flex-1 items-center justify-center gap-3 py-16" role="status">
          <span className="size-5 animate-spin rounded-full border-2 border-muted border-t-default" aria-hidden="true" />
          <p className="text-body-ui text-muted">Loading repository…</p>
        </div>
      ) : repositoryState.status === 'error' ? (
        <div className="mx-auto flex min-h-0 max-w-md flex-1 items-center justify-center p-8">
          <div role="alert" className="flex flex-col items-center gap-4 rounded-medium border border-danger-muted bg-danger-muted/10 p-6 text-center">
            <p className="text-body-ui font-medium text-default">Couldn&apos;t load repository</p>
            <p className="text-body-small text-muted">{repositoryState.message}</p>
            <UiButton size="small" variant="primary" onClick={() => void loadRepository()}>
              Try again
            </UiButton>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="relative shrink-0">
            <div
              data-space-dashboard-tabs=""
              aria-label="Repository dashboards"
              className="flex h-11 shrink-0 items-center gap-1 overflow-x-auto pl-2"
              role="tablist"
            >
              {views.map((view) => {
                const active = view.id === activeViewId;
                return (
                  <div key={view.id} className="relative inline-flex items-center">
                    {renamingId === view.id ? (
                      <form
                        className="absolute top-0 left-0 z-20 flex min-w-24 items-center bg-default"
                        onSubmit={(event) => {
                          event.preventDefault();
                          commitRename();
                        }}
                      >
                        <input
                          autoFocus
                          aria-label="View name"
                          value={renameValue}
                          onChange={(event) => setRenameValue(event.target.value)}
                          onBlur={commitRename}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') setRenamingId(null);
                          }}
                          className="h-full w-full rounded-small border border-default bg-default px-2 text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default"
                        />
                      </form>
                    ) : null}
                    <button
                      type="button"
                      role="tab"
                      data-space-id={view.id}
                      aria-selected={active}
                      onClick={() => selectView(view.id)}
                      onDoubleClick={() => startRename(view)}
                      className={`inline-flex h-8 max-w-48 items-center gap-1 truncate rounded-medium px-2 text-body-ui focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default ${
                        active ? 'bg-muted font-medium text-default' : 'text-muted hover:bg-button-invisible-hover hover:text-default'
                      }`}
                    >
                      {view.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Options for ${view.name} dashboard`}
                      aria-haspopup="menu"
                      aria-expanded={menuId === view.id}
                      onClick={() => setMenuId(menuId === view.id ? null : view.id)}
                      className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-button-invisible-hover hover:text-default"
                    >
                      ⋮
                    </button>
                    {menuId === view.id ? (
                      <div
                        role="menu"
                        className="absolute top-full right-0 z-30 mt-1 min-w-44 rounded-medium border border-default bg-default py-1 shadow-lg"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          className="block w-full px-3 py-1.5 text-left text-body-ui text-default hover:bg-button-invisible-hover"
                          onClick={() => startRename(view)}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="block w-full px-3 py-1.5 text-left text-body-ui text-default hover:bg-button-invisible-hover"
                          onClick={() => {
                            setMenuId(null);
                            duplicateView(view.id);
                          }}
                        >
                          Duplicate
                        </button>
                        {views.length > 1 ? (
                          <button
                            type="button"
                            role="menuitem"
                            className="block w-full px-3 py-1.5 text-left text-body-ui text-default hover:bg-button-invisible-hover"
                            onClick={() => {
                              setMenuId(null);
                              setReorderOpen(true);
                            }}
                          >
                            Reorder views
                          </button>
                        ) : null}
                        <button
                          type="button"
                          role="menuitem"
                          aria-disabled={views.length <= 1 || undefined}
                          className={`block w-full px-3 py-1.5 text-left text-body-ui hover:bg-button-invisible-hover ${
                            views.length <= 1 ? 'cursor-not-allowed text-muted opacity-60' : 'text-danger'
                          }`}
                          onClick={() => {
                            if (views.length <= 1) return;
                            setMenuId(null);
                            deleteView(view.id);
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
              <button
                type="button"
                data-new-view=""
                aria-label="New view"
                title="New view"
                onClick={addView}
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-medium text-muted hover:bg-button-invisible-hover hover:text-default"
              >
                <PlusIcon size={16} />
              </button>
            </div>
          </div>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
              <div
                data-space-empty=""
                className="flex min-h-0 min-w-0 flex-1 items-center justify-center rounded-large border border-dashed border-default p-8 text-center text-body-ui text-muted"
              >
                <div className="flex max-w-lg flex-col items-center gap-2">
                  <span className="inline-flex size-6 items-center justify-center rounded-full border border-muted" aria-hidden="true">
                    <PlusIcon size={14} />
                  </span>
                  <p className="m-0 text-title-small font-semibold text-default">No widgets yet</p>
                  <p className="m-0">This dashboard is empty. GitHub widgets stay scoped to {displayOwner}/{displayRepo}.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {deleteTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_oklab,var(--background-color-default)_60%,transparent)] p-4" role="presentation">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-dashboard-view-title"
            aria-describedby="delete-dashboard-view-body"
            className="w-full max-w-sm rounded-large border border-default bg-default p-5 shadow-lg"
          >
            <h2 id="delete-dashboard-view-title" className="m-0 text-title-small font-semibold text-default">
              Delete view?
            </h2>
            <p id="delete-dashboard-view-body" className="mt-2 text-body-ui text-muted">
              Delete &quot;{deleteTarget.name}&quot; and all its widgets? This cannot be undone.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <UiButton autoFocus size="small" variant="default" onClick={() => setDeleteTarget(null)}>
                Cancel
              </UiButton>
              <UiButton size="small" variant="danger" onClick={confirmDeleteView}>
                Delete view
              </UiButton>
            </div>
          </div>
        </div>
      ) : null}
      <ReorderViewsDialog
        open={reorderOpen}
        onOpenChange={setReorderOpen}
        views={views.map((view) => ({ id: view.id, name: view.name }))}
        itemType="dashboards"
        onReorder={reorderViews}
      />
    </div>
  );
}
