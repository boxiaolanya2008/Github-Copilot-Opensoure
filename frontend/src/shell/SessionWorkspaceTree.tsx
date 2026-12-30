import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { SessionRecord } from '@shared/domain/sessions';
import { cx } from '@/lib/utils';
import { SessionRow } from '@/features/chats/SessionRow';
import {
  WorkspaceContextMenu,
  applyHiddenWorkspaces,
  applyWorkspaceOrder,
  moveItemUp,
  parseRepositoryFullName,
  useHiddenWorkspaceIds,
  useWorkspaceOrderOverride,
  workspaceMenuActions,
  type WorkspaceContextMenuTarget,
} from '@/features/workspaces/WorkspaceContextMenu';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import {
  NEW_SESSION_TITLE,
  NO_REPOSITORY_LABEL,
  NO_SESSIONS_FILTERED_TEXT,
  NO_SESSIONS_YET_TEXT,
  PINNED_SECTION_LABEL,
  SESSION_SORT_MODES,
  SESSION_SORT_MODE_LABELS,
  SESSION_VIEW_MODES,
  SESSION_VIEW_MODE_LABELS,
  hasActiveSessionFilters,
  projectSessions,
} from '@/features/chats/sessionPresentation';
import { sessionActions, useSessionStore, type SessionRecordState } from '@/stores/sessionStore';
import {
  GHOST_ICON_BUTTON_CLASS,
  REPOSITORY_GROUP_ACTIONS_CLASS,
  REPOSITORY_GROUP_ACTION_BUTTON_CLASS,
  REPOSITORY_GROUP_CONTENT_CLASS,
  REPOSITORY_GROUP_LABEL_MASK_CLASS,
  REPOSITORY_GROUP_ROW_CLASS,
  REPOSITORY_GROUP_TRAILING_CLASS,
  SECTION_DISCLOSURE_BUTTON_CLASS,
  SECTION_DISCLOSURE_CHEVRON_CLASS,
  SECTION_DISCLOSURE_TITLE_CLASS,
  SECTION_HEADER_CLASS,
  TREE_EMPTY_ROW_CLASS,
  TREE_ITEM_CLASS,
} from './classes';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  FolderIcon,
  ListFilterIcon,
  PlusIcon,
} from './icons';
import { sidebarActions, useSidebarStore } from './sidebarStore';

interface WorkspaceFolder {
  id: string;
  name: string;
  workspaceId: string | null;
  rows: SessionRecordState[];
}

function basename(value: string | undefined): string {
  if (!value) return '';
  const trimmed = value.replace(/[\\/]+$/, '');
  const segments = trimmed.split(/[\\/]/);
  return segments[segments.length - 1] ?? '';
}

function firstFolderLabel(...candidates: Array<string | null | undefined>): string | null {
  for (const candidate of candidates) {
    if (candidate && candidate !== NEW_SESSION_TITLE) return candidate;
  }
  return null;
}

function workspaceFolderOf(
  session: SessionRecord,
  workspaceNames: Record<string, string>,
  repositoryNames: Record<string, string>,
): { id: string; name: string; workspaceId: string | null } {
  if (session.workspaceId) {
    const repositoryName = session.repositoryId ? repositoryNames[session.repositoryId] : undefined;
    const label = firstFolderLabel(
      session.workspaceName,
      workspaceNames[session.workspaceId],
      repositoryName,
      basename(session.workspacePath ?? undefined),
    ) ?? session.workspaceId;
    return { id: `workspace:${session.workspaceId}`, name: label, workspaceId: session.workspaceId };
  }
  if (session.repositoryId) {
    const label =
      firstFolderLabel(workspaceNames[session.repositoryId], repositoryNames[session.repositoryId]) ?? session.repositoryId;
    return { id: `repository:${session.repositoryId}`, name: label, workspaceId: null };
  }
  const folder = basename(session.workspacePath ?? undefined) || basename(session.cwd);
  if (folder) return { id: `folder:${session.cwd || session.workspacePath}`, name: folder, workspaceId: null };
  return { id: 'none', name: NO_REPOSITORY_LABEL, workspaceId: null };
}

function groupLabelFor(
  sectionId: string,
  fallbackLabel: string,
  repositoryNames: Record<string, string>,
  workspaceNames: Record<string, string>,
): string {
  if (!sectionId.startsWith('repository:')) return fallbackLabel;
  const groupKey = sectionId.slice('repository:'.length);
  if (groupKey === NO_REPOSITORY_LABEL) return NO_REPOSITORY_LABEL;
  return workspaceNames[groupKey] ?? repositoryNames[groupKey] ?? groupKey;
}

