import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SessionRecord } from '../shared/src/domain/sessions';
import { SessionRow } from '../frontend/src/features/chats/SessionRow';
import {
  OPEN_SUBAGENT_EVENT,
  SessionContextMenu,
  resolveSubagentTargetForSession,
} from '../frontend/src/features/chats/SessionContextMenu';
import {
  buildSessionRowTree,
  flattenRowNodes,
  resolveSwarmSubagent,
  type SwarmAgentLike,
} from '../frontend/src/shell/SessionWorkspaceTree';
import { swarmStore, type SwarmStoreState } from '../frontend/src/stores/swarmStore';
import type { SessionRecordState } from '../frontend/src/stores/sessionStore';

const TREE_PATH = fileURLToPath(new URL('../frontend/src/shell/SessionWorkspaceTree.tsx', import.meta.url));
const ROW_PATH = fileURLToPath(new URL('../frontend/src/features/chats/SessionRow.tsx', import.meta.url));
const MENU_PATH = fileURLToPath(new URL('../frontend/src/features/chats/SessionContextMenu.tsx', import.meta.url));

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function makeSession(id: string, overrides: Partial<SessionRecord> = {}): SessionRecordState {
  return {
    id,
    title: `Session ${id}`,
    cwd: '/tmp/workspace',
    createdAt: '2026-12-30T00:00:00.000Z',
    updatedAt: '2026-12-30T00:00:00.000Z',
    sessionType: 'general_chat',
    hasUnread: false,
    ...overrides,
  } as SessionRecordState;
}

function makeAgent(overrides: Partial<SwarmAgentLike> & { id: string; sessionId: string }): SwarmAgentLike {
  return {
    swarmId: 'swarm-1',
    parentAgentId: null,
    name: overrides.id,
    role: 'worker',
    status: 'running',
    ...overrides,
  };
}

const EMPTY_STATE: SwarmStoreState = {
  swarms: {},
  agents: {},
  messagesByAgent: {},
  graphBySwarm: {},
  activeSwarmId: null,
  activeAgentId: null,
  loading: false,
  error: null,
};

