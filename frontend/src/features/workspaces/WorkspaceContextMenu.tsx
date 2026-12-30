import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { cx } from '@/lib/utils';
import { createStore, useStore } from '@/lib/store';
import { getFileManagerLabel, openExternalUrl, revealItemInFileManager, writeClipboardText } from '@/lib/native';
import { showToast } from '@/stores/notificationStore';
import { deleteWorkspace, openLocalWorkspace, workspaceStore } from '@/stores/workspaceStore';
import { pickLocalFolder } from '@/features/workspacePicker/api';
import {
  ChevronRightIcon,
  FolderIcon,
  ListFilterIcon,
  PlusIcon,
  SettingsIcon,
  SlidersIcon,
  SparklesIcon,
} from '@/shell/icons';
import { WorkspaceIcon } from './WorkspaceIcon';

export const WORKSPACE_HIDDEN_STORAGE_KEY = 'copilot:sidebar:hidden-workspaces';
export const WORKSPACE_ORDER_STORAGE_KEY = 'copilot:sidebar:workspace-order';
const SETTINGS_ACTIVE_TAB_STORAGE_KEY = 'copilot:settings:active-tab';

export interface WorkspaceMenuState {
  hiddenIds: string[];
  order: string[];
}

function readStoredStringArray(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    // Restricted webviews can deny storage; the in-memory state still applies.
  }
  return [];
}

function writeStoredStringArray(key: string, value: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Persistence is best effort; hidden state stays for the current session.
  }
}

export const workspaceMenuStore = createStore<WorkspaceMenuState>(
  {
    hiddenIds: readStoredStringArray(WORKSPACE_HIDDEN_STORAGE_KEY),
    order: readStoredStringArray(WORKSPACE_ORDER_STORAGE_KEY),
  },
  'workspaceMenuStore',
);

export const workspaceMenuActions = {
  hideWorkspace(folderId: string): void {
    const state = workspaceMenuStore.getState();
    if (state.hiddenIds.includes(folderId)) return;
    const hiddenIds = [...state.hiddenIds, folderId];
    writeStoredStringArray(WORKSPACE_HIDDEN_STORAGE_KEY, hiddenIds);
    workspaceMenuStore.setState({ hiddenIds });
  },
  showWorkspace(folderId: string): void {
    const state = workspaceMenuStore.getState();
    if (!state.hiddenIds.includes(folderId)) return;
    const hiddenIds = state.hiddenIds.filter((id) => id !== folderId);
    writeStoredStringArray(WORKSPACE_HIDDEN_STORAGE_KEY, hiddenIds);
    workspaceMenuStore.setState({ hiddenIds });
  },
  restoreHiddenWorkspaces(): void {
    writeStoredStringArray(WORKSPACE_HIDDEN_STORAGE_KEY, []);
    workspaceMenuStore.setState({ hiddenIds: [] });
  },
  setOrder(order: string[]): void {
    writeStoredStringArray(WORKSPACE_ORDER_STORAGE_KEY, order);
    workspaceMenuStore.setState({ order });
  },
};

export function useHiddenWorkspaceIds(): string[] {
  return useStore(workspaceMenuStore, (state) => state.hiddenIds);
}

export function useWorkspaceOrderOverride(): string[] {
  return useStore(workspaceMenuStore, (state) => state.order);
}

export function applyHiddenWorkspaces<T extends { id: string }>(folders: T[], hiddenIds: string[]): T[] {
  if (hiddenIds.length === 0) return folders;
  const hidden = new Set(hiddenIds);
  return folders.filter((folder) => !hidden.has(folder.id));
}

export function applyWorkspaceOrder<T extends { id: string }>(folders: T[], order: string[]): T[] {
  if (order.length === 0) return folders;
  const pinned = folders.filter((folder) => folder.id === 'pinned');
  const rest = folders.filter((folder) => folder.id !== 'pinned');
  const rank = new Map(order.map((id, index) => [id, index]));
  const known = rest
    .filter((folder) => rank.has(folder.id))
    .sort((left, right) => (rank.get(left.id) as number) - (rank.get(right.id) as number));
  const unknown = rest.filter((folder) => !rank.has(folder.id));
  return [...pinned, ...known, ...unknown];
}

