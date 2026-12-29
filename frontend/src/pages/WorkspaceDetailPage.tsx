import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  MAX_RIGHT_PANEL_WIDTH_PERCENT,
  MIN_RIGHT_PANEL_WIDTH_PERCENT,
  isWorkspaceClosed,
  normalizeWorkspaceLayout,
  type Workspace,
  type WorkspaceLayout,
  type WorkspaceRightDrawerState,
  type WorkspaceTab,
  type WorkspaceTabKind,
} from '@shared/domain/workspaces';
import { rpcErrorMessage } from '@/lib/transport';
import { formatDateTime } from '@/lib/utils';
import { WorkspaceEmptyPane, WorkspaceTabContent } from '@/features/workspaces/WorkspaceTabContent';
import { WorkspaceRightDrawer } from '@/features/workspaces/WorkspaceRightDrawer';
import { WorkspaceRightPanel } from '@/features/workspaces/WorkspaceRightPanel';
import { WorkspaceStatusBadge } from '@/features/workspaces/WorkspaceStatusBadge';
import { WorkspaceTabBar } from '@/features/workspaces/WorkspaceTabBar';
import { createTabForKind } from '@/features/workspaces/workspaceTabs';
import {
  closeWorkspace,
  loadWorkspace,
  saveWorkspaceLayout,
  updateWorkspace,
  useWorkspaceStore,
} from '@/stores/workspaceStore';
import '@/features/workspaces/workspaces.css';

function clampPercent(value: number): number {
  return Math.min(MAX_RIGHT_PANEL_WIDTH_PERCENT, Math.max(MIN_RIGHT_PANEL_WIDTH_PERCENT, Math.round(value)));
}

function syncTabOrder(layout: WorkspaceLayout): WorkspaceLayout {
  const ids = [...layout.primary.tabs, ...layout.rightPanel.tabs].map((tab) => tab.id);
  const existing = layout.tabOrder.filter((id) => ids.includes(id));
  return { ...layout, tabOrder: [...existing, ...ids.filter((id) => !existing.includes(id))] };
}

function nextActiveTabId(tabs: WorkspaceTab[], closingId: string, currentActiveId: string | null): string | null {
  const closingIndex = tabs.findIndex((tab) => tab.id === closingId);
  const remaining = tabs.filter((tab) => tab.id !== closingId);
  if (currentActiveId && currentActiveId !== closingId && remaining.some((tab) => tab.id === currentActiveId)) {
    return currentActiveId;
  }
  if (remaining.length === 0) return null;
  const fallbackIndex = closingIndex === -1 ? 0 : Math.min(closingIndex, remaining.length - 1);
  return remaining[fallbackIndex]?.id ?? null;
}

const DRAWER_KIND_FOR_BUTTON: WorkspaceRightDrawerState['kind'] = 'pullRequest';

