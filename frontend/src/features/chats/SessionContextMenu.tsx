import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type KeyboardEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import type { SessionRecord } from '@shared/domain/sessions';
import { cx } from '@/lib/utils';
import { getFileManagerLabel, openExternalUrl, writeClipboardText } from '@/lib/native';
import { getSessionDisplayStatus } from './sessionPresentation';
import { sessionActions, sessionStore, type SessionRecordState } from '@/stores/sessionStore';
import { swarmActions, swarmStore } from '@/stores/swarmStore';
import { showToast } from '@/stores/notificationStore';
import type { ChatMessage } from './chatEvents';
import { ChevronRightIcon } from '@/features/conversation/icons';
import { createGist } from '@/features/gists/gistsApi';
import { gistWebUrl } from '@/features/gists/gistsModel';
import {
  AppWindowIcon,
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowRightIcon,
  BellDotIcon,
  BellIcon,
  CopyIcon,
  FolderIcon,
  FolderOpenIcon,
  GlobeIcon,
  HashIcon,
  LinkIcon,
  OpenInIcon,
  PencilIcon,
  PinIcon,
  PlusIcon,
  PullRequestIcon,
  TrashIcon,
  TypeIcon,
  UploadIcon,
  type ChatMenuIconProps,
} from './icons';

interface DesktopPathBridge {
  revealItem?: (path: string) => Promise<boolean | void> | boolean | void;
  openPath?: (path: string) => Promise<{ ok?: boolean; error?: string } | void> | { ok?: boolean; error?: string } | void;
}

function desktopPathBridge(): DesktopPathBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as Window & { copilotDesktop?: DesktopPathBridge }).copilotDesktop ?? null;
}

export const SWARM_OPEN_EVENT = 'copilot:swarm-open';

type SwarmSessionFields = SessionRecord & { swarmAgentId?: string; swarmId?: string };

export interface SwarmSessionTarget {
  swarmId: string;
  agentId: string | null;
}

export function resolveSwarmTargetForSession(session: SessionRecord): SwarmSessionTarget | null {
  const fields = session as SwarmSessionFields;
  const agents = Object.values(swarmStore.getState().agents);
  const agent =
    (fields.swarmAgentId ? swarmStore.getState().agents[fields.swarmAgentId] : undefined) ??
    agents.find((entry) => entry.sessionId === session.id);
  if (agent) return { swarmId: agent.swarmId || fields.swarmId || '', agentId: agent.id };
  const swarms = Object.values(swarmStore.getState().swarms);
  const swarm =
    (fields.swarmId ? swarmStore.getState().swarms[fields.swarmId] : undefined) ??
    swarms.find((entry) => entry.rootSessionId === session.id);
  if (!swarm) {
    if (fields.swarmId) return { swarmId: fields.swarmId, agentId: fields.swarmAgentId ?? null };
    return null;
  }
  const rootAgent = agents.find((entry) => entry.swarmId === swarm.id && entry.sessionId === session.id && entry.parentAgentId === null);
  return { swarmId: swarm.id, agentId: rootAgent?.id ?? null };
}

function dispatchSwarmOpen(detail: { swarmId: string; agentId: string | null; sessionId: string }) {
  swarmActions.selectAgent(detail.swarmId, detail.agentId);
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  const CustomEventCtor = (window as Window & { CustomEvent?: typeof CustomEvent }).CustomEvent;
  if (!CustomEventCtor) return;
  window.dispatchEvent(new CustomEventCtor(SWARM_OPEN_EVENT, { detail }));
}

export interface SessionContextMenuProps {
  session: SessionRecord;
  position: { x: number; y: number };
  onClose: () => void;
  onSelect?: (sessionId: string) => void;
  onArchive?: (sessionId: string) => void;
  onDelete?: (sessionId: string) => void;
  onArchiveAllChats?: () => void;
}

type SubmenuKey = 'copy' | 'open-in';

interface SubmenuState {
  key: SubmenuKey;
  side: 'right' | 'left';
}

const MENU_ITEM_CLASS =
  'rounded-medium flex min-h-7 w-full cursor-default items-center gap-2 px-2 py-1 text-left text-body-ui text-default outline-none select-none hover:bg-control-transparent-hover focus-visible:bg-control-transparent-hover disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent';
