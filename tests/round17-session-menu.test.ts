import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { SessionRecord } from '../shared/src/domain/sessions';
import type { ChatMessage } from '../frontend/src/features/chats/chatEvents';
import { buildSessionTranscript } from '../frontend/src/features/chats/SessionContextMenu';

const MENU_PATH = fileURLToPath(new URL('../frontend/src/features/chats/SessionContextMenu.tsx', import.meta.url));
const ROW_PATH = fileURLToPath(new URL('../frontend/src/features/chats/SessionRow.tsx', import.meta.url));

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function makeSession(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: 'session-1',
    title: 'Fix session menu',
    cwd: '/tmp/workspace',
    createdAt: '2026-12-30T00:00:00.000Z',
    updatedAt: '2026-12-30T00:00:00.000Z',
    sessionType: 'general_chat',
    ...overrides,
  };
}

describe('R17-02 session context menu (figure 45)', () => {
  const source = readSource(MENU_PATH);

  it('lists every item required by figure 45 in order', () => {
    const labels = [
      'key="open-new-window"',
      'key="rename"',
      'key="pin"',
      'key="read-state"',
      'key="reveal"',
      'key="share-gist"',
      "renderSubmenu('copy', 'Copy', copyItems, CopyIcon)",
      "renderSubmenu('open-in', 'Open in…', openInItems, OpenInIcon)",
      'key="create-nested"',
      'key="archive"',
      'key="delete"',
    ];
    const body = source.slice(source.indexOf('const items: JSX.Element[] = [];'));
    let previous = -1;
    for (const label of labels) {
      const index = body.indexOf(label);
      expect(index, `missing ${label}`).toBeGreaterThan(previous);
      previous = index;
    }
  });

  it('wires Rename, Pin, read state, archive and delete to real store actions', () => {
    expect(source).toContain('sessionActions.setEditingSession(session.id)');
    expect(source).toContain('sessionActions.setSessionPinned(session.id, !pinned)');
    expect(source).toContain('sessionActions.setSessionReadState(session.id, hasUnread)');
    expect(source).toContain('sessionActions.archiveSession(session.id)');
    expect(source).toContain('sessionActions.restoreSession(session.id)');
    expect(source).toContain('sessionActions.deleteSession(session.id)');
    expect(source).toContain("if (onDelete) onDelete(session.id)");
    expect(source).toContain("if (onArchive) onArchive(session.id)");
    expect(source).toMatch(/cx\(MENU_ITEM_CLASS, 'text-danger hover:bg-danger-muted'\)/);
  });

  it('reveals the session workspace path via the desktop bridge and disables it when no workspace exists', () => {
    expect(source).toContain('bridge.revealItem(path)');
    expect(source).toContain('bridge.openPath(path)');
    expect(source).toContain('window as Window & { copilotDesktop?: DesktopPathBridge }');
    expect(source).toContain('getFileManagerLabel()');
    expect(source).toMatch(/disabled=\{!workspacePath\}/);
    expect(source).toContain('Show in {fileManagerLabel}');
    expect(source).toContain("showToast({ title: 'Path copied'");
  });

  it('shares the session transcript as a secret gist and copies the link', () => {
    expect(source).toContain('createGist({');
    expect(source).toContain('isPublic: false');
    expect(source).toContain('buildSessionTranscript(session, messages)');
    expect(source).toContain('writeClipboardText(gistWebUrl(gist))');
    expect(source).toContain('sessionActions.loadSessionMessages(session.id)');
  });

  it('offers Copy and Open in… submenus with real actions', () => {
    expect(source).toContain("renderSubmenu('copy', 'Copy', copyItems, CopyIcon)");
    expect(source).toContain("renderSubmenu('open-in', 'Open in…', openInItems, OpenInIcon)");
    for (const label of ['Copy session ID', 'Copy title', 'Copy link', 'Copy pull request URL', 'Copy working directory']) {
      expect(source).toContain(label);
    }
    expect(source).toContain('openExternalUrl(appUrl)');
    expect(source).toContain("window.open(`/chats/${encodeURIComponent(session.id)}`, '_blank')");
    expect(source).toContain('openPathInFileManagerApp(workspacePath)');
    expect(source).toContain('data-session-submenu-trigger={key}');
    expect(source).toContain('data-session-submenu={key}');
  });

  it('creates a nested session through forkSession and navigates to it', () => {
    expect(source).toContain('sessionActions.forkSession(session.id');
    expect(source).toContain('sessionActions.openSession(newId)');
    expect(source).toMatch(/onSelect\(newId\)/);
  });

  it('implements menu and submenu keyboard and hover behaviour', () => {
    expect(source).toContain('role="menu"');
    expect(source).toContain('role="menuitem"');
    expect(source).toContain("aria-haspopup=\"menu\"");
    expect(source).toContain("aria-expanded={open}");
    expect(source).toContain("event.key === 'Escape'");
    expect(source).toContain("event.key === 'ArrowDown' || event.key === 'ArrowUp'");
    expect(source).toContain("event.key === 'ArrowRight'");
    expect(source).toContain("event.key === 'ArrowLeft'");
    expect(source).toContain("event.key === 'Enter' || event.key === ' '");
    expect(source).toContain('onMouseEnter={onTriggerHover(key)}');
    expect(source).toContain('data-session-context-menu=""');
    expect(source).toContain("document.addEventListener('pointerdown', onPointerDown, true)");
  });

  it('clamps the menu position inside the viewport', () => {
    expect(source).toContain('window.innerWidth - rect.width - 8');
    expect(source).toContain('window.innerHeight - rect.height - 8');
    expect(source).toContain('Math.min(Math.max(8, position.x), maxX)');
    expect(source).toContain('Math.min(Math.max(8, position.y), maxY)');
    const row = readSource(ROW_PATH);
    expect(row).toContain('setMenuPosition({ x, y })');
  });
});

describe('buildSessionTranscript', () => {
  it('renders a markdown transcript of titled messages', () => {
    const session = makeSession();
    const messages = [
      { id: 'm1', role: 'user', content: 'Hello there' },
      { id: 'm2', role: 'assistant', content: '  Hi!  ' },
      { id: 'm3', role: 'assistant', content: '   ' },
    ] as ChatMessage[];
    const transcript = buildSessionTranscript(session, messages);
    expect(transcript).toBe('# Fix session menu\n\n## user\n\nHello there\n\n## assistant\n\nHi!\n');
  });

  it('falls back to the default session title and empty body', () => {
    const transcript = buildSessionTranscript(makeSession({ title: '   ' }), []);
    expect(transcript).toBe('# New session\n');
  });
});