describe('S13 session tree pure helpers', () => {
  it('resolves a subagent from swarmAgentId or the agent sessionId', () => {
    const agents: Record<string, SwarmAgentLike> = {
      a1: makeAgent({ id: 'a1', sessionId: 'root-session', name: 'Lead', role: 'lead' }),
      a2: makeAgent({ id: 'a2', sessionId: 'child-session', name: 'Researcher', role: 'researcher', parentAgentId: 'a1', status: 'done' }),
    };
    const byAgentId = resolveSwarmSubagent(
      makeSession('child-session', { swarmAgentId: 'a2', swarmId: 'swarm-1', parentSessionId: 'root-session' } as Partial<SessionRecord>),
      agents,
    );
    expect(byAgentId).toEqual({
      agentId: 'a2',
      swarmId: 'swarm-1',
      name: 'Researcher',
      role: 'researcher',
      status: 'done',
      parentSessionId: 'root-session',
    });
    const bySessionId = resolveSwarmSubagent(makeSession('child-session'), agents);
    expect(bySessionId?.agentId).toBe('a2');
    expect(bySessionId?.parentSessionId).toBe('root-session');
    expect(resolveSwarmSubagent(makeSession('plain-session'), agents)).toBeNull();
    expect(resolveSwarmSubagent(makeSession('root-session'), agents)).toBeNull();
  });

  it('falls back to parentSessionId when the parent agent is not loaded yet', () => {
    const agents: Record<string, SwarmAgentLike> = {
      a2: makeAgent({ id: 'a2', sessionId: 'child-session', parentAgentId: 'missing-parent', role: '', swarmId: '' }),
    };
    const info = resolveSwarmSubagent(
      makeSession('child-session', { swarmId: 'swarm-9', parentSessionId: 'root-session' } as Partial<SessionRecord>),
      agents,
    );
    expect(info).toMatchObject({
      agentId: 'a2',
      swarmId: 'swarm-9',
      role: 'sub-agent',
      status: 'running',
      parentSessionId: 'root-session',
    });
  });

  it('nests subagent sessions under their parent session and keeps other sessions as roots', () => {
    const agents: Record<string, SwarmAgentLike> = {
      a1: makeAgent({ id: 'a1', sessionId: 'root-session', name: 'Lead', role: 'lead' }),
      a2: makeAgent({ id: 'a2', sessionId: 'child-session', parentAgentId: 'a1', name: 'Researcher', role: 'researcher' }),
      a3: makeAgent({ id: 'a3', sessionId: 'grandchild-session', parentAgentId: 'a2', name: 'Tester', role: 'tester' }),
    };
    const tree = buildSessionRowTree(
      [
        makeSession('child-session'),
        makeSession('root-session'),
        makeSession('grandchild-session'),
        makeSession('plain-session'),
      ],
      agents,
    );
    expect(tree.map((node) => node.session.id).sort()).toEqual(['plain-session', 'root-session']);
    const root = tree.find((node) => node.session.id === 'root-session')!;
    expect(root.subagent).toBeNull();
    expect(root.children.map((node) => node.session.id)).toEqual(['child-session']);
    expect(root.children[0].subagent?.agentId).toBe('a2');
    expect(root.children[0].children.map((node) => node.session.id)).toEqual(['grandchild-session']);
  });

  it('does not lose sessions when parentSessionId points outside the visible rows or forms a cycle', () => {
    const agents: Record<string, SwarmAgentLike> = {
      a1: makeAgent({ id: 'a1', sessionId: 'one', parentAgentId: 'a2' }),
      a2: makeAgent({ id: 'a2', sessionId: 'two', parentAgentId: 'a1' }),
      a3: makeAgent({ id: 'a3', sessionId: 'orphan', parentAgentId: 'missing' }),
    };
    const tree = buildSessionRowTree(
      [makeSession('one'), makeSession('two'), makeSession('orphan', { parentSessionId: 'hidden-session' } as Partial<SessionRecord>)],
      agents,
    );
    const ids = tree.flatMap((node) => [node.session.id, ...node.children.map((child) => child.session.id)]).sort();
    expect(ids).toEqual(['one', 'orphan', 'two']);
    expect(tree.some((node) => node.session.id === 'orphan')).toBe(true);
  });
});