const SUBMENU_TRIGGER_CLASS = cx(MENU_ITEM_CLASS, 'justify-between');
const SUBMENU_PANEL_CLASS =
  'absolute top-0 z-context-menu w-fit min-w-[180px] max-w-[280px] rounded-large surface-floating bg-clip-padding px-1 py-1 shadow-[var(--shadow-floating-border-medium)] outline-none';
const SUBMENU_WIDTH_ESTIMATE = 200;

const MENU_ITEM_ICON_CLASS = 'flex size-4 shrink-0 items-center justify-center text-current';

function SwarmIcon({ size = 16 }: ChatMenuIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="3.25" r="1.75" />
      <circle cx="3.25" cy="12" r="1.75" />
      <circle cx="12.75" cy="12" r="1.75" />
      <path d="M7 4.6 4 10.4M9 4.6l3 5.8M5 12h6" />
    </svg>
  );
}

function MenuIcon({ icon: Icon }: { icon: ComponentType<ChatMenuIconProps> }) {
  return (
    <span aria-hidden="true" data-session-menu-icon="" className={MENU_ITEM_ICON_CLASS}>
      <Icon size={16} />
    </span>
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

function sessionWorkspacePath(session: SessionRecord): string | null {
  const workspace = (session as SessionRecordState).workspace;
  const candidates = [workspace?.path, session.workspacePath];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) return candidate.trim();
  }
  return null;
}

function sessionAppUrl(sessionId: string): string | null {
  if (typeof window === 'undefined' || !window.location?.origin) return null;
  if (!/^https?:\/\//i.test(window.location.origin)) return null;
  return `${window.location.origin}/chats/${encodeURIComponent(sessionId)}`;
}

function slugifyTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'session';
}