export default function WorkspaceDetailPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const workspace = useWorkspaceStore((state) => state.detail);
  const detailLoading = useWorkspaceStore((state) => state.detailLoading);
  const detailError = useWorkspaceStore((state) => state.detailError);
  const mutating = useWorkspaceStore((state) => state.mutating);
  const layoutSaving = useWorkspaceStore((state) => state.layoutSaving);
  const savedLayoutAt = useWorkspaceStore((state) => state.savedLayoutAt);
  const actionError = useWorkspaceStore((state) => state.actionError);

  const [draftLayout, setDraftLayout] = useState<WorkspaceLayout | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const splitRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!workspaceId) return;
    setDraftLayout(null);
    setSaveError(null);
    setSavedNotice(null);
    void loadWorkspace(workspaceId).catch(() => undefined);
  }, [workspaceId]);

  useEffect(() => {
    if (!workspace || workspace.id !== workspaceId) return;
    setDraftLayout((previous) => previous ?? normalizeWorkspaceLayout(workspace.layout));
  }, [workspace, workspaceId]);

  const draftWorkspace = useMemo<Workspace | null>(() => {
    if (!workspace || !draftLayout) return null;
    return { ...workspace, layout: draftLayout };
  }, [workspace, draftLayout]);

  const activePrimaryTab = useMemo<WorkspaceTab | null>(() => {
    if (!draftLayout) return null;
    return (
      draftLayout.primary.tabs.find((tab) => tab.id === draftLayout.primary.activeTabId) ??
      draftLayout.primary.tabs[0] ??
      null
    );
  }, [draftLayout]);

  const dirty = useMemo(() => {
    if (!draftLayout || !workspace) return false;
    return JSON.stringify(draftLayout) !== JSON.stringify(normalizeWorkspaceLayout(workspace.layout));
  }, [draftLayout, workspace]);

  const mutateLayout = useCallback((updater: (layout: WorkspaceLayout) => WorkspaceLayout) => {
    setSavedNotice(null);
    setSaveError(null);
    setDraftLayout((previous) => (previous ? syncTabOrder(updater(previous)) : previous));
  }, []);

  const handleSelectPrimaryTab = (tabId: string) => {
    mutateLayout((layout) => ({ ...layout, primary: { ...layout.primary, activeTabId: tabId } }));
  };

  const handleClosePrimaryTab = (tabId: string) => {
    mutateLayout((layout) => {
      const target = layout.primary.tabs.find((tab) => tab.id === tabId);
      if (!target || !target.closable) return layout;
      return {
        ...layout,
        primary: {
          tabs: layout.primary.tabs.filter((tab) => tab.id !== tabId),
          activeTabId: nextActiveTabId(layout.primary.tabs, tabId, layout.primary.activeTabId),
        },
      };
    });
  };

  const handleAddPrimaryTab = (kind: WorkspaceTabKind) => {
    mutateLayout((layout) => {
      const tab = createTabForKind(kind);
      return {
        ...layout,
        primary: { tabs: [...layout.primary.tabs, tab], activeTabId: tab.id },
      };
    });
  };

  const handleSelectRightTab = (tabId: string) => {
    mutateLayout((layout) => ({ ...layout, rightPanel: { ...layout.rightPanel, activeTabId: tabId } }));
  };

  const handleAddRightTab = (kind: WorkspaceTabKind) => {
    mutateLayout((layout) => {
      const tab = createTabForKind(kind);
      return {
        ...layout,
        rightPanel: {
          ...layout.rightPanel,
          open: true,
          tabs: [...layout.rightPanel.tabs, tab],
          activeTabId: tab.id,
        },
      };
    });
  };

  const handleCloseRightTab = (tabId: string) => {
    mutateLayout((layout) => {
      const target = layout.rightPanel.tabs.find((tab) => tab.id === tabId);
      if (!target || !target.closable) return layout;
      return {
        ...layout,
        rightPanel: {
          ...layout.rightPanel,
          tabs: layout.rightPanel.tabs.filter((tab) => tab.id !== tabId),
          activeTabId: nextActiveTabId(layout.rightPanel.tabs, tabId, layout.rightPanel.activeTabId),
        },
      };
    });
  };

  const handleToggleRightPanel = () => {
    mutateLayout((layout) => ({ ...layout, rightPanel: { ...layout.rightPanel, open: !layout.rightPanel.open } }));
  };

  const handleCloseRightPanel = () => {
    mutateLayout((layout) => ({ ...layout, rightPanel: { ...layout.rightPanel, open: false } }));
  };

  const handleOpenDrawer = (kind: WorkspaceRightDrawerState['kind']) => {
    mutateLayout((layout) => ({ ...layout, rightDrawer: { ...layout.rightDrawer, open: true, kind } }));
  };

  const handleCloseDrawer = useCallback(() => {
    mutateLayout((layout) => ({ ...layout, rightDrawer: { ...layout.rightDrawer, open: false } }));
  }, [mutateLayout]);

  const handleDrawerChange = (next: WorkspaceRightDrawerState) => {
    mutateLayout((layout) => ({ ...layout, rightDrawer: next }));
  };

  const handleResizerPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const container = splitRef.current;
    if (!container) return;
    event.preventDefault();
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0) return;
    const handleMove = (moveEvent: PointerEvent) => {
      const ratio = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      const widthPercent = clampPercent(100 - ratio);
      setSavedNotice(null);
      setDraftLayout((previous) =>
        previous ? { ...previous, rightPanel: { ...previous.rightPanel, widthPercent } } : previous,
      );
    };
    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleResizerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const delta = event.key === 'ArrowLeft' ? 2 : -2;
    setSavedNotice(null);
    setDraftLayout((previous) =>
      previous
        ? {
            ...previous,
            rightPanel: {
              ...previous.rightPanel,
              widthPercent: clampPercent(previous.rightPanel.widthPercent + delta),
            },
          }
        : previous,
    );
  };

  const handleSaveLayout = async () => {
    if (!workspace || !draftLayout) return;
    setSaveError(null);
    setSavedNotice(null);
    try {
      const saved = await saveWorkspaceLayout(workspace.id, draftLayout);
      setDraftLayout(normalizeWorkspaceLayout(saved.layout));
      setSavedNotice('Layout saved');
    } catch (error) {
      setSaveError(rpcErrorMessage(error));
    }
  };

  const handleResetLayout = () => {
    if (!workspace) return;
    setSaveError(null);
    setSavedNotice(null);
    setDraftLayout(normalizeWorkspaceLayout(workspace.layout));
  };

  const handleCloseWorkspace = async () => {
    if (!workspace) return;
    try {
      await closeWorkspace(workspace.id);
    } catch {
      // actionError in the store carries the failure message.
    }
  };

  const handleReopenWorkspace = async () => {
    if (!workspace) return;
    try {
      await updateWorkspace(workspace.id, { status: 'ready' });
    } catch {
      // actionError in the store carries the failure message.
    }
  };

  const errorMessage = saveError ?? actionError;

  if (!workspaceId) {
    return (
      <div className="page ws-page">
        <div className="ui-empty">
          <strong>No workspace selected</strong>
          <Link to="/workspaces" className="ui-btn ui-btn--sm">
            Back to workspaces
          </Link>
        </div>
      </div>
    );
  }

  if (!workspace || workspace.id !== workspaceId || !draftLayout || !draftWorkspace) {
    if (detailError && !detailLoading) {
      return (
        <div className="page ws-page">
          <Link to="/workspaces" className="ws-back-link">
            ← Workspaces
          </Link>
          <div className="ui-error" role="alert">
            <strong>Couldn&apos;t open this workspace.</strong>
            <span>{detailError}</span>
            <button
              type="button"
              className="ui-btn ui-btn--sm"
              onClick={() => void loadWorkspace(workspaceId).catch(() => undefined)}
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className="page ws-page" aria-busy="true">
        <Link to="/workspaces" className="ws-back-link">
          ← Workspaces
        </Link>
        <div className="ws-detail-skeleton">
          <div className="ui-skeleton ws-skeleton-title" />
          <div className="ui-skeleton ws-skeleton-line" />
          <div className="ui-skeleton ws-skeleton-pane" />
        </div>
      </div>
    );
  }

  const closed = isWorkspaceClosed(workspace);
  const rightPanelOpen = draftLayout.rightPanel.open;
  const gridStyle = rightPanelOpen
    ? {
        gridTemplateColumns: `minmax(0, ${100 - draftLayout.rightPanel.widthPercent}%) minmax(0, ${draftLayout.rightPanel.widthPercent}%)`,
      }
    : { gridTemplateColumns: 'minmax(0, 1fr)' };

  return (
    <div className="page ws-page ws-detail-page">
      <header className="ws-detail-header">
        <div className="ws-detail-heading">
          <Link to="/workspaces" className="ws-back-link">
            ← Workspaces
          </Link>
          <div className="ws-detail-title-row">
            <h1>{workspace.name}</h1>
            <WorkspaceStatusBadge status={workspace.status} />
          </div>
          <div className="ws-detail-meta">
            <span className="ws-meta-chip">
              <span aria-hidden="true">⎇</span>
              {workspace.branch}
            </span>
            <span className="ws-meta-chip">{workspace.repositoryId}</span>
            <span className="ws-meta-path" title={workspace.path}>
              {workspace.path}
            </span>
          </div>
        </div>

        <div className="ws-detail-actions">
          <button
            type="button"
            className="ui-btn ui-btn--sm"
            aria-pressed={rightPanelOpen}
            onClick={handleToggleRightPanel}
          >
            {rightPanelOpen ? 'Hide right panel' : 'Show right panel'}
          </button>
          <button
            type="button"
            className="ui-btn ui-btn--sm"
            aria-pressed={draftLayout.rightDrawer.open}
            onClick={() => handleOpenDrawer(DRAWER_KIND_FOR_BUTTON)}
          >
            PR overview
          </button>
          {closed ? (
            <button
              type="button"
              className="ui-btn ui-btn--sm"
              disabled={mutating}
              onClick={() => void handleReopenWorkspace()}
            >
              Reopen workspace
            </button>
          ) : (
            <button
              type="button"
              className="ui-btn ui-btn--sm ui-btn--danger"
              disabled={mutating}
              onClick={() => void handleCloseWorkspace()}
            >
              Close workspace
            </button>
          )}
          <button type="button" className="ui-btn ui-btn--sm" disabled={!dirty || layoutSaving} onClick={handleResetLayout}>
            Reset layout
          </button>
          <button
            type="button"
            className="ui-btn ui-btn--sm ui-btn--primary"
            disabled={!dirty || layoutSaving}
            onClick={() => void handleSaveLayout()}
          >
            {layoutSaving ? 'Saving…' : 'Save layout'}
          </button>
        </div>
      </header>

      <div className="ws-detail-status" aria-live="polite">
        {errorMessage ? (
          <span className="ws-inline-error" role="alert">
            {errorMessage}
          </span>
        ) : savedNotice && !dirty ? (
          <span className="ws-saved-note">
            {savedNotice}
            {savedLayoutAt ? ` · ${formatDateTime(savedLayoutAt)}` : ''}
          </span>
        ) : dirty ? (
          <span className="ws-dirty-note">Unsaved layout changes</span>
        ) : (
          <span className="ws-muted">Layout saved</span>
        )}
      </div>

      {closed ? (
        <div className="ws-closed-banner" role="status">
          This workspace is closed. Reopen it to continue working with its tabs and layout.
        </div>
      ) : null}

      <div className="ws-detail-body">
        <div ref={splitRef} className="ws-split-grid" style={gridStyle}>
          <section className="ws-pane ws-primary-pane" aria-label="Primary workspace pane">
            <WorkspaceTabBar
              tabs={draftLayout.primary.tabs}
              activeTabId={draftLayout.primary.activeTabId}
              ariaLabel="Workspace tabs"
              onSelect={handleSelectPrimaryTab}
              onClose={handleClosePrimaryTab}
              onAdd={handleAddPrimaryTab}
            />
            <div className="ws-pane-body">
              {activePrimaryTab ? (
                <WorkspaceTabContent workspace={draftWorkspace} tab={activePrimaryTab} />
              ) : (
                <WorkspaceEmptyPane
                  title="No tabs open"
                  detail="Use Add tab to open Chat, Changes, Files, Terminal, or another workspace view."
                />
              )}
            </div>
          </section>

          {rightPanelOpen ? (
            <>
              <WorkspaceRightPanel
                workspace={draftWorkspace}
                layout={draftLayout}
                onSelectTab={handleSelectRightTab}
                onCloseTab={handleCloseRightTab}
                onAddTab={handleAddRightTab}
                onClosePanel={handleCloseRightPanel}
              />
              <div
                className="ws-split-resizer"
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize right panel"
                aria-valuemin={MIN_RIGHT_PANEL_WIDTH_PERCENT}
                aria-valuemax={MAX_RIGHT_PANEL_WIDTH_PERCENT}
                aria-valuenow={draftLayout.rightPanel.widthPercent}
                tabIndex={0}
                style={{ right: `${draftLayout.rightPanel.widthPercent}%` }}
                onPointerDown={handleResizerPointerDown}
                onKeyDown={handleResizerKeyDown}
              />
            </>
          ) : null}
        </div>
      </div>

      {draftLayout.rightDrawer.open ? (
        <WorkspaceRightDrawer
          workspace={draftWorkspace}
          onChange={handleDrawerChange}
          onClose={handleCloseDrawer}
        />
      ) : null}
    </div>
  );
}
