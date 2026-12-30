import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  WORKSPACE_DELETE_NOTE,
  buildWorkspaceDeleteConfirmation,
  type WorkspaceSummary,
} from '@shared/domain/workspaces';
import { ConfirmDialog } from '@/components/ui';
import { cx } from '@/lib/utils';
import { createStore, useStore } from '@/lib/store';
import { getFileManagerLabel, openExternalUrl, revealItemInFileManager, writeClipboardText } from '@/lib/native';
import { showToast } from '@/stores/notificationStore';
import { deleteWorkspace, openLocalWorkspace, workspaceStore } from '@/stores/workspaceStore';
import { pickLocalFolder } from '@/features/workspacePicker/api';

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
  /** Owning workspace records for this group; used for the remove confirmation and deletion. */
  workspaces?: WorkspaceSummary[];
}

export function removalLabel(target: Pick<WorkspaceContextMenuTarget, 'kind'>): string {
  return target.kind === 'repository' ? 'Remove repository' : 'Remove workspace';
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

function NewSessionIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </svg>
  );
}

function CreateFromIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
      <path d="M20 3v4" />
      <path d="M22 5h-4" />
    </svg>
  );
}

function ShowInIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function HideIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
      <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
      <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
      <path d="m2 2 20 20" />
    </svg>
  );
}

function CustomizeIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <line x1="21" x2="14" y1="4" y2="4" />
      <line x1="10" x2="3" y1="4" y2="4" />
      <line x1="21" x2="12" y1="12" y2="12" />
      <line x1="8" x2="3" y1="12" y2="12" />
      <line x1="21" x2="16" y1="20" y2="20" />
      <line x1="12" x2="3" y1="20" y2="20" />
      <line x1="14" x2="14" y1="2" y2="6" />
      <line x1="8" x2="8" y1="10" y2="14" />
      <line x1="16" x2="16" y1="18" y2="22" />
    </svg>
  );
}

function ArrowUpIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="m5 12 7-7 7 7" />
      <path d="M12 19V5" />
    </svg>
  );
}

function ManageSessionsIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 6h16" />
      <path d="M7 12h10" />
      <path d="M10 18h4" />
    </svg>
  );
}

function RemoveIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

function MenuSeparator() {
  return <div role="separator" className="mx-2 my-1 h-px bg-(--border-color-subtle)" />;
}

function SubmenuChevron({ side }: { side: 'right' | 'left' }) {
  return (
    <span aria-hidden="true" className={cx('flex shrink-0 text-muted', side === 'left' && 'rotate-180')}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={14}
        height={14}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="m9 18 6-6-6-6" />
      </svg>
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
  const [confirming, setConfirming] = useState(false);
  const fileManagerLabel = getFileManagerLabel();
  const githubUrl = githubRepositoryUrl(target.repositoryFullName);
  const workspacePath = target.path && target.path.trim().length > 0 ? target.path.trim() : null;
  const canHide = target.kind !== 'group';
  const removeLabel = removalLabel(target);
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
    if (confirming) return;
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) return;
      onClose();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [onClose, confirming]);

  useEffect(() => {
    if (confirming) return;
    const first = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)');
    first?.focus({ preventScroll: true });
  }, [confirming]);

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
  // otherwise. Files on disk are never touched, and sessions are kept and detached (see R18-20).
  const removeGroup = async () => {
    const workspaceIds = target.workspaceIds;
    if (workspaceIds.length === 0) return;
    for (const workspaceId of workspaceIds) {
      const ok = await deleteWorkspace(workspaceId);
      if (!ok) {
        showToast({
          title: `Couldn't remove ${target.label}`,
          description: workspaceStore.getState().error ?? 'Could not remove the workspace.',
          type: 'error',
        });
        return;
      }
    }
    workspaceMenuActions.hideWorkspace(target.folderId);
    showToast({
      title: target.kind === 'repository' ? `Removed ${target.label}` : `Removed workspace ${target.label}`,
      description: WORKSPACE_DELETE_NOTE,
      type: 'success',
    });
    const removedPath = workspaceIds.some((id) => location.pathname.startsWith(`/workspaces/${encodeURIComponent(id)}`));
    if (removedPath) navigate('/workspaces');
  };

  const requestRemoval = () => {
    if (removeDisabled) return;
    setConfirming(true);
  };

  const confirmRemoval = () => {
    onClose();
    void removeGroup();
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
        <NewSessionIcon />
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
        <CreateFromIcon />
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
        <ShowInIcon />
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
        <NewSessionIcon />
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
        <CreateFromIcon />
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
        <ShowInIcon />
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
        <GitHubIcon />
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
        <GearIcon />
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
        <CustomizeIcon />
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
        <ManageSessionsIcon />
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
      onClick={requestRemoval}
    >
      <MenuIcon danger>
        <RemoveIcon />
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

  const removalConfirmation = buildWorkspaceDeleteConfirmation({
    name: target.label,
    displayPath: target.path ?? target.label,
    path: target.path ?? undefined,
    sessionCount: target.workspaces?.reduce((count, workspace) => count + (workspace.sessionCount ?? 0), 0),
  });

  if (confirming) {
    return (
      <ConfirmDialog
        open
        onOpenChange={(open) => {
          if (!open) setConfirming(false);
        }}
        title={removalConfirmation.title}
        confirmLabel={removalConfirmation.actionLabel}
        cancelLabel="Cancel"
        destructive={removalConfirmation.danger}
        onConfirm={confirmRemoval}
      >
        <p className="text-body-ui leading-body-ui text-default">{removalConfirmation.body}</p>
      </ConfirmDialog>
    );
  }

  if (typeof document === 'undefined') return menu;
  return createPortal(menu, document.body);
}

export default WorkspaceContextMenu;