export function buildSessionTranscript(session: SessionRecord, messages: ChatMessage[]): string {
  const title = session.title?.trim() || 'New session';
  const lines = [`# ${title}`, ''];
  for (const message of messages) {
    const content = typeof message.content === 'string' ? message.content.trim() : '';
    if (!content) continue;
    lines.push(`## ${message.role}`, '', content, '');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

async function revealInFileManager(path: string): Promise<void> {
  const bridge = desktopPathBridge();
  if (bridge?.revealItem) {
    try {
      const result = await bridge.revealItem(path);
      if (result !== false) return;
    } catch (error) {
      showToast({ title: `Couldn't show the session in ${getFileManagerLabel()}`, description: error instanceof Error ? error.message : String(error), type: 'error' });
      return;
    }
  }
  const copied = await writeClipboardText(path).catch(() => false);
  if (copied) {
    showToast({ title: 'Path copied', description: 'The desktop file manager is unavailable; the workspace path is on your clipboard.', type: 'success' });
  } else {
    showToast({ title: `Couldn't show the session in ${getFileManagerLabel()}`, description: 'The desktop app is required to reveal local folders.', type: 'error' });
  }
}

async function openPathInFileManagerApp(path: string): Promise<void> {
  const bridge = desktopPathBridge();
  if (!bridge?.openPath) {
    const copied = await writeClipboardText(path).catch(() => false);
    if (copied) {
      showToast({ title: 'Path copied', description: 'The desktop app is required to open folders; the path is on your clipboard.', type: 'success' });
    } else {
      showToast({ title: "Couldn't open the folder", description: 'The desktop app is required to open local folders.', type: 'error' });
    }
    return;
  }
  try {
    const result = await bridge.openPath(path);
    if (result && typeof result === 'object' && result.ok === false) {
      showToast({ title: "Couldn't open the folder", description: result.error ?? path, type: 'error' });
    }
  } catch (error) {
    showToast({ title: "Couldn't open the folder", description: error instanceof Error ? error.message : String(error), type: 'error' });
  }
}

function menuItemsFor(menu: HTMLElement): HTMLButtonElement[] {
  return Array.from(menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')).filter(
    (item) => item.closest('[role="menu"]') === menu && !item.disabled,
  );
}

export function SessionContextMenu({
  session,
  position,
  onClose,
  onSelect,
  onArchive,
  onDelete,
  onArchiveAllChats,
}: SessionContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(position);
  const [submenu, setSubmenu] = useState<SubmenuState | null>(null);
  const status = getSessionDisplayStatus(session);
  const archived = typeof session.archivedAt === 'string' && session.archivedAt.length > 0;
  const hasUnread = session.hasUnread === true;
  const pinned = session.pinned === true;
  const workspacePath = sessionWorkspacePath(session);
  const fileManagerLabel = getFileManagerLabel();
  const appUrl = sessionAppUrl(session.id);
  const title = session.title?.trim() ?? '';
  const pullRequestUrl = session.pullRequest?.url ?? '';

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
      const submenuEl = menuRef.current?.querySelector<HTMLElement>(`[data-session-submenu="${key}"]`);
      const first = submenuEl ? menuItemsFor(submenuEl)[0] : undefined;
      first?.focus({ preventScroll: true });
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!target) return;
    const menu = target.closest<HTMLElement>('[role="menu"]');
    if (!menu) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      if (submenu) {
        const trigger = menuRef.current?.querySelector<HTMLButtonElement>(`[data-session-submenu-trigger="${submenu.key}"]`);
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
      const index = items.indexOf(target as HTMLButtonElement);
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
      const trigger = target.closest<HTMLButtonElement>('[data-session-submenu-trigger]');
      if (!trigger) return;
      event.preventDefault();
      const key = trigger.dataset.sessionSubmenuTrigger as SubmenuKey;
      openSubmenu(key, trigger);
      focusSubmenuFirst(key);
      return;
    }

    if (event.key === 'ArrowLeft') {
      if (!submenu) return;
      event.preventDefault();
      const trigger = menuRef.current?.querySelector<HTMLButtonElement>(`[data-session-submenu-trigger="${submenu.key}"]`);
      setSubmenu(null);
      trigger?.focus({ preventScroll: true });
      return;
    }

    if ((event.key === 'Enter' || event.key === ' ') && target.matches('[data-session-submenu-trigger]')) {
      event.preventDefault();
      const key = target.dataset.sessionSubmenuTrigger as SubmenuKey;
      openSubmenu(key, target);
      focusSubmenuFirst(key);
    }
  };

  const onTriggerHover = (key: SubmenuKey) => (event: MouseEvent<HTMLButtonElement>) => {
    if (submenu?.key === key) return;
    openSubmenu(key, event.currentTarget);
  };

  const closeSubmenuOnOtherHover = (key: string) => () => {
    if (submenu && submenu.key !== key) setSubmenu(null);
  };

  const copyItem = (key: string, label: string, text: string, icon: ComponentType<ChatMenuIconProps>) => (
    <button
      key={key}
      type="button"
      role="menuitem"
      className={MENU_ITEM_CLASS}
      onClick={() => run(() => void writeClipboardText(text).catch(() => {}))}
    >
      <MenuIcon icon={icon} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  );

  const copyItems: JSX.Element[] = [];
  copyItems.push(copyItem('copy-id', 'Copy session ID', session.id, HashIcon));
  if (title) copyItems.push(copyItem('copy-title', 'Copy title', title, TypeIcon));
  if (appUrl) copyItems.push(copyItem('copy-link', 'Copy link', appUrl, LinkIcon));
  if (pullRequestUrl) copyItems.push(copyItem('copy-pr', 'Copy pull request URL', pullRequestUrl, PullRequestIcon));
  if (workspacePath) copyItems.push(copyItem('copy-path', 'Copy working directory', workspacePath, FolderIcon));

  const openInItems: JSX.Element[] = [];
  if (appUrl) {
    openInItems.push(
      <button
        key="open-in-browser"
        type="button"
        role="menuitem"
        className={MENU_ITEM_CLASS}
        onClick={() => run(() => void openExternalUrl(appUrl).catch(() => {}))}
      >
        <MenuIcon icon={GlobeIcon} />
        <span className="min-w-0 flex-1 truncate">Open in browser</span>
      </button>,
    );
  }
  openInItems.push(
    <button
      key="open-in-new-window"
      type="button"
      role="menuitem"
      className={MENU_ITEM_CLASS}
      onClick={() =>
        run(() => {
          window.open(`/chats/${encodeURIComponent(session.id)}`, '_blank');
        })
      }
    >
      <MenuIcon icon={AppWindowIcon} />
      <span className="min-w-0 flex-1 truncate">Open in new window</span>
    </button>,
  );
  if (workspacePath) {
    openInItems.push(
      <button
        key="open-in-default-app"
        type="button"
        role="menuitem"
        className={MENU_ITEM_CLASS}
        onClick={() => run(() => void openPathInFileManagerApp(workspacePath))}
      >
        <MenuIcon icon={FolderOpenIcon} />
        <span className="min-w-0 flex-1 truncate">Open folder in default app</span>
      </button>,
    );
  }

  const shareAsGist = async () => {
    try {
      await sessionActions.loadSessionMessages(session.id);
      const messages = sessionStore.getState().messagesBySession.get(session.id) ?? [];
      const content = buildSessionTranscript(session, messages);
      const gist = await createGist({
        description: title || 'Copilot session',
        isPublic: false,
        files: [{ filename: `${slugifyTitle(title || 'session')}.md`, content }],
      });
      const copied = await writeClipboardText(gistWebUrl(gist)).catch(() => false);
      showToast({
        title: 'Secret gist created',
        description: copied ? 'The gist link is on your clipboard.' : gistWebUrl(gist),
        type: 'success',
      });
    } catch (error) {
      showToast({ title: "Couldn't share the session", description: error instanceof Error ? error.message : String(error), type: 'error' });
    }
  };

  const createNestedSession = async () => {
    try {
      const trimmed = session.title?.trim();
      const response = await sessionActions.forkSession(session.id, trimmed ? { title: `${trimmed} (nested)` } : {});
      const newId = response.session_id;
      if (!newId) return;
      sessionActions.openSession(newId);
      if (onSelect) {
        onSelect(newId);
      } else if (typeof window !== 'undefined') {
        window.history.pushState(null, '', `/chats/${encodeURIComponent(newId)}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } catch (error) {
      showToast({ title: "Couldn't create a nested session", description: error instanceof Error ? error.message : String(error), type: 'error' });
    }
  };

  const renderSubmenu = (key: SubmenuKey, label: string, items: JSX.Element[], icon: ComponentType<ChatMenuIconProps>) => {
    if (items.length === 0) return null;
    const open = submenu?.key === key;
    const side = submenu?.side ?? 'right';
    return (
      <div key={key} role="none" className="relative">
        <button
          type="button"
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded={open}
          data-session-submenu-trigger={key}
          className={SUBMENU_TRIGGER_CLASS}
          onMouseEnter={onTriggerHover(key)}
          onClick={(event) => {
            openSubmenu(key, event.currentTarget);
            focusSubmenuFirst(key);
          }}
        >
          <MenuIcon icon={icon} />
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <SubmenuChevron side={side} />
        </button>
        {open ? (
          <div
            role="menu"
            aria-label={label}
            data-session-submenu={key}
            className={cx(SUBMENU_PANEL_CLASS, side === 'left' ? 'right-full mr-1' : 'left-full ml-1')}
          >
            {items}
          </div>
        ) : null}
      </div>
    );
  };

  const items: JSX.Element[] = [];

  items.push(
    <button
      key="open-new-window"
      type="button"
      role="menuitem"
      className={MENU_ITEM_CLASS}
      onClick={() => {
        window.open(`/chats/${encodeURIComponent(session.id)}`, '_blank');
        onClose();
      }}
    >
      <MenuIcon icon={AppWindowIcon} />
      <span className="min-w-0 flex-1 truncate">Open in new window</span>
    </button>,
  );

  items.push(
    <button
      key="rename"
      type="button"
      role="menuitem"
      className={MENU_ITEM_CLASS}
      onClick={() => {
        sessionActions.setEditingSession(session.id);
        onClose();
      }}
    >
      <MenuIcon icon={PencilIcon} />
      <span className="min-w-0 flex-1 truncate">Rename</span>
    </button>,
  );

  items.push(
    <button
      key="pin"
      type="button"
      role="menuitem"
      className={MENU_ITEM_CLASS}
      onMouseEnter={closeSubmenuOnOtherHover('pin')}
      onClick={() => {
        void sessionActions.setSessionPinned(session.id, !pinned).catch(() => {});
        onClose();
      }}
    >
      <MenuIcon icon={PinIcon} />
      <span className="min-w-0 flex-1 truncate">{pinned ? 'Unpin' : 'Pin'}</span>
    </button>,
  );

  items.push(
    <button
      key="read-state"
      type="button"
      role="menuitem"
      className={MENU_ITEM_CLASS}
      onMouseEnter={closeSubmenuOnOtherHover('read-state')}
      onClick={() => {
        void sessionActions.setSessionReadState(session.id, hasUnread);
        onClose();
      }}
    >
      <MenuIcon icon={hasUnread ? BellIcon : BellDotIcon} />
      <span className="min-w-0 flex-1 truncate">{hasUnread ? 'Mark as read' : 'Mark as unread'}</span>
    </button>,
  );

  items.push(
    <button
      key="reveal"
      type="button"
      role="menuitem"
      disabled={!workspacePath}
      className={MENU_ITEM_CLASS}
      title={workspacePath ?? undefined}
      onClick={() => {
        if (!workspacePath) return;
        run(() => void revealInFileManager(workspacePath).catch(() => {}));
      }}
    >
      <MenuIcon icon={FolderOpenIcon} />
      <span className="min-w-0 flex-1 truncate">Show in {fileManagerLabel}</span>
    </button>,
  );

  items.push(
    <button
      key="share-gist"
      type="button"
      role="menuitem"
      className={MENU_ITEM_CLASS}
      onClick={() => run(() => void shareAsGist().catch(() => {}))}
    >
      <MenuIcon icon={UploadIcon} />
      <span className="min-w-0 flex-1 truncate">Share as secret gist</span>
    </button>,
  );

  const copySubmenu = renderSubmenu('copy', 'Copy', copyItems, CopyIcon);
  if (copySubmenu) items.push(copySubmenu);
  const openInSubmenu = renderSubmenu('open-in', 'Open in…', openInItems, OpenInIcon);
  if (openInSubmenu) items.push(openInSubmenu);

  items.push(
    <button
      key="create-nested"
      type="button"
      role="menuitem"
      className={MENU_ITEM_CLASS}
      onClick={() => run(() => void createNestedSession().catch(() => {}))}
    >
      <MenuIcon icon={PlusIcon} />
      <span className="min-w-0 flex-1 truncate">Create nested session</span>
    </button>,
  );

  const swarmTarget = resolveSwarmTargetForSession(session);
  if (swarmTarget) {
    items.push(
      <button
        key="view-in-swarm"
        type="button"
        role="menuitem"
        data-testid="session-menu-view-in-swarm"
        className={MENU_ITEM_CLASS}
        onClick={() => {
          dispatchSwarmOpen({ swarmId: swarmTarget.swarmId, agentId: swarmTarget.agentId, sessionId: session.id });
          onClose();
        }}
      >
        <MenuIcon icon={SwarmIcon} />
        <span className="min-w-0 flex-1 truncate">View in swarm</span>
      </button>,
    );
  }

  if (onSelect && status !== 'idle') {
    items.push(
      <button
        key="open"
        type="button"
        role="menuitem"
        className={MENU_ITEM_CLASS}
        onClick={() => {
          onSelect(session.id);
          onClose();
        }}
      >
        <MenuIcon icon={ArrowRightIcon} />
        <span className="min-w-0 flex-1 truncate">Open</span>
      </button>,
    );
  }

  items.push(<MenuSeparator key="separator-archive" />);

  items.push(
    <button
      key="archive"
      type="button"
      role="menuitem"
      className={MENU_ITEM_CLASS}
      onClick={() => {
        if (onArchive) onArchive(session.id);
        else if (archived) void sessionActions.restoreSession(session.id).catch(() => {});
        else void sessionActions.archiveSession(session.id).catch(() => {});
        onClose();
      }}
    >
      <MenuIcon icon={archived ? ArchiveRestoreIcon : ArchiveIcon} />
      <span className="min-w-0 flex-1 truncate">{archived ? 'Restore' : 'Archive'}</span>
    </button>,
  );

  if (onArchiveAllChats && !archived) {
    items.push(
      <button
        key="archive-all"
        type="button"
        role="menuitem"
        className={MENU_ITEM_CLASS}
        onClick={() => {
          onArchiveAllChats();
          onClose();
        }}
      >
        <MenuIcon icon={ArchiveIcon} />
        <span className="min-w-0 flex-1 truncate">Archive all chats</span>
      </button>,
    );
  }

  items.push(
    <button
      key="delete"
      type="button"
      role="menuitem"
      className={cx(MENU_ITEM_CLASS, 'text-danger hover:bg-danger-muted')}
      onClick={() => {
        if (onDelete) onDelete(session.id);
        else void sessionActions.deleteSession(session.id).catch(() => {});
        onClose();
      }}
    >
      <MenuIcon icon={TrashIcon} />
      <span className="min-w-0 flex-1 truncate">Delete</span>
    </button>,
  );

  const menu = (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`${title || 'New session'}, session options`}
      data-session-context-menu=""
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