export interface SessionWorkspaceTreeProps {
  repositoryNames: Record<string, string>;
  workspaceNames: Record<string, string>;
  onNewSessionInWorkspace?: (workspaceId: string) => void;
}

export function SessionWorkspaceTree({
  repositoryNames,
  workspaceNames,
  onNewSessionInWorkspace,
}: SessionWorkspaceTreeProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const sessions = useSessionStore((state) => state.sessions);
  const loaded = useSessionStore((state) => state.loaded);
  const activeSessionId = useSessionStore((state) => state.activeSessionId);
  const viewMode = useSessionStore((state) => state.viewMode);
  const sortMode = useSessionStore((state) => state.sortMode);
  const statusFilters = useSessionStore((state) => state.statusFilters);
  const pullRequestFilters = useSessionStore((state) => state.pullRequestFilters);
  const environmentFilters = useSessionStore((state) => state.environmentFilters);
  const sourceFilters = useSessionStore((state) => state.sourceFilters);
  const expandedGroups = useSidebarStore((state) => state.expandedGroups);
  const headerExpanded = useSidebarStore((state) => state.sessionsExpanded);
  const hiddenWorkspaceIds = useHiddenWorkspaceIds();
  const workspaceOrderOverride = useWorkspaceOrderOverride();
  const workspacesById = useWorkspaceStore((state) => state.workspacesById);
  const [menuOpen, setMenuOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ folderId: string; position: { x: number; y: number } } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const routeSessionId = /^\/chats\/([^/]+)/.exec(pathname)?.[1] ?? null;
  const currentSessionId = routeSessionId ?? activeSessionId;

  useEffect(() => {
    void sessionActions.loadSessions();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const filters = useMemo(
    () => ({ statusFilters, pullRequestFilters, environmentFilters, sourceFilters }),
    [statusFilters, pullRequestFilters, environmentFilters, sourceFilters],
  );
  const hasFilters = hasActiveSessionFilters(filters);

  const folders = useMemo<WorkspaceFolder[]>(() => {
    const projection = projectSessions(
      Array.from(sessions.values()),
      viewMode === 'grouped' ? 'flat' : viewMode,
      sortMode,
      filters,
    );
    const result: WorkspaceFolder[] = [];
    if (projection.pinned.length > 0) {
      result.push({ id: 'pinned', name: PINNED_SECTION_LABEL, workspaceId: null, rows: projection.pinned as SessionRecordState[] });
    }
    if (viewMode === 'grouped') {
      const byFolder = new Map<string, WorkspaceFolder>();
      for (const session of projection.sections.flatMap((section) => section.rows)) {
        const folder = workspaceFolderOf(session, workspaceNames, repositoryNames);
        let group = byFolder.get(folder.id);
        if (!group) {
          group = { id: folder.id, name: folder.name, workspaceId: folder.workspaceId, rows: [] };
          byFolder.set(folder.id, group);
        }
        group.rows.push(session as SessionRecordState);
      }
      result.push(...byFolder.values());
    } else {
      for (const section of projection.sections) {
        result.push({
          id: section.id,
          name: groupLabelFor(section.id, section.label, repositoryNames, workspaceNames),
          workspaceId: null,
          rows: section.rows as SessionRecordState[],
        });
      }
    }
    return applyWorkspaceOrder(applyHiddenWorkspaces(result, hiddenWorkspaceIds), workspaceOrderOverride);
  }, [sessions, viewMode, sortMode, filters, repositoryNames, workspaceNames, hiddenWorkspaceIds, workspaceOrderOverride]);

  const buildContextTarget = (folder: WorkspaceFolder): WorkspaceContextMenuTarget => {
    const workspaceIds = new Set<string>();
    if (folder.workspaceId) workspaceIds.add(folder.workspaceId);
    for (const session of folder.rows) {
      if (session.workspaceId) workspaceIds.add(session.workspaceId);
    }
    const firstWorkspaceId = folder.workspaceId ?? Array.from(workspaceIds)[0] ?? null;
    const workspace = firstWorkspaceId ? workspacesById[firstWorkspaceId] : undefined;
    const sessionPath = folder.rows.find((session) => session.workspacePath)?.workspacePath ?? null;
    const repositoryKey = folder.id.startsWith('repository:') ? folder.id.slice('repository:'.length) : null;
    const repositoryId = workspace?.repositoryId ?? repositoryKey;
    const repositoryFullName =
      parseRepositoryFullName(workspace?.repositoryFullName) ??
      parseRepositoryFullName(workspace?.remoteUrl) ??
      parseRepositoryFullName(repositoryKey);
    const kind: WorkspaceContextMenuTarget['kind'] = folder.id === 'pinned'
      ? 'group'
      : folder.workspaceId
        ? 'workspace'
        : folder.id.startsWith('repository:')
          ? 'repository'
          : folder.id.startsWith('folder:')
            ? 'folder'
            : 'group';
    return {
      folderId: folder.id,
      label: folder.name,
      kind,
      workspaceId: firstWorkspaceId,
      workspaceIds: Array.from(workspaceIds),
      workspaces: Array.from(workspaceIds)
        .map((id) => workspacesById[id])
        .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry)),
      repositoryId: repositoryId ?? null,
      repositoryFullName,
      path: workspace?.path ?? workspace?.displayPath ?? sessionPath,
    };
  };

  const openContextMenuAt = (folder: WorkspaceFolder, x: number, y: number) => {
    setMenuOpen(false);
    setContextMenu({ folderId: folder.id, position: { x, y } });
  };

  const handleRowContextMenu = (folder: WorkspaceFolder) => (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    openContextMenuAt(folder, event.clientX, event.clientY);
  };

  const handleRowKeyDown = (folder: WorkspaceFolder) => (event: ReactKeyboardEvent<HTMLLIElement>) => {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      event.stopPropagation();
      const rect = event.currentTarget.getBoundingClientRect();
      openContextMenuAt(folder, rect.left + 24, rect.bottom);
      return;
    }
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const expanded = expandedGroups[folder.id] ?? folder.rows.some((session) => session.id === currentSessionId);
      sidebarActions.setGroupExpanded(folder.id, !expanded);
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      sidebarActions.setGroupExpanded(folder.id, true);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      sidebarActions.setGroupExpanded(folder.id, false);
    }
  };

  const contextFolder = contextMenu ? folders.find((folder) => folder.id === contextMenu.folderId) ?? null : null;
  const contextTarget = contextFolder ? buildContextTarget(contextFolder) : null;
  const movableFolderIds = folders.filter((folder) => folder.id !== 'pinned').map((folder) => folder.id);

  const handleMoveUp = (folderId: string) => {
    const next = moveItemUp(movableFolderIds, folderId);
    if (next) workspaceMenuActions.setOrder(next);
  };


  const handleSelectSession = (sessionId: string) => {
    sessionActions.openSession(sessionId);
    navigate(`/chats/${encodeURIComponent(sessionId)}`);
  };

  const handleArchiveSession = (sessionId: string) => {
    void sessionActions.archiveSession(sessionId);
  };

  const handleDeleteSession = (sessionId: string) => {
    void sessionActions.deleteSession(sessionId);
  };

  const handleNewSessionInFolder = (folder: WorkspaceFolder) => {
    if (!folder.workspaceId) {
      navigate('/new');
      return;
    }
    if (onNewSessionInWorkspace) {
      onNewSessionInWorkspace(folder.workspaceId);
      return;
    }
    navigate(`/new?workspace=${encodeURIComponent(folder.workspaceId)}`);
  };

  return (
    <div className="relative flex flex-col mt-4" data-sidebar-session-list="true" data-testid="session-workspace-tree">
      <div className="group flex items-center absolute right-3 top-0 z-raised">
        <h3 id="sidebar-sessions-heading" className="sr-only">
          Sessions
        </h3>
        <div className="flex items-center">
          <button
            ref={triggerRef}
            type="button"
            aria-label="Configure sessions"
            data-variant="invisible"
            data-size="small"
            data-testid="sidebar-session-configuration"
            data-sidebar-session-configuration=""
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className={GHOST_ICON_BUTTON_CLASS}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="flex items-center justify-center" aria-hidden="true">
              <ListFilterIcon size={16} />
            </span>
          </button>
          <button
            type="button"
            aria-label="New session"
            data-variant="invisible"
            data-size="small"
            data-testid="sidebar-new-session"
            aria-haspopup="menu"
            aria-expanded="false"
            className={GHOST_ICON_BUTTON_CLASS}
            onClick={() => navigate('/new')}
          >
            <span className="flex items-center justify-center" aria-hidden="true">
              <PlusIcon size={16} />
            </span>
          </button>
          {menuOpen ? (
            <div
              ref={menuRef}
              role="menu"
              className="absolute right-0 top-full z-50 mt-1 w-56 rounded-medium border border-default bg-default p-1 shadow-small"
            >
              <div className="flex items-center justify-between gap-4 px-2 py-1.5 text-body-small text-muted">
                <span>Group by</span>
                <span className="text-muted">{SESSION_VIEW_MODE_LABELS[viewMode]}</span>
              </div>
              {SESSION_VIEW_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  role="menuitemradio"
                  aria-checked={viewMode === mode}
                  className="flex w-full items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui leading-body-ui text-default hover:bg-control-transparent-hover"
                  onClick={() => {
                    sessionActions.setViewMode(mode);
                    setMenuOpen(false);
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{SESSION_VIEW_MODE_LABELS[mode]}</span>
                </button>
              ))}
              <hr className="mx-4 my-1 border-b border-muted" />
              <div className="flex items-center justify-between gap-4 px-2 py-1.5 text-body-small text-muted">
                <span>Sort by</span>
                <span className="text-muted">{SESSION_SORT_MODE_LABELS[sortMode]}</span>
              </div>
              {SESSION_SORT_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  role="menuitemradio"
                  aria-checked={sortMode === mode}
                  className="flex w-full items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui leading-body-ui text-default hover:bg-control-transparent-hover"
                  onClick={() => {
                    sessionActions.setSortMode(mode);
                    setMenuOpen(false);
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{SESSION_SORT_MODE_LABELS[mode]}</span>
                </button>
              ))}
              {hiddenWorkspaceIds.length > 0 ? (
                <>
                  <hr className="mx-4 my-1 border-b border-muted" />
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="sidebar-restore-hidden-workspaces"
                    className="flex w-full items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui leading-body-ui text-default hover:bg-control-transparent-hover"
                    onClick={() => {
                      workspaceMenuActions.restoreHiddenWorkspaces();
                      setMenuOpen(false);
                    }}
                  >
                    <span className="min-w-0 flex-1 truncate">Show hidden workspaces ({hiddenWorkspaceIds.length})</span>
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      <div className="px-2">
        <ul role="presentation" className="relative m-0 list-none p-0">
          <li role="presentation" className="group mt-4 block first:mt-0">
            <section aria-labelledby="sidebar-sessions-section-heading">
              <div data-sidebar-section-header="" className={cx(SECTION_HEADER_CLASS, 'pl-2 pr-1')}>
                <h4 id="sidebar-sessions-section-heading" className={SECTION_DISCLOSURE_TITLE_CLASS}>
                  <button
                    type="button"
                    aria-expanded={headerExpanded}
                    className={SECTION_DISCLOSURE_BUTTON_CLASS}
                    onClick={() => sidebarActions.setSessionsExpanded(!headerExpanded)}
                  >
                    <span className="truncate">Sessions</span>
                    <ChevronDownIcon size={12} className={SECTION_DISCLOSURE_CHEVRON_CLASS} />
                  </button>
                </h4>
                <span aria-hidden="true" className="block w-14 shrink-0" />
              </div>
              {headerExpanded ? (
                <ul
                  role="tree"
                  tabIndex={-1}
                  aria-labelledby="sidebar-sessions-section-heading"
                  data-sidebar-session-summary-hint-group="sidebar-sessions-section-heading"
                  className="m-0 list-none p-0"
                >
                  {folders.length === 0 ? (
                    <li
                      role="treeitem"
                      aria-level={1}
                      aria-disabled="true"
                      aria-posinset={1}
                      aria-setsize={1}
                      tabIndex={0}
                      data-roving-item="true"
                      className={TREE_EMPTY_ROW_CLASS}
                    >
                      {loaded ? (hasFilters ? NO_SESSIONS_FILTERED_TEXT : NO_SESSIONS_YET_TEXT) : null}
                    </li>
                  ) : (
                    folders.map((folder, folderIndex) => {
                      const containsActive = folder.rows.some((session) => session.id === currentSessionId);
                      const expanded =
                        folder.id === 'pinned' && expandedGroups[folder.id] === undefined
                          ? true
                          : expandedGroups[folder.id] ?? containsActive;
                      return (
                        <li
                          key={folder.id}
                          role="treeitem"
                          aria-level={1}
                          aria-expanded={expanded}
                          aria-label={`${folder.name}. workspace. Additional actions available, press tab to explore.`}
                          aria-posinset={folderIndex + 1}
                          aria-setsize={folders.length}
                          tabIndex={0}
                          data-roving-item="true"
                          data-roving-key={folder.id}
                          className={TREE_ITEM_CLASS}
                          onKeyDown={handleRowKeyDown(folder)}
                        >
                          <div
                            data-testid="repository-group-row"
                            data-repository={folder.id}
                            data-workspace-id={folder.workspaceId ?? undefined}
                            data-popup-open={contextMenu?.folderId === folder.id ? 'true' : undefined}
                            className={REPOSITORY_GROUP_ROW_CLASS}
                            onContextMenu={handleRowContextMenu(folder)}
                          >
                            <div
                              id={`sidebar-group-${folder.id}`}
                              className={REPOSITORY_GROUP_CONTENT_CLASS}
                              onClick={() => sidebarActions.setGroupExpanded(folder.id, !expanded)}
                            >
                              <span
                                data-leading-visual="true"
                                className="flex size-5 shrink-0 items-center justify-center text-muted"
                              >
                                <span
                                  data-testid="repository-group-icon"
                                  data-icon-variant="folder"
                                  className="items-center justify-center flex group-hover/repo-row:hidden group-has-[:focus-visible]/repo-row:hidden group-data-[roving-focused=true]/tree-item:hidden group-data-[popup-open]/repo-row:hidden"
                                >
                                  <FolderIcon size={16} className="text-muted" />
                                </span>
                                <span
                                  data-testid="repository-group-chevron"
                                  className="size-5 items-center justify-center text-muted hidden group-hover/repo-row:flex group-has-[:focus-visible]/repo-row:flex group-data-[roving-focused=true]/tree-item:flex group-data-[popup-open]/repo-row:!flex"
                                >
                                  <ChevronRightIcon
                                    size={16}
                                    className={cx('transition-[rotate] duration-100 ease-out', expanded && 'rotate-90')}
                                  />
                                </span>
                              </span>
                              <span className={REPOSITORY_GROUP_LABEL_MASK_CLASS}>{folder.name}</span>
                            </div>
                            <div className={REPOSITORY_GROUP_TRAILING_CLASS}>
                              <div data-testid="repository-group-actions" className={REPOSITORY_GROUP_ACTIONS_CLASS}>
                                <button
                                  type="button"
                                  data-testid="repository-group-new-workspace-action"
                                  data-workspace-id={folder.workspaceId ?? undefined}
                                  className={REPOSITORY_GROUP_ACTION_BUTTON_CLASS}
                                  aria-label={`New session in ${folder.name}`}
                                  tabIndex={-1}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    handleNewSessionInFolder(folder);
                                  }}
                                >
                                  <PlusIcon size={16} />
                                </button>
                              </div>
                            </div>
                          </div>
                          {expanded && folder.rows.length > 0 ? (
                            <ul
                              data-open=""
                              id={`repository-group-children-${folder.id}`}
                              role="group"
                              data-testid={`repository-group-children-${folder.id}`}
                              data-sidebar-session-summary-hint-group={folder.id}
                              className="relative m-0 list-none p-0"
                            >
                              <li
                                role="presentation"
                                aria-hidden="true"
                                data-testid={`repository-group-children-line-${folder.id}`}
                                className="pointer-events-none absolute bottom-0 left-4 top-0 w-px rounded-full bg-[var(--border-color-default)] opacity-80"
                              />
                              {folder.rows.map((session, index) => (
                                <SessionRow
                                  key={session.id}
                                  session={session}
                                  isActive={currentSessionId === session.id}
                                  depth={1}
                                  onSelect={handleSelectSession}
                                  onArchive={handleArchiveSession}
                                  onDelete={handleDeleteSession}
                                  treeLevel={2}
                                  treePosInSet={index + 1}
                                  treeSetSize={folder.rows.length}
                                />
                              ))}
                            </ul>
                          ) : null}
                        </li>
                      );
                    })
                  )}
                </ul>
              ) : null}
            </section>
          </li>
        </ul>
      </div>
      {contextMenu && contextTarget ? (
        <WorkspaceContextMenu
          target={contextTarget}
          position={contextMenu.position}
          onClose={() => setContextMenu(null)}
          onNewSession={
            contextFolder
              ? () => handleNewSessionInFolder(contextFolder)
              : undefined
          }
          onMoveUp={contextFolder ? () => handleMoveUp(contextFolder.id) : undefined}
          canMoveUp={
            contextFolder
              ? movableFolderIds.indexOf(contextFolder.id) > 0
              : false
          }
        />
      ) : null}
    </div>
  );
}

export default SessionWorkspaceTree;