describe('S13 SessionRow subagent badge', () => {
  it('renders the role badge and status dot when subagent is provided', () => {
    const markup = renderToStaticMarkup(
      createElement(SessionRow, {
        session: makeSession('child-session', { title: 'Investigate crash' }),
        subagent: { agentId: 'a2', name: 'Researcher', role: 'researcher', status: 'running' },
      }),
    );
    expect(markup).toContain('data-testid="session-row-subagent-badge"');
    expect(markup).toContain('data-subagent-agent-id="a2"');
    expect(markup).toContain('data-subagent-role="researcher"');
    expect(markup).toContain('data-subagent-status="running"');
    expect(markup).toContain('data-testid="session-row-subagent-status-dot"');
    expect(markup).toContain('bg-accent-emphasis');
    expect(markup).toContain('>researcher</span>');
    expect(markup).toContain('title="Researcher · researcher · running"');
  });

  it('maps subagent statuses to distinct dot colors and defaults missing role to sub-agent', () => {
    const cases: Array<[string | undefined, string]> = [
      ['running', 'bg-accent-emphasis'],
      ['done', 'bg-success-emphasis'],
      ['error', 'bg-danger-emphasis'],
      ['aborted', 'bg-neutral-muted'],
      ['idle', 'bg-neutral-muted'],
      [undefined, 'bg-neutral-muted'],
    ];
    for (const [status, expected] of cases) {
      const markup = renderToStaticMarkup(
        createElement(SessionRow, {
          session: makeSession('child-session'),
          subagent: { agentId: 'a2', status },
        }),
      );
      expect(markup).toContain('data-subagent-role="sub-agent"');
      expect(markup).toContain(expected);
    }
  });

  it('does not render any subagent badge when the prop is omitted', () => {
    const markup = renderToStaticMarkup(createElement(SessionRow, { session: makeSession('plain-session') }));
    expect(markup).not.toContain('session-row-subagent-badge');
    expect(markup).not.toContain('data-subagent-');
    expect(markup).toContain('data-testid="quick-chat-session-row"');
  });

  it('renders the badge alongside the description variant as well', () => {
    const markup = renderToStaticMarkup(
      createElement(SessionRow, {
        session: makeSession('child-session'),
        description: 'workspace',
        subagent: { agentId: 'a2', role: 'tester', status: 'done' },
      }),
    );
    expect(markup).toContain('session-row-subagent-badge');
    expect(markup).toContain('data-testid="session-detail-row"');
  });

  it('indents nested subagent rows on the row container so the outer box shifts right', () => {
    const childMarkup = renderToStaticMarkup(
      createElement(SessionRow, {
        session: makeSession('child-session'),
        depth: 2,
        treeLevel: 3,
        subagent: { agentId: 'a2', role: 'researcher', status: 'running' },
      }),
    );
    const childLi = childMarkup.slice(0, childMarkup.indexOf('>'));
    expect(childLi).toContain('margin-left:16px');
    expect(childLi).toContain('data-agent-depth="1"');
    expect(childLi).toContain('data-subagent-nested="true"');
    const childButton = childMarkup.slice(childMarkup.indexOf('<button'), childMarkup.indexOf('</button>'));
    expect(childButton).toContain('data-agent-depth="1"');
    expect(childButton).toContain('data-subagent-nested="true"');
    expect(childButton).toContain('padding-left:48px');
    expect(childButton).toContain('aria-level="3"');

    const grandchildMarkup = renderToStaticMarkup(
      createElement(SessionRow, {
        session: makeSession('grandchild-session'),
        depth: 3,
        treeLevel: 4,
        subagent: { agentId: 'a3', role: 'tester', status: 'done' },
      }),
    );
    expect(grandchildMarkup.slice(0, grandchildMarkup.indexOf('>'))).toContain('margin-left:32px');
    expect(grandchildMarkup.slice(grandchildMarkup.indexOf('<button'), grandchildMarkup.indexOf('</button>'))).toContain('padding-left:68px');

    const rootMarkup = renderToStaticMarkup(
      createElement(SessionRow, { session: makeSession('root-session'), depth: 1, treeLevel: 2 }),
    );
    const rootLi = rootMarkup.slice(0, rootMarkup.indexOf('>'));
    expect(rootLi).not.toContain('margin-left');
    expect(rootLi).not.toContain('data-subagent-nested');
    expect(rootMarkup.slice(rootMarkup.indexOf('<button'), rootMarkup.indexOf('</button>'))).toContain('padding-left:28px');
  });

  it('indents every nested level of the sidebar tree, including direct children of the root agent', () => {
    const source = readSource(TREE_PATH);
    expect(source).toContain('...flattenRowNodes(node.children, nestDepth + 1)');
    expect(source).not.toContain('flattenRowNodes(node.children, node.subagent ? nestDepth + 1 : nestDepth)');
    const agents: Record<string, SwarmAgentLike> = {
      a1: makeAgent({ id: 'a1', sessionId: 'root-session', name: 'Lead', role: 'lead' }),
      a2: makeAgent({ id: 'a2', sessionId: 'child-session', parentAgentId: 'a1', role: 'researcher' }),
      a3: makeAgent({ id: 'a3', sessionId: 'grandchild-session', parentAgentId: 'a2', role: 'tester' }),
    };
    const tree = buildSessionRowTree(
      [makeSession('root-session'), makeSession('child-session'), makeSession('grandchild-session')],
      agents,
    );
    expect(tree).toHaveLength(1);
    expect(tree[0].children.map((node) => node.session.id)).toEqual(['child-session']);
    expect(tree[0].children[0].children.map((node) => node.session.id)).toEqual(['grandchild-session']);
    const rows: Array<[string, number]> = [];
    const walk = (nodes: typeof tree, depth: number) => {
      for (const node of nodes) {
        rows.push([node.session.id, depth]);
        walk(node.children, depth + 1);
      }
    };
    walk(tree, 0);
    expect(rows).toEqual([
      ['root-session', 0],
      ['child-session', 1],
      ['grandchild-session', 2],
    ]);
    const flattened = flattenRowNodes(tree);
    expect(flattened.map((row) => [row.node.session.id, row.nestDepth])).toEqual([
      ['root-session', 0],
      ['child-session', 1],
      ['grandchild-session', 2],
    ]);
    const childRow = flattened.find((row) => row.node.session.id === 'child-session')!;
    const parentRow = flattened.find((row) => row.node.session.id === 'root-session')!;
    expect(childRow.nestDepth).toBe(parentRow.nestDepth + 1);
  });
});

