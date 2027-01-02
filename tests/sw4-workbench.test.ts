import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const state = {
    swarms: {} as Record<string, unknown>,
    agents: {} as Record<string, unknown>,
    messagesByAgent: {} as Record<string, unknown>,
    graphBySwarm: {} as Record<string, unknown>,
    activeSwarmId: null as string | null,
    activeAgentId: null as string | null,
    loading: false,
    error: null as string | null,
  };
  const actions = {
    loadSwarms: vi.fn(() => Promise.resolve()),
    abortSwarm: vi.fn(() => Promise.resolve()),
    selectAgent: vi.fn(),
    sendMessage: vi.fn(() => Promise.resolve(null)),
    refreshSwarm: vi.fn(() => Promise.resolve()),
  };
  return { state, actions };
});

const storeState = h.state;
const actions = h.actions;

vi.mock('../frontend/src/stores/swarmStore', () => ({
  swarmStore: { getState: () => h.state, subscribe: () => () => {} },
  useSwarmStore: (selector: (state: typeof h.state) => unknown) => selector(h.state),
  swarmActions: h.actions,
}));

vi.mock('../frontend/src/features/swarm/SwarmArtifactPreview', () => ({
  SwarmArtifactPreview: (props: { sessionId: string | null; agentName?: string }) =>
    createElement('div', {
      'data-testid': 'swarm-artifact-preview',
      'data-session-id': props.sessionId ?? '',
      'data-agent-name': props.agentName ?? '',
    }),
}));

import { SwarmArtifactPreview } from '../frontend/src/features/swarm/SwarmArtifactPreview';
import { SwarmWorkbench } from '../frontend/src/features/swarm/SwarmWorkbench';
import { SwarmPanel } from '../frontend/src/features/swarm/SwarmPanel';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  const full = path.join(ROOT, rel);
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n') : '';
}

function agent(overrides: Record<string, unknown>) {
  return {
    id: 'root',
    swarmId: 'sw1',
    parentAgentId: null,
    sessionId: 'sess-root',
    name: 'Lead',
    role: 'Coordinator',
    prompt: 'do it',
    status: 'running',
    modelId: 'claude-sonnet-4-5',
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
    depth: 0,
    ...overrides,
  };
}

const agents = [
  agent({}),
  agent({
    id: 'child-1',
    parentAgentId: 'root',
    sessionId: 'sess-child-1',
    name: 'Researcher',
    role: 'Research',
    status: 'done',
    modelId: 'claude-haiku-4-5',
    lastMessage: 'Collected twelve sources and summarised them.',
    depth: 1,
  }),
  agent({
    id: 'child-2',
    parentAgentId: 'root',
    sessionId: 'sess-child-2',
    name: 'Writer',
    role: 'Docs',
    status: 'error',
    lastMessage: 'Provider rejected the request: 401 invalid api key',
    depth: 1,
  }),
];

function resetStore() {
  storeState.swarms = { sw1: { id: 'sw1', title: 'Refactor project', status: 'running', rootSessionId: 'session-1' } };
  storeState.agents = Object.fromEntries(agents.map((entry) => [entry.id, entry]));
  storeState.messagesByAgent = {
    'child-1': [
      { id: 'm1', swarmId: 'sw1', fromAgentId: null, toAgentId: 'child-1', kind: 'user', content: 'Find the docs' },
      { id: 'm2', swarmId: 'sw1', fromAgentId: 'child-1', toAgentId: null, kind: 'assistant', content: 'Found pages.' },
    ],
  };
  storeState.graphBySwarm = {};
  storeState.activeSwarmId = 'sw1';
  storeState.activeAgentId = null;
}

function render(overrides: Record<string, unknown> = {}) {
  return renderToStaticMarkup(
    createElement(SwarmWorkbench as never, {
      sessionId: 'session-1',
      swarmId: 'sw1',
      tab: 'chat',
      selectedAgentId: null,
      mainChat: createElement('div', { 'data-testid': 'main-chat-slot' }, 'Main conversation'),
      ...overrides,
    }),
  );
}

beforeEach(() => {
  resetStore();
  vi.clearAllMocks();
});

