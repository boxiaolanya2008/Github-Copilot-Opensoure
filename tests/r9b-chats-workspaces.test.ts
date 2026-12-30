import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { SessionRecord } from '../shared/src/domain/sessions';
import {
  projectSessions,
  resolveSessionDetailDescription,
  SESSION_EMPTY_FILTERS,
} from '../frontend/src/features/chats/sessionPresentation';
import {
  clearFilesViewMemory,
  readFilesViewMemory,
  rememberFilesViewMemory,
} from '../frontend/src/features/workspaces/WorkspaceFilesPane';

const CHATS_DIR = fileURLToPath(new URL('../frontend/src/features/chats', import.meta.url));
const WORKSPACES_DIR = fileURLToPath(new URL('../frontend/src/features/workspaces', import.meta.url));
const SHELL_DIR = fileURLToPath(new URL('../frontend/src/shell', import.meta.url));

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function makeSession(id: string, overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id,
    title: `Session ${id}`,
    cwd: '/tmp/workspace',
    createdAt: '2026-12-30T00:00:00.000Z',
    updatedAt: '2026-12-30T00:00:00.000Z',
    sessionType: 'general_chat',
    ...overrides,
  };
}

describe('R9-B-09 session list rendering contracts', () => {
  it('projects each session into exactly one section without duplicates', () => {
    const sessions = [
      makeSession('a', { pinned: true, repositoryId: 'repo-1' }),
      makeSession('b', { repositoryId: 'repo-1' }),
      makeSession('c', { workspaceId: 'ws-1' }),
      makeSession('d', { status: 'working', repositoryId: 'repo-2' }),
    ];
    const projection = projectSessions(
      sessions,
      'grouped',
      'activity',
      SESSION_EMPTY_FILTERS,
      { 'repo-1': 'Alpha', 'repo-2': 'Beta' },
      { 'ws-1': 'Workspace One' },
    );
    const ids = [
      ...projection.pinned.map((session) => session.id),
      ...projection.sections.flatMap((section) => section.rows.map((session) => session.id)),
    ];
    expect(ids.slice().sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(new Set(ids).size).toBe(ids.length);
    expect(projection.pinned.map((session) => session.id)).toEqual(['a']);
    const labels = projection.sections.map((section) => section.label).sort();
    expect(labels).toEqual(['Alpha', 'Beta', 'Workspace One']);
  });

  it('keeps flat view as a single section and preserves row order', () => {
    const sessions = [
      makeSession('old', { updatedAt: '2026-12-29T00:00:00.000Z' }),
      makeSession('new', { updatedAt: '2026-12-30T00:00:00.000Z' }),
    ];
    const projection = projectSessions(sessions, 'flat', 'activity', SESSION_EMPTY_FILTERS);
    expect(projection.sections).toHaveLength(1);
    expect(projection.sections[0].rows.map((session) => session.id)).toEqual(['new', 'old']);
  });

  it('resolves repository and workspace detail labels instead of raw ids', () => {
    const repoSession = makeSession('r', { repositoryId: 'repo-1' });
    const workspaceSession = makeSession('w', { workspaceId: 'ws-1' });
    expect(resolveSessionDetailDescription(repoSession, ['project'], { 'repo-1': 'Alpha' }, {})).toBe('Alpha');
    expect(resolveSessionDetailDescription(workspaceSession, ['project'], {}, { 'ws-1': 'Workspace One' })).toBe(
      'Workspace One',
    );
    expect(resolveSessionDetailDescription(repoSession, ['project'], {}, {})).toBe('repo-1');
    expect(resolveSessionDetailDescription(repoSession, [], { 'repo-1': 'Alpha' }, {})).toBeUndefined();
  });

  it('SessionsSection uses the resolved detail description and keeps sidebar test ids', () => {
    const source = readSource(`${CHATS_DIR}/SessionList.tsx`);
    expect(source).toContain('resolveSessionDetailDescription');
    expect(source).toContain('description={describeSession(session)}');
    expect(source).not.toMatch(/detailFields\.includes\('project'\) \? session\.repositoryId/);
    expect(source).toContain('data-sidebar-session-list=');
    expect(source).toContain('data-testid="sidebar-session-configuration"');
    expect(source).toContain('data-testid="sidebar-new-session"');
    expect(source).toContain('data-testid="repository-group-row"');
  });

  it('SessionRow renders one row button per session without copy or time elements', () => {
    const source = readSource(`${CHATS_DIR}/SessionRow.tsx`);
    expect(source.match(/data-sidebar-row=/g)).toHaveLength(1);
    expect(source).toContain('data-testid="quick-chat-session-row"');
    expect(source).toContain('data-testid="sidebar-own-window-indicator"');
    expect(source).toContain('data-agent-unread-dot');
    expect(source).not.toContain('navigator.clipboard');
    expect(source).not.toContain('Copy session');
    expect(source).not.toMatch(/toLocaleTimeString|toLocaleString\(|formatHumanTime/);
  });

  it('keeps the sidebar workspace session tree wired to the shared SessionRow', () => {
    const treeSource = readSource(`${SHELL_DIR}/SessionWorkspaceTree.tsx`);
    expect(treeSource).toContain("import { SessionRow } from '@/features/chats/SessionRow'");
    expect(treeSource).toContain('<SessionRow');
    expect(treeSource).toContain('data-testid="session-workspace-tree"');
  });
});

describe('R9-B-09 workspace files pane scrolling and rendering', () => {
  it('remembers per-workspace directory and scroll position', () => {
    clearFilesViewMemory();
    rememberFilesViewMemory('ws-a', { path: 'src/features', scrollTop: 240 });
    rememberFilesViewMemory('ws-b', { path: 'docs', scrollTop: 12 });
    expect(readFilesViewMemory('ws-a')).toEqual({ path: 'src/features', scrollTop: 240 });
    expect(readFilesViewMemory('ws-b')).toEqual({ path: 'docs', scrollTop: 12 });

    const snapshot = readFilesViewMemory('ws-a');
    snapshot!.scrollTop = 999;
    expect(readFilesViewMemory('ws-a')?.scrollTop).toBe(240);

    clearFilesViewMemory('ws-a');
    expect(readFilesViewMemory('ws-a')).toBeUndefined();
    expect(readFilesViewMemory('ws-b')).toBeDefined();
    clearFilesViewMemory();
    expect(readFilesViewMemory('ws-b')).toBeUndefined();
  });

  it('keeps the tree mounted under a loading overlay so refresh does not reset scroll', () => {
    const source = readSource(`${WORKSPACES_DIR}/WorkspaceFilesPane.tsx`);
    expect(source).toContain('useLayoutEffect');
    expect(source).toContain('treeRef');
    expect(source).toContain('onScroll={handleTreeScroll}');
    expect(source).toContain('node.scrollTop = scrollByPathRef.current.get(currentPath) ?? 0');
    expect(source).toMatch(/ref=\{treeRef\}[\s\S]*?className="[^"]*overflow-y-auto/);
    expect(source).not.toMatch(/isLoading \? \([\s\S]{0,120}Loading files…/);
    expect(source).toMatch(/isLoading \? \([\s\S]{0,220}className="absolute inset-0 bg-default/);
  });

  it('guards stale directory and search responses and exits search when navigating', () => {
    const source = readSource(`${WORKSPACES_DIR}/WorkspaceFilesPane.tsx`);
    expect(source).toContain('loadSeqRef');
    expect(source).toContain('searchSeqRef');
    expect(source).toContain('if (seq !== loadSeqRef.current) return;');
    expect(source).toContain('if (seq !== searchSeqRef.current) return;');
    expect(source).toMatch(/const openDirectory = \(target: string\) => \{[\s\S]*?setSearchMatches\(null\);[\s\S]*?void loadDirectory\(target\);/);
    expect(source).toContain("onClick={() => openDirectory(partial)}");
    expect(source).toContain("onClick={() => openDirectory(entry.path)}");
    expect(source).toContain("openDirectory(index === -1 ? '' : currentPath.slice(0, index))");
  });

  it('keeps the workspace files pane test id and single viewer mount', () => {
    const source = readSource(`${WORKSPACES_DIR}/WorkspaceFilesPane.tsx`);
    expect(source).toContain('data-testid="workspace-files-pane"');
    expect(source.match(/<CodeFileViewer/g)).toHaveLength(1);
    expect(source).not.toContain('navigator.clipboard');
  });
});

describe('R9-B-09 workspace agent conversation tab', () => {
  const source = readSource(`${WORKSPACES_DIR}/WorkspaceAgentConversationTab.tsx`);

  it('renders the agent views tablist with Chat, Changes and PR tabs', () => {
    expect(source).toContain('role="tablist"');
    expect(source).toContain('aria-label="Agent views"');
    expect(source).toContain('Chat');
    expect(source).toContain('Changes');
    expect(source).toContain('role="tab"');
    expect(source).toContain('aria-selected={activeView ===');
  });

  it('falls back to PR when the pull request number is missing', () => {
    expect(source).toContain("typeof pr.number === 'number' ? `PR #${pr.number}` : 'PR'");
    expect(source).not.toContain('PR #{pr.number}');
  });
});