describe('S13 SessionWorkspaceTree wiring', () => {
  const source = readSource(TREE_PATH);

  it('reads swarm agents from the S07 store and builds nested rows', () => {
    expect(source).toContain("import { swarmActions, useSwarmStore } from '@/stores/swarmStore'");
    expect(source).toContain('useSwarmStore((state) => state.agents)');
    expect(source).toContain('buildSessionRowTree(');
    expect(source).toContain('flattenRowNodes(');
    expect(source).toContain('resolveSwarmSubagent(');
    expect(source).toContain('void swarmActions.loadSwarms()');
  });

  it('passes the subagent prop and nested depth to SessionRow', () => {
    expect(source).toContain('subagent={');
    expect(source).toContain('depth={1 + nestDepth}');
    expect(source).toContain('treeLevel={2 + nestDepth}');
    expect(source).toContain('data-testid="session-workspace-tree"');
    expect(source).toContain("import { SessionRow } from '@/features/chats/SessionRow'");
  });

  it('navigates straight to the subagent chat session without swarm workbench selection', () => {
    expect(source).toContain("navigate(`/chats/${encodeURIComponent(sessionId)}`)");
    expect(source).not.toContain('swarmActions.selectAgent');
    expect(source).not.toContain('SwarmWorkbench');
  });

  it('nests subagent sessions by parentSessionId even before their agent record is loaded', () => {
    const tree = buildSessionRowTree(
      [
        makeSession('root-session'),
        makeSession('child-session', { parentSessionId: 'root-session', subagentRole: 'researcher' } as Partial<SessionRecord>),
      ],
      {},
    );
    expect(tree).toHaveLength(1);
    expect(tree[0].session.id).toBe('root-session');
    expect(tree[0].children.map((node) => node.session.id)).toEqual(['child-session']);
    expect(tree[0].children[0].subagent).toMatchObject({ role: 'researcher', parentSessionId: 'root-session' });
  });

  it('SessionRow declares the optional subagent prop without breaking defaults', () => {
    const row = readSource(ROW_PATH);
    expect(row).toContain('export interface SessionRowSubagent');
    expect(row).toContain('subagent?: SessionRowSubagent;');
    expect(row).toContain('function SubagentBadge');
    expect(row).toContain('{subagent ? <SubagentBadge subagent={subagent} /> : null}');
    expect(row.match(/data-sidebar-row=/g)).toHaveLength(1);
  });
});