describe('SW4 SwarmWorkbench shell', () => {
  it('renders the top navbar with Chat and Flow graph tabs and marks the active one', () => {
    const chatHtml = render({ tab: 'chat' });
    expect(chatHtml).toContain('data-testid="swarm-navbar"');
    expect(chatHtml).toContain('data-testid="swarm-nav-chat"');
    expect(chatHtml).toContain('data-testid="swarm-nav-graph"');
    expect(chatHtml).toContain('Chat');
    expect(chatHtml).toContain('Flow graph');
    expect(chatHtml).toMatch(/data-testid="swarm-nav-chat"[^>]*aria-selected="true"/);
    expect(chatHtml).toMatch(/data-testid="swarm-nav-graph"[^>]*aria-selected="false"/);

    const graphHtml = render({ tab: 'graph' });
    expect(graphHtml).toMatch(/data-testid="swarm-nav-graph"[^>]*aria-selected="true"/);
    expect(graphHtml).toMatch(/data-testid="swarm-nav-chat"[^>]*aria-selected="false"/);
  });

  it('shows the compact overview band and the main chat in the chat view without a duplicated sidebar', () => {
    const html = render({ tab: 'chat' });
    expect(html).not.toContain('data-testid="swarm-overview-sidebar"');
    expect(html).toContain('data-testid="swarm-overview-band"');
    expect(html).toContain('data-testid="swarm-agent-strip"');
    expect(html).toContain('data-testid="swarm-panel-title"');
    expect(html).toContain('Refactor project');
    expect(html).toContain('data-testid="swarm-panel-status"');
    expect(html).toContain('data-testid="swarm-panel-summary"');
    expect(html).toContain('data-testid="swarm-stop"');
    expect(html).toContain('data-testid="main-chat-slot"');
    expect(html).toContain('Main conversation');
    expect(html).not.toContain('data-testid="swarm-graph-view"');
  });

  it('shows the full graph view in the graph tab and keeps only the compact overview band', () => {
    storeState.graphBySwarm = {
      sw1: {
        nodes: [
          { id: 'root', name: 'Lead', role: 'Coordinator', status: 'running', depth: 0, parentAgentId: null },
          { id: 'child-1', name: 'Researcher', role: 'Research', status: 'done', depth: 1, parentAgentId: 'root' },
        ],
        edges: [{ from: 'root', to: 'child-1' }],
      },
    };
    const html = render({ tab: 'graph' });
    expect(html).toContain('data-testid="swarm-graph-view"');
    expect(html).toContain('data-testid="swarm-graph"');
    expect(html).toContain('data-testid="swarm-graph-node-root"');
    expect(html).toContain('data-testid="swarm-graph-node-child-1"');
    expect(html).toContain('data-testid="swarm-graph-edge-root-child-1"');
    expect(html).not.toContain('data-testid="swarm-overview-sidebar"');
    expect(html).toContain('data-testid="swarm-overview-band"');
    expect(html).not.toContain('data-testid="main-chat-slot"');
  });

  it('lists every agent with depth, status, name, role and model and highlights the selected one', () => {
    const html = render({ tab: 'chat', selectedAgentId: 'child-1' });
    expect(html).toContain('data-testid="swarm-agent-item-root"');
    expect(html).toContain('data-testid="swarm-agent-item-child-1"');
    expect(html).toContain('data-testid="swarm-agent-item-child-2"');
    expect(html).toContain('data-agent-depth="0"');
    expect(html).toContain('data-agent-depth="1"');
    expect(html).toContain('data-status="running"');
    expect(html).toContain('data-status="done"');
    expect(html).toContain('data-status="error"');
    expect(html).toContain('Main agent');
    expect(html).toContain('Sub-agent');
    expect(html).toContain('Research');
    expect(html).toContain('claude-sonnet-4-5');
    expect(html).toContain('claude-haiku-4-5');
    expect(html).toMatch(/aria-selected="true"[^>]*data-testid="swarm-agent-item-child-1"/);
    expect(html).toMatch(/aria-selected="false"[^>]*data-testid="swarm-agent-item-root"/);
  });

  it('never renders Broadcast controls or sends to all agents', () => {
    const html = render({ tab: 'chat' });
    expect(html).not.toContain('swarm-broadcast-input');
    expect(html).not.toContain('swarm-broadcast-send');
    expect(html).not.toContain('Broadcast to all agents');
    const source = read('frontend/src/features/swarm/SwarmWorkbench.tsx');
    expect(source).not.toContain('Broadcast');
    expect(source).not.toContain("toAgentId: 'all'");
    const panelSource = read('frontend/src/features/swarm/SwarmPanel.tsx');
    expect(panelSource).not.toContain('Broadcast');
    expect(panelSource).not.toContain('onBroadcast');
  });

  it('shows the concrete error reason for an errored agent in the list and in the detail view', () => {
    const listHtml = render({ tab: 'chat' });
    expect(listHtml).toContain('data-testid="swarm-agent-error-child-2"');
    expect(listHtml).toContain('Provider rejected the request: 401 invalid api key');
    const detailHtml = render({ tab: 'chat', selectedAgentId: 'child-2' });
    expect(detailHtml).toContain('data-testid="swarm-agent-detail-error-child-2"');
    expect(detailHtml).toContain('Provider rejected the request: 401 invalid api key');
    expect(detailHtml).toContain('data-testid="swarm-agent-result"');
    expect(detailHtml).toContain('Writer');
  });

  it('opens the sub-agent result pane with artifact preview and chat when a sub-agent is selected', () => {
    const html = render({ tab: 'chat', selectedAgentId: 'child-1' });
    expect(html).toContain('data-testid="swarm-agent-result"');
    expect(html).toContain('data-testid="swarm-artifact-preview"');
    expect(html).toContain('data-session-id="sess-child-1"');
    expect(html).toContain('data-agent-name="Researcher"');
    expect(html).toContain('data-testid="swarm-agent-chat-back-to-main"');
    expect(html).toContain('data-testid="swarm-agent-chat"');
    expect(html).toContain('swarm-agent-chat-subtitle');
    expect(html).toContain('data-testid="swarm-agent-input"');
    expect(html).toContain('data-testid="swarm-agent-send"');
    expect(html).toContain('Research · claude-haiku-4-5 · Done');
    expect(html).toContain('Found pages.');
    expect(html).not.toContain('data-testid="main-chat-slot"');
  });

  it('shows the main conversation when the root agent is selected', () => {
    const html = render({ tab: 'chat', selectedAgentId: 'root' });
    expect(html).toContain('data-testid="main-chat-slot"');
    expect(html).not.toContain('data-testid="swarm-agent-result"');
    expect(html).not.toContain('data-testid="swarm-agent-chat-back-to-main"');
  });

  it('returns to the main conversation from the sub-agent pane via the back button', () => {
    const source = read('frontend/src/features/swarm/SwarmWorkbench.tsx');
    expect(source).toContain('data-testid="swarm-agent-chat-back-to-main"');
    expect(source).toContain('onClick={() => selectAgent(null)}');
    expect(source).toContain('swarmActions.selectAgent(swarmId, agentId)');
    expect(source).toContain('swarmActions.sendMessage(swarmId, text, { toAgentId: agentId })');
    expect(source).toContain('swarmActions.abortSwarm(swarmId)');
    expect(source).toContain('import { SwarmArtifactPreview } from');
  });

  it('handles a missing swarm id without crashing', () => {
    const html = render({ swarmId: null, tab: 'chat' });
    expect(html).not.toContain('data-testid="swarm-overview-sidebar"');
    expect(html).toContain('data-testid="swarm-overview-band"');
    expect(html).toContain('No agents yet');
    expect(html).toContain('data-testid="main-chat-slot"');
  });
});

