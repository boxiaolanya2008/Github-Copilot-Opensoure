import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReorderViewsDialog } from '@/features/security/ReorderViewsDialog';
import { SecurityAlertsWidget } from '@/features/security/SecurityAlertsWidget';
import { PlusIcon } from '@/features/security/SecurityIcons';
import { GithubSignInPrompt, GITHUB_SIGN_IN_MESSAGE } from '@/features/activity/GithubSignInPrompt';
import { PulseRepositoryHeader } from './PulseRepositoryHeader';
import {
  PULSE_WIDGET_CATALOG,
  createDefaultPulseView,
  createPulseView,
  createPulseWidget,
  loadPulseData,
  readStoredPulseViews,
  uniquePulseViewName,
  writeStoredPulseViews,
  type PulseData,
  type PulseView,
  type PulseWidget,
  type PulseWidgetKind,
} from './pulseData';
import { PulseActivityWidget, PulseListWidget } from './PulseWidgets';

function readPulseViewParam(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('view');
}

function writePulseViewParam(viewId: string): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.searchParams.set('view', viewId);
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

interface PulseMenuState {
  viewId: string;
  x: number;
  y: number;
}

function LayoutGridIcon({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </svg>
  );
}

export interface PulseDashboardProps {
  owner?: string;
  repo?: string;
}