describe('S13 session context menu "Open sub-agent"', () => {
  const source = readSource(MENU_PATH);

  beforeEach(() => {
    swarmStore.setState({ ...EMPTY_STATE, swarms: {}, agents: {}, messagesByAgent: {}, graphBySwarm: {} });
  });

  it('resolves only sub-agent sessions and falls back to parentSessionId when the agent is not loaded', () => {
    expect(resolveSubagentTargetForSession(makeSession('plain-session'))).toBeNull();
    swarmStore.setState({
      ...EMPTY_STATE,
      agents: {
        a1: {
          id: 'a1',
          swarmId: 'swarm-1',
          parentAgentId: null,
          sessionId: 'root-session',
          name: 'Lead',
          role: 'lead',
          prompt: 'go',
          status: 'running',
          createdAt: '2026-12-30T00:00:00.000Z',
          updatedAt: '2026-12-30T00:00:00.000Z',
          depth: 0,
        },
        a2: {
          id: 'a2',
          swarmId: 'swarm-1',
          parentAgentId: 'a1',
          sessionId: 'child-session',
          name: 'Researcher',
          role: 'researcher',
          prompt: 'look',
          status: 'done',
          createdAt: '2026-12-30T00:00:00.000Z',
          updatedAt: '2026-12-30T00:00:00.000Z',
          depth: 1,
        },
      },
    });
    expect(resolveSubagentTargetForSession(makeSession('child-session'))).toEqual({
      agentId: 'a2',
      sessionId: 'child-session',
      name: 'Researcher',
      role: 'researcher',
    });
    expect(resolveSubagentTargetForSession(makeSession('root-session'))).toBeNull();
    expect(
      resolveSubagentTargetForSession(
        makeSession('unloaded-child', { parentSessionId: 'root-session', subagentRole: 'tester' } as Partial<SessionRecord>),
      ),
    ).toMatchObject({ sessionId: 'unloaded-child', role: 'tester' });
    expect(resolveSubagentTargetForSession(makeSession('plain-session'))).toBeNull();
  });

  it('renders Open sub-agent with an icon only for sub-agent sessions', () => {
    const plainMarkup = renderToStaticMarkup(
      createElement(SessionContextMenu, {
        session: makeSession('plain-session'),
        position: { x: 10, y: 10 },
        onClose: () => {},
      }),
    );
    expect(plainMarkup).not.toContain('Open sub-agent');
    expect(plainMarkup).not.toContain('View in swarm');

    swarmStore.setState({
      ...EMPTY_STATE,
      swarms: {},
      agents: {
        a2: {
          id: 'a2',
          swarmId: 'swarm-1',
          parentAgentId: 'a1',
          sessionId: 'child-session',
          name: 'Researcher',
          role: 'researcher',
          prompt: 'look',
          status: 'done',
          createdAt: '2026-12-30T00:00:00.000Z',
          updatedAt: '2026-12-30T00:00:00.000Z',
          depth: 1,
        },
      },
      messagesByAgent: {},
      graphBySwarm: {},
    });
    const markup = renderToStaticMarkup(
      createElement(SessionContextMenu, {
        session: makeSession('child-session', { swarmAgentId: 'a2', swarmId: 'swarm-1' } as Partial<SessionRecord>),
        position: { x: 10, y: 10 },
        onClose: () => {},
      }),
    );
    expect(markup).toContain('Open sub-agent');
    expect(markup).not.toContain('View in swarm');
    expect(markup).toContain('data-testid="session-menu-open-subagent"');
    expect(markup).toContain('data-session-menu-icon=""');
    const item = markup.slice(markup.indexOf('data-testid="session-menu-open-subagent"'));
    const button = item.slice(0, item.indexOf('</button>'));
    expect(button).toContain('<svg');
    const svg = button.match(/<svg[^>]*>/)?.[0] ?? '';
    expect(svg).toContain('width="16"');
    expect(svg).toContain('height="16"');
    expect(svg).toContain('aria-hidden="true"');
  });

  it('opens the sub-agent session directly and broadcasts the open event', () => {
    expect(OPEN_SUBAGENT_EVENT).toBe('copilot:open-agent');
    expect(source).toContain("export const OPEN_SUBAGENT_EVENT = 'copilot:open-agent'");
    expect(source).toContain('resolveSubagentTargetForSession(session)');
    expect(source).toContain('dispatchOpenSubagent({ agentId: subagentTarget.agentId, sessionId: subagentTarget.sessionId })');
    expect(source).toContain('window.dispatchEvent(new CustomEventCtor(OPEN_SUBAGENT_EVENT, { detail }))');
    expect(source).toContain('if (onSelect) onSelect(subagentTarget.sessionId)');
    expect(source).not.toContain('swarmActions.selectAgent');
    expect(source).not.toContain('View in swarm');
    expect(source).toContain("import { swarmStore } from '@/stores/swarmStore'");
  });
});