describe('SW4 ChatDetailPage workbench integration', () => {
  it('replaces the standalone drawer and the composer strip with SwarmWorkbench', () => {
    const page = read('frontend/src/pages/ChatDetailPage.tsx');
    expect(page).toContain("import { SwarmWorkbench, type SwarmWorkbenchTab } from '@/features/swarm/SwarmWorkbench'");
    expect(page).toContain('<SwarmWorkbench');
    expect(page).toContain('mainChat={conversationPane}');
    expect(page).not.toContain('<SwarmDrawer');
    expect(page).not.toContain('<SwarmAgentStripHost');
    expect(page).not.toContain('SwarmDrawer');
    expect(page.match(/<MessageComposer\b/g)?.length).toBe(1);
    expect(page).toContain('data-testid="chat-swarm-toggle"');
    expect(page).toContain('data-testid="chat-swarm-notice"');
    expect(page).toContain('onSwarmCommand={handleSwarmCommand}');
    expect(page).toContain('selectedAgentId={activeSwarmChatAgentId}');
    expect(page).toContain('onSelectAgent={handleSelectSwarmAgent}');
    expect(page).toContain('showSwarmWorkbench');
  });

  it('keeps the plain conversation untouched when the session has no swarm', () => {
    const page = read('frontend/src/pages/ChatDetailPage.tsx');
    expect(page).toContain('{showSwarmWorkbench ? (');
    expect(page).toContain(') : (\n        conversationPane\n      )}');
    expect(page).toContain('data-testid="conversation-body"');
    expect(page).toContain('data-testid="conversation-composer-area"');
    expect(page).toContain('<ConversationTimeline');
    expect(page).toContain('<ConversationStatusBar');
  });

  it('renders a single swarm-navbar only through the workbench', () => {
    const page = read('frontend/src/pages/ChatDetailPage.tsx');
    const workbench = read('frontend/src/features/swarm/SwarmWorkbench.tsx');
    expect(page).not.toContain('swarm-navbar');
    expect(workbench.match(/data-testid="swarm-navbar"/g)?.length).toBe(1);
  });

  it('restores the sub-agent chat view when the swarm events fire with an agent id', () => {
    const page = read('frontend/src/pages/ChatDetailPage.tsx');
    expect(page).toContain('window.addEventListener(OPEN_SWARM_AGENT_EVENT, openAgent)');
    expect(page).toContain('window.addEventListener(SWARM_OPEN_EVENT, swarmOpen)');
    expect(page).toContain('setActiveSwarmChatAgentId(agent && !agent.parentAgentId ? null : detail.agentId)');
    expect(page).toContain('setSwarmOpen(true)');
    expect(page).toContain("setSwarmTab('chat')");
  });
});

describe('SW4 SwarmPanel has no broadcast controls', () => {
  it('renders only the overview header, counts and stop control', () => {
    const html = renderToStaticMarkup(
      createElement(SwarmPanel, {
        swarm: { id: 'sw1', title: 'Task', status: 'running' },
        agents: agents.map((entry) => ({ ...entry, parentAgentId: entry.parentAgentId ?? null })),
        onStop: () => {},
      }),
    );
    expect(html).toContain('data-testid="swarm-panel-summary"');
    expect(html).toContain('data-testid="swarm-stop"');
    expect(html).not.toContain('swarm-broadcast-input');
    expect(html).not.toContain('swarm-broadcast-send');
    expect(html).not.toContain('Broadcast');
  });
});
