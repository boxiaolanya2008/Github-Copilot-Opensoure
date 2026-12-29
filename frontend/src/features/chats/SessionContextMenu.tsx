import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { SessionRecord } from '@shared/domain/sessions';
import { cx } from '@/lib/utils';
import { getSessionDisplayStatus } from './sessionPresentation';
import { sessionActions } from '@/stores/sessionStore';

export interface SessionContextMenuProps {
  session: SessionRecord;
  position: { x: number; y: number };
  onClose: () => void;
  onSelect?: (sessionId: string) => void;
  onArchive?: (sessionId: string) => void;
  onDelete?: (sessionId: string) => void;
  onArchiveAllChats?: () => void;
}

const MENU_ITEM_CLASS =
  'rounded-medium flex min-h-7 w-full cursor-default items-center gap-2 px-2 py-1 text-left text-body-ui text-default outline-none select-none hover:bg-control-transparent-hover focus-visible:bg-control-transparent-hover';

function MenuSeparator() {
  return <div role="separator" className="mx-2 my-1 h-px bg-(--border-color-subtle)" />;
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
  const status = getSessionDisplayStatus(session);
  const archived = typeof session.archivedAt === 'string' && session.archivedAt.length > 0;

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [onClose]);

  useEffect(() => {
    const first = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)');
    first?.focus({ preventScroll: true });
  }, []);

  const copySessionId = () => {
    void navigator.clipboard?.writeText(session.id).catch(() => {});
    onClose();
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
      Open in new window
    </button>,
  );

  items.push(
    <button
      key="pin"
      type="button"
      role="menuitem"
      className={MENU_ITEM_CLASS}
      onClick={() => {
        void sessionActions.setSessionPinned(session.id, session.pinned !== true).catch(() => {});
        onClose();
      }}
    >
      {session.pinned === true ? 'Unpin' : 'Pin'}
    </button>,
  );

  items.push(
    <button
      key="copy-id"
      type="button"
      role="menuitem"
      className={MENU_ITEM_CLASS}
      onClick={copySessionId}
    >
      Copy session ID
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
      Rename
    </button>,
  );

  items.push(
    <button
      key="read-state"
      type="button"
      role="menuitem"
      className={MENU_ITEM_CLASS}
      onClick={() => {
        void sessionActions.setSessionReadState(session.id, session.hasUnread === true);
        onClose();
      }}
    >
      {session.hasUnread === true ? 'Mark as read' : 'Mark as unread'}
    </button>,
  );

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
        Open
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
      {archived ? 'Restore' : 'Archive'}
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
        Archive all chats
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
      Delete
    </button>,
  );

  const menu = (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`${session.title?.trim() || 'New session'}, session options`}
      data-session-context-menu=""
      className="fixed z-context-menu w-fit min-w-[220px] max-w-[320px] rounded-large surface-floating bg-clip-padding px-1 py-2 text-body-ui shadow-[var(--shadow-floating-border-medium)] outline-none"
      style={{ left: position.x, top: position.y }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {items}
    </div>
  );

  if (typeof document === 'undefined') return menu;
  return createPortal(menu, document.body);
}