export function moveItemUp(ids: string[], targetId: string): string[] | null {
  const index = ids.indexOf(targetId);
  if (index <= 0) return null;
  const next = ids.slice();
  [next[index - 1], next[index]] = [next[index], next[index - 1]];
  return next;
}

export function parseRepositoryFullName(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const fromUrl = /github\.com[/:]([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/.exec(trimmed);
  if (fromUrl) return `${fromUrl[1]}/${fromUrl[2].replace(/\.git$/, '')}`;
  const direct = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(trimmed);
  if (direct) return `${direct[1]}/${direct[2].replace(/\.git$/, '')}`;
  return null;
}

export function githubRepositoryUrl(fullName: string | null | undefined): string | null {
  const normalized = parseRepositoryFullName(fullName);
  return normalized ? `https://github.com/${normalized}` : null;
}

export interface WorkspaceContextMenuTarget {
  folderId: string;
  label: string;
  kind: 'workspace' | 'repository' | 'folder' | 'group';
  workspaceId: string | null;
  workspaceIds: string[];
  repositoryId: string | null;
  repositoryFullName: string | null;
  path: string | null;
}

export interface WorkspaceContextMenuProps {
  target: WorkspaceContextMenuTarget;
  position: { x: number; y: number };
  onClose: () => void;
  onNewSession?: () => void;
  onMoveUp?: () => void;
  canMoveUp?: boolean;
}

const MENU_ITEM_CLASS =
  'rounded-medium flex min-h-7 w-full cursor-default items-center gap-2 px-2 py-1 text-left text-body-ui text-default outline-none select-none hover:bg-control-transparent-hover focus-visible:bg-control-transparent-hover disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent';
const SUBMENU_TRIGGER_CLASS = cx(MENU_ITEM_CLASS, 'justify-between');
const SUBMENU_PANEL_CLASS =
  'absolute top-0 z-context-menu w-fit min-w-[200px] max-w-[280px] rounded-large surface-floating bg-clip-padding px-1 py-1 shadow-[var(--shadow-floating-border-medium)] outline-none';
const SUBMENU_WIDTH_ESTIMATE = 220;

type SubmenuKey = 'create-from';

interface SubmenuState {
  key: SubmenuKey;
  side: 'right' | 'left';
}

function MenuIcon({ children, danger }: { children: ReactNode; danger?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx('flex size-4 shrink-0 items-center justify-center', danger ? 'text-danger' : 'text-muted')}
    >
      {children}
    </span>
  );
}

function StrokeIcon({ size = 16, className, children }: { size?: number; className?: string; children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

function HideIcon() {
  return (
    <StrokeIcon>
      <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
      <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
      <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
      <path d="m2 2 20 20" />
    </StrokeIcon>
  );
}

function ArrowUpIcon() {
  return (
    <StrokeIcon>
      <path d="m5 12 7-7 7 7" />
      <path d="M12 19V5" />
    </StrokeIcon>
  );
}

function MenuSeparator() {
  return <div role="separator" className="mx-2 my-1 h-px bg-(--border-color-subtle)" />;
}

function SubmenuChevron({ side }: { side: 'right' | 'left' }) {
  return (
    <span aria-hidden="true" className={cx('flex shrink-0 text-muted', side === 'left' && 'rotate-180')}>
      <ChevronRightIcon size={14} />
    </span>
  );
}

function menuItemsFor(menu: HTMLElement): HTMLButtonElement[] {
  return Array.from(menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')).filter(
    (item) => item.closest('[role="menu"]') === menu && !item.disabled,
  );
}

export function WorkspaceContextMenu({
  target,
  position,
  onClose,
  onNewSession,
  onMoveUp,
  canMoveUp = false,
}: WorkspaceContextMenuProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const menuRef = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(position);
  const [submenu, setSubmenu] = useState<SubmenuState | null>(null);
  const fileManagerLabel = getFileManagerLabel();
  const githubUrl = githubRepositoryUrl(target.repositoryFullName);
  const workspacePath = target.path && target.path.trim().length > 0 ? target.path.trim() : null;
  const canHide = target.kind !== 'group';
  const removeLabel = target.kind === 'repository' ? 'Remove repository' : 'Remove workspace';
  const removeDisabled = target.workspaceIds.length === 0;

  useLayoutEffect(() => {
    const element = menuRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const maxX = Math.max(8, window.innerWidth - rect.width - 8);
    const maxY = Math.max(8, window.innerHeight - rect.height - 8);
    const next = { x: Math.min(Math.max(8, position.x), maxX), y: Math.min(Math.max(8, position.y), maxY) };
    setOffset((current) => (current.x === next.x && current.y === next.y ? current : next));
  }, [position.x, position.y]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) return;
      onClose();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [onClose]);

  useEffect(() => {
    const first = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)');
    first?.focus({ preventScroll: true });
  }, []);

  const run = (action: () => void) => {
    onClose();
    action();
  };

  const openSubmenu = (key: SubmenuKey, trigger: HTMLElement) => {
    const rect = trigger.getBoundingClientRect();
    const side: 'right' | 'left' = rect.right + SUBMENU_WIDTH_ESTIMATE > window.innerWidth ? 'left' : 'right';
    setSubmenu({ key, side });
  };

  const focusSubmenuFirst = (key: SubmenuKey) => {
    window.requestAnimationFrame(() => {
      const submenuEl = menuRef.current?.querySelector<HTMLElement>(`[data-workspace-submenu="${key}"]`);
      const first = submenuEl ? menuItemsFor(submenuEl)[0] : undefined;
      first?.focus({ preventScroll: true });
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const node = event.target instanceof HTMLElement ? event.target : null;
    if (!node) return;
    const menu = node.closest<HTMLElement>('[role="menu"]');
    if (!menu) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      if (submenu) {
        const trigger = menuRef.current?.querySelector<HTMLButtonElement>(`[data-workspace-submenu-trigger="${submenu.key}"]`);
        setSubmenu(null);
        trigger?.focus({ preventScroll: true });
      } else {
        onClose();
      }
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const items = menuItemsFor(menu);
      if (items.length === 0) return;
      const index = items.indexOf(node as HTMLButtonElement);
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const nextIndex = index === -1 ? (delta === 1 ? 0 : items.length - 1) : (index + delta + items.length) % items.length;
      items[nextIndex]?.focus();
      return;
    }

    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const items = menuItemsFor(menu);
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
      return;
    }

    if (event.key === 'ArrowRight') {
      const trigger = node.closest<HTMLButtonElement>('[data-workspace-submenu-trigger]');
      if (!trigger) return;
      event.preventDefault();
      const key = trigger.dataset.workspaceSubmenuTrigger as SubmenuKey;
      openSubmenu(key, trigger);
      focusSubmenuFirst(key);
      return;
    }

    if (event.key === 'ArrowLeft') {
      if (!submenu) return;
      event.preventDefault();
      const trigger = menuRef.current?.querySelector<HTMLButtonElement>(`[data-workspace-submenu-trigger="${submenu.key}"]`);
      setSubmenu(null);
      trigger?.focus({ preventScroll: true });
      return;
    }

    if ((event.key === 'Enter' || event.key === ' ') && node.matches('[data-workspace-submenu-trigger]')) {
      event.preventDefault();
      const key = node.dataset.workspaceSubmenuTrigger as SubmenuKey;
      openSubmenu(key, node);
      focusSubmenuFirst(key);
    }
  };

  const onTriggerHover = (key: SubmenuKey) => (event: MouseEvent<HTMLButtonElement>) => {
    if (submenu?.key === key) return;
    openSubmenu(key, event.currentTarget);
  };

  const startNewSession = () => {
    if (onNewSession) {
      onNewSession();
      return;
    }
    if (target.workspaceId) navigate(`/new?workspace=${encodeURIComponent(target.workspaceId)}`);
    else navigate('/new');
  };

  const revealWorkspace = async () => {
    if (!workspacePath) return;
    const revealed = await revealItemInFileManager(workspacePath).catch(() => false);
    if (revealed) return;
    const copied = await writeClipboardText(workspacePath).catch(() => false);
    if (copied) {
      showToast({
        title: 'Path copied',
        description: `The desktop file manager is unavailable; the workspace path is on your clipboard.`,
        type: 'success',
      });
    } else {
      showToast({
        title: `Couldn't show the workspace in ${fileManagerLabel}`,
        description: 'The desktop app is required to reveal local folders.',
        type: 'error',
      });
    }
  };

  const openOnGitHub = async () => {
    if (!githubUrl) return;
    try {
      await openExternalUrl(githubUrl);
    } catch (error) {
      showToast({
        title: "Couldn't open the repository on GitHub",
        description: error instanceof Error ? error.message : String(error),
        type: 'error',
      });
    }
  };

  const openWorkspaceSettings = () => {
    if (target.workspaceId) navigate(`/workspaces/${encodeURIComponent(target.workspaceId)}`);
    else navigate('/settings');
  };

  const openManageSessions = () => {
    try {
      window.localStorage.setItem(SETTINGS_ACTIVE_TAB_STORAGE_KEY, 'sessions');
    } catch {
      // The settings page falls back to its stored tab when storage is blocked.
    }
    navigate('/settings');
  };

  // The backend maps workspaces.delete and delete_workspace to one handler that only drops the record, so the
  // menu exposes a single removal per target: "Remove repository" for repository-backed groups, "Remove workspace"
  // otherwise. Files on disk are never touched.
  const removeGroup = async () => {
    const ids = target.workspaceIds;
    if (ids.length === 0) return;
    let failure: string | null = null;
    for (const workspaceId of ids) {
      const ok = await deleteWorkspace(workspaceId);
      if (!ok) {
        failure = workspaceStore.getState().error ?? 'Could not remove the workspace.';
        break;
      }
    }
    if (failure) {
      showToast({ title: `Couldn't remove ${target.label}`, description: failure, type: 'error' });
      return;
    }
    workspaceMenuActions.hideWorkspace(target.folderId);
    showToast({
      title: target.kind === 'repository' ? `Removed ${target.label}` : `Removed workspace ${target.label}`,
      description: 'Files on disk were not changed.',
      type: 'success',
    });
    const removedPath = ids.some((id) => location.pathname.startsWith(`/workspaces/${encodeURIComponent(id)}`));
    if (removedPath) navigate('/workspaces');
  };

  const createWorkspaceFromFolder = async () => {
    try {
      const picked = await pickLocalFolder();
      if (picked.cancelled || !picked.path) return;
      const workspace = await openLocalWorkspace(picked.path);
      if (!workspace) {
        showToast({
          title: "Couldn't add the workspace",
          description: workspaceStore.getState().error ?? picked.path,
          type: 'error',
        });
        return;
      }
      navigate(`/workspaces/${encodeURIComponent(workspace.id)}`);
    } catch (error) {
      showToast({
        title: "Couldn't add the workspace",
        description: error instanceof Error ? error.message : String(error),
        type: 'error',
      });
    }
  };

  const createFromItems: JSX.Element[] = [
    <button
      key="create-session"
      type="button"
      role="menuitem"
      data-testid="workspace-context-menu-create-session"
      className={MENU_ITEM_CLASS}
      onClick={() => run(startNewSession)}
    >
      <MenuIcon>
        <PlusIcon size={16} />
      </MenuIcon>
      <span className="min-w-0 flex-1 truncate">New session</span>
    </button>,
    <button
      key="create-session-anywhere"
      type="button"
      role="menuitem"
      data-testid="workspace-context-menu-create-session-anywhere"
      className={MENU_ITEM_CLASS}
      onClick={() => run(() => navigate('/new'))}
    >
      <MenuIcon>
        <SparklesIcon size={16} />
      </MenuIcon>
      <span className="min-w-0 flex-1 truncate">New session in another workspace…</span>
    </button>,
    <button
      key="create-workspace"
      type="button"
      role="menuitem"
      data-testid="workspace-context-menu-create-workspace"
      className={MENU_ITEM_CLASS}
      onClick={() => run(() => void createWorkspaceFromFolder())}
    >
      <MenuIcon>
        <FolderIcon size={16} />
      </MenuIcon>
      <span className="min-w-0 flex-1 truncate">New workspace…</span>
    </button>,
  ];

  const createFromOpen = submenu?.key === 'create-from';
  const createFromSide = submenu?.side ?? 'right';

  const items: JSX.Element[] = [];

  items.push(
    <button
      key="new-session"
      type="button"
      role="menuitem"
      data-testid="workspace-context-menu-new-session"
      className={MENU_ITEM_CLASS}
      onClick={() => run(startNewSession)}
    >
      <MenuIcon>
        <PlusIcon size={16} />
      </MenuIcon>
      <span className="min-w-0 flex-1 truncate">New session</span>
    </button>,
  );

  items.push(
    <div key="create-from" role="none" className="relative">
      <button
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={createFromOpen}
        data-testid="workspace-context-menu-create-from"
        data-workspace-submenu-trigger="create-from"
        className={SUBMENU_TRIGGER_CLASS}
        onMouseEnter={onTriggerHover('create-from')}
        onClick={(event) => {
          openSubmenu('create-from', event.currentTarget);
          focusSubmenuFirst('create-from');
        }}
      >
        <MenuIcon>
          <SparklesIcon size={16} />
        </MenuIcon>
        <span className="min-w-0 flex-1 truncate">Create from…</span>
        <SubmenuChevron side={createFromSide} />
      </button>
      {createFromOpen ? (
        <div
          role="menu"
          aria-label="Create from"
          data-testid="workspace-context-menu-submenu"
          data-workspace-submenu="create-from"
          className={cx(SUBMENU_PANEL_CLASS, createFromSide === 'left' ? 'right-full mr-1' : 'left-full ml-1')}
        >
          {createFromItems}
        </div>
      ) : null}
    </div>,
  );

  items.push(
    <button
      key="show-in-file-manager"
      type="button"
      role="menuitem"
      data-testid="workspace-context-menu-show-in-file-manager"
      disabled={!workspacePath}
      title={workspacePath ?? undefined}
      className={MENU_ITEM_CLASS}
      onMouseEnter={() => submenu && setSubmenu(null)}
      onClick={() => {
        if (!workspacePath) return;
        run(() => void revealWorkspace());
      }}
    >
      <MenuIcon>
        <FolderIcon size={16} />
      </MenuIcon>
      <span className="min-w-0 flex-1 truncate">Show in {fileManagerLabel}</span>
    </button>,
  );

  items.push(
    <button
      key="open-on-github"
      type="button"
      role="menuitem"
      data-testid="workspace-context-menu-open-on-github"
      disabled={!githubUrl}
      title={githubUrl ?? undefined}
      className={MENU_ITEM_CLASS}
      onMouseEnter={() => submenu && setSubmenu(null)}
      onClick={() => {
        if (!githubUrl) return;
        run(() => void openOnGitHub());
      }}
    >
      <MenuIcon>
        <WorkspaceIcon name="repo" size={16} />
      </MenuIcon>
      <span className="min-w-0 flex-1 truncate">Open on GitHub</span>
    </button>,
  );

  items.push(
    <button
      key="settings"
      type="button"
      role="menuitem"
      data-testid="workspace-context-menu-settings"
      className={MENU_ITEM_CLASS}
      onClick={() => run(openWorkspaceSettings)}
    >
      <MenuIcon>
        <SettingsIcon size={16} />
      </MenuIcon>
      <span className="min-w-0 flex-1 truncate">Settings</span>
    </button>,
  );

  items.push(
    <button
      key="hide"
      type="button"
      role="menuitem"
      data-testid="workspace-context-menu-hide"
      disabled={!canHide}
      className={MENU_ITEM_CLASS}
      onClick={() => {
        if (!canHide) return;
        run(() => {
          workspaceMenuActions.hideWorkspace(target.folderId);
          showToast({
            title: `${target.label} hidden`,
            description: 'Restore it from the sessions menu: Show hidden workspaces.',
            type: 'default',
            action: { label: 'Undo', onClick: () => workspaceMenuActions.showWorkspace(target.folderId) },
          });
        });
      }}
    >
      <MenuIcon>
        <HideIcon />
      </MenuIcon>
      <span className="min-w-0 flex-1 truncate">Hide</span>
    </button>,
  );

  items.push(<MenuSeparator key="separator-customize" />);

  items.push(
    <button
      key="customize"
      type="button"
      role="menuitem"
      data-testid="workspace-context-menu-customize"
      className={MENU_ITEM_CLASS}
      onClick={() => run(() => navigate('/extensions'))}
    >
      <MenuIcon>
        <SlidersIcon size={16} />
      </MenuIcon>
      <span className="min-w-0 flex-1 truncate">Customize…</span>
    </button>,
  );

  items.push(
    <button
      key="move-up"
      type="button"
      role="menuitem"
      data-testid="workspace-context-menu-move-up"
      disabled={!canMoveUp || !onMoveUp}
      className={MENU_ITEM_CLASS}
      onClick={() => {
        if (!onMoveUp || !canMoveUp) return;
        run(onMoveUp);
      }}
    >
      <MenuIcon>
        <ArrowUpIcon />
      </MenuIcon>
      <span className="min-w-0 flex-1 truncate">Move up</span>
    </button>,
  );

  items.push(<MenuSeparator key="separator-manage" />);

  items.push(
    <button
      key="manage-sessions"
      type="button"
      role="menuitem"
      data-testid="workspace-context-menu-manage-sessions"
      className={MENU_ITEM_CLASS}
      onClick={() => run(openManageSessions)}
    >
      <MenuIcon>
        <ListFilterIcon size={16} />
      </MenuIcon>
      <span className="min-w-0 flex-1 truncate">Manage sessions</span>
    </button>,
  );

  items.push(
    <button
      key="remove"
      type="button"
      role="menuitem"
      data-testid="workspace-context-menu-remove"
      disabled={removeDisabled}
      title={removeDisabled ? 'No workspace is attached to this group.' : undefined}
      className={cx(MENU_ITEM_CLASS, 'text-danger hover:bg-danger-muted')}
      onClick={() => {
        if (removeDisabled) return;
        run(() => void removeGroup());
      }}
    >
      <MenuIcon danger>
        <WorkspaceIcon name="trash" size={16} />
      </MenuIcon>
      <span className="min-w-0 flex-1 truncate">{removeLabel}</span>
    </button>,
  );

  const menu = (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`${target.label}, workspace options`}
      data-testid="workspace-context-menu"
      data-workspace-context-menu=""
      className="fixed z-context-menu w-fit min-w-[220px] max-w-[320px] rounded-large surface-floating bg-clip-padding px-1 py-2 text-body-ui shadow-[var(--shadow-floating-border-medium)] outline-none"
      style={{ left: offset.x, top: offset.y }}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={handleKeyDown}
    >
      {items}
    </div>
  );

  if (typeof document === 'undefined') return menu;
  return createPortal(menu, document.body);
}

export default WorkspaceContextMenu;