export function PulseDashboard({ owner, repo }: PulseDashboardProps) {
  const scopeKey = `${owner ?? 'all'}/${repo ?? 'all'}`;
  const [views, setViews] = useState<PulseView[] | null>(null);
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const [requestedViewId, setRequestedViewId] = useState<string | null>(() => readPulseViewParam());
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [menu, setMenu] = useState<PulseMenuState | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [pulseData, setPulseData] = useState<PulseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const addMenuRef = useRef<HTMLDivElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setViews(readStoredPulseViews(owner, repo) ?? [createDefaultPulseView()]);
    setLoadedScope(scopeKey);
  }, [owner, repo, scopeKey]);

  useEffect(() => {
    if (views === null || loadedScope !== scopeKey) return;
    writeStoredPulseViews(owner, repo, views);
  }, [views, owner, repo, loadedScope, scopeKey]);

  useEffect(() => {
    if (!owner || !repo) {
      setPulseData(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    void loadPulseData(owner, repo, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setPulseData(data);
      setLoading(false);
    });
    return () => controller.abort();
  }, [owner, repo, reloadToken]);

  useEffect(() => {
    const handlePopState = () => setRequestedViewId(readPulseViewParam());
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
    if (!menu && !addMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menu && menuRef.current && !menuRef.current.contains(target)) setMenu(null);
      if (addMenuOpen && addMenuRef.current && !addMenuRef.current.contains(target)) setAddMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenu(null);
        setAddMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menu, addMenuOpen]);

  const activePath = useMemo(() => {
    if (!views || views.length === 0) return null;
    if (requestedViewId && views.some((view) => view.id === requestedViewId)) return requestedViewId;
    return views[0]?.id ?? null;
  }, [views, requestedViewId]);

  const activeView = useMemo(() => (views && activePath ? views.find((view) => view.id === activePath) ?? null : null), [views, activePath]);

  const selectView = useCallback((viewId: string) => {
    setRequestedViewId(viewId);
    writePulseViewParam(viewId);
    setMenu(null);
  }, []);

  const startRename = useCallback((view: PulseView) => {
    setRenamingId(view.id);
    setRenameDraft(view.name);
    setMenu(null);
  }, []);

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
      setAnnouncement(`Dashboard renamed to ${nextName}.`);
      setViews((current) => {
        if (!current) return current;
        if (current.some((view) => view.id !== viewId && view.name === nextName)) return current;
        const target = current.find((view) => view.id === viewId);
        if (!target) return current;
        return current.map((view) => (view.id === viewId ? { ...view, name: nextName } : view));
      });
    },
    [renameDraft],
  );

  const addView = useCallback(() => {
    if (!views) return;
    const name = uniquePulseViewName('New view', views.map((view) => view.name));
    const created = createPulseView(name);
    setViews([...views, created]);
    setRequestedViewId(created.id);
    writePulseViewParam(created.id);
    setMenu(null);
  }, [views]);

  const duplicateView = useCallback(
    (view: PulseView) => {
      setMenu(null);
      if (!views) return;
      const name = uniquePulseViewName(`${view.name} copy`, views.map((item) => item.name));
      const clonedWidgets = view.widgets.map((widget) => createPulseWidget(widget.kind));
      const created = createPulseView(name, clonedWidgets);
      setViews([...views, created]);
      setRequestedViewId(created.id);
      writePulseViewParam(created.id);
      setRenamingId(created.id);
      setRenameDraft(created.name);
      setAnnouncement('View duplicated. Enter a name for the new view.');
    },
    [views],
  );

  const addWidget = useCallback(
    (kind: PulseWidgetKind) => {
      if (!activePath || !views) return;
      setAddMenuOpen(false);
      setViews(views.map((view) => (view.id === activePath ? { ...view, widgets: [...view.widgets, createPulseWidget(kind)] } : view)));
    },
    [activePath, views],
  );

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
        writePulseViewParam(fallback.id);
      }
    }
    setAnnouncement('View deleted.');
  }, [deleteTargetId, activePath, views]);

  const menuView = useMemo(() => (views && menu ? views.find((view) => view.id === menu.viewId) ?? null : null), [views, menu]);
  const deleteTarget = useMemo(() => (views && deleteTargetId ? views.find((view) => view.id === deleteTargetId) ?? null : null), [views, deleteTargetId]);

  const renderWidget = (widget: PulseWidget) => {
    if (widget.kind === 'issues') {
      return <PulseListWidget key={widget.id} widgetId={widget.id} kind="issues" items={pulseData?.issues ?? []} owner={owner} repo={repo} />;
    }
    if (widget.kind === 'pull-requests') {
      return <PulseListWidget key={widget.id} widgetId={widget.id} kind="pull-requests" items={pulseData?.pullRequests ?? []} owner={owner} repo={repo} />;
    }
    if (widget.kind === 'repository-activity') {
      return (
        <PulseActivityWidget
          key={widget.id}
          widgetId={widget.id}
          points={pulseData?.points ?? []}
          total={pulseData?.activityTotal ?? 0}
          reason={pulseData?.partial ? pulseData?.reason : undefined}
        />
      );
    }
    return (
      <div key={widget.id} className="flex min-h-[280px] flex-col">
        <SecurityAlertsWidget
          view={{ id: widget.id, name: 'Code scanning', source: 'code-scanning', widgetId: widget.id, widgetName: 'Security alerts' }}
          owner={owner}
          repo={repo}
        />
      </div>
    );
  };

  if (views === null || activePath === null) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <p className="text-body-ui text-muted">Loading Dashboards...</p>
      </div>
    );
  }

  const columns: PulseWidget[][] =
    activeView && activeView.widgets.length > 1
      ? [activeView.widgets.filter((_widget, index) => index % 2 === 0), activeView.widgets.filter((_widget, index) => index % 2 === 1)].filter((column) => column.length > 0)
      : activeView && activeView.widgets.length === 1
        ? [[activeView.widgets[0]!]]
        : [];

  return (
    <div ref={rootRef} className="@container relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
      {owner && repo ? (
        <PulseRepositoryHeader owner={owner} repo={repo} />
      ) : (
        <header
          className="flex h-11 shrink-0 items-center gap-2 border-b border-transparent pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]"
          data-f6-nav=""
          data-content-leading-inset=""
          aria-label="Pulse"
        >
          <div className="flex min-w-0 items-baseline pl-[max(0px,calc(14px-var(--content-leading-inset)))] text-body-medium">
            <h1 className="text-body-medium font-medium">Pulse</h1>
          </div>
          <div className="flex-1" data-tauri-drag-region="" />
        </header>
      )}

      <div className="relative shrink-0 -mt-2">
        <div
          data-space-dashboard-tabs=""
          aria-label="Repository dashboards"
          className="relative flex min-w-0 gap-0.5 border-b border-muted pl-2 !h-11 shrink-0 !items-center"
        >
          <div className="relative flex min-w-0 flex-1">
            <div
              data-tab-row-scroller=""
              className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <div role="tablist" aria-label="Repository dashboards" data-tauri-drag-region="" className="flex items-center gap-0.5">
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
                        aria-label={`Options for ${view.name} dashboard`}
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

          <div className="flex shrink-0 items-center">
            <div className="relative ml-1 flex items-center pr-3" ref={addMenuRef}>
              <div className="peer contents" />
              <span aria-hidden="true" data-toolbar-divider="" className="mx-1 h-4 border-l border-muted" />
              <button
                type="button"
                aria-label="Add widget"
                title="Add widget"
                aria-haspopup="menu"
                aria-expanded={addMenuOpen}
                onClick={() => setAddMenuOpen((current) => !current)}
                className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
              >
                <PlusIcon size={14} />
              </button>
              {addMenuOpen ? (
                <div role="menu" aria-label="Add widget" className="shadow-floating-small absolute top-full right-3 z-50 mt-1 min-w-44 rounded-medium border border-default bg-default p-1">
                  {PULSE_WIDGET_CATALOG.map((entry) => (
                    <button
                      key={entry.kind}
                      type="button"
                      role="menuitem"
                      onClick={() => addWidget(entry.kind)}
                      className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                    >
                      {entry.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col pt-2">
        {!owner || !repo ? (
          <div
            data-space-empty=""
            className="flex min-h-0 min-w-0 flex-1 items-center justify-center rounded-large border border-dashed border-default p-8 text-center text-body-ui text-muted"
          >
            <div className="flex max-w-lg flex-col items-center gap-2">
              <LayoutGridIcon size={24} className="text-muted" />
              <p className="m-0 text-title-small font-semibold text-default">Select a repository</p>
              <p className="m-0">Select a repository to view its Pulse.</p>
            </div>
          </div>
        ) : loading || pulseData === null ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <p className="text-body-ui text-muted">Loading Dashboards...</p>
          </div>
        ) : pulseData.error ? (
          <div className="flex flex-1 items-start justify-center p-8">
            <div
              role="alert"
              className="flex w-full max-w-lg items-start gap-3 rounded-medium border border-danger-muted bg-danger-muted px-3 py-2 text-body-ui text-default"
            >
              <p className="m-0 min-w-0 flex-1 break-words">{pulseData.error}</p>
              <button
                type="button"
                onClick={() => setReloadToken((value) => value + 1)}
                className="shrink-0 rounded-small px-2 py-0.5 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
              >
                Retry
              </button>
            </div>
          </div>
        ) : !pulseData.signedIn ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <GithubSignInPrompt
              className="w-full max-w-lg"
              message={pulseData.reason ?? GITHUB_SIGN_IN_MESSAGE}
              description="Connect your GitHub account to load repository Pulse metrics from GitHub."
            />
          </div>
        ) : !activeView || activeView.widgets.length === 0 ? (
          <div
            data-space-empty=""
            className="flex min-h-0 min-w-0 flex-1 items-center justify-center rounded-large border border-dashed border-default p-8 text-center text-body-ui text-muted"
          >
            <div className="flex max-w-lg flex-col items-center gap-2">
              <LayoutGridIcon size={24} className="text-muted" />
              <p className="m-0 text-title-small font-semibold text-default">No widgets yet</p>
              <p className="m-0">
                This dashboard is empty. GitHub widgets stay scoped to {owner}/{repo}.
              </p>
            </div>
          </div>
        ) : (
          <>
            {pulseData.partial && pulseData.reason ? (
              <div
                role="alert"
                className="mx-3 mb-2 flex items-start gap-3 rounded-medium border border-danger-muted bg-danger-muted px-3 py-2 text-body-ui text-default"
              >
                <p className="m-0 min-w-0 flex-1 break-words">{pulseData.reason}</p>
                <button
                  type="button"
                  onClick={() => setReloadToken((value) => value + 1)}
                  className="shrink-0 rounded-small px-2 py-0.5 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
                >
                  Retry
                </button>
              </div>
            ) : null}
            <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto px-3 pb-3">
              {columns.map((column, columnIndex) => (
                <div key={columnIndex} className="flex min-h-0 min-w-[320px] flex-1 flex-col gap-3">
                  {column.map(renderWidget)}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {menu ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`Options for ${menuView?.name ?? 'View'} dashboard`}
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
            aria-labelledby="delete-pulse-view-title"
            className="shadow-floating-medium relative z-10 w-full max-w-md rounded-large border border-default bg-default p-4"
          >
            <h2 id="delete-pulse-view-title" className="m-0 text-body-medium font-semibold text-default">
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

export default PulseDashboard;
