import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SwarmDrawer, SwarmEmptyState, SwarmTab } from '../frontend/src/features/swarm/SwarmDrawer';

vi.mock('../frontend/src/stores/swarmStore', () => ({
  swarmStore: {
    getState: () => ({
      swarms: {},
      agents: {},
      messagesByAgent: {},
      graphBySwarm: {},
      activeSwarmId: null,
      activeAgentId: null,
      loading: false,
      error: null,
    }),
    subscribe: () => () => {},
  },
  swarmActions: {
    loadSwarms: () => Promise.resolve(),
    startSwarm: () => Promise.resolve(null),
    abortSwarm: () => Promise.resolve(),
    selectAgent: () => {},
    sendMessage: () => Promise.resolve(null),
    refreshSwarm: () => Promise.resolve(),
  },
}));

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

describe('S10 swarm wiring contracts', () => {
  it('wires /swarm and /swarm-stop in ChatDetailPage through onSwarmCommand', () => {
    const source = read('frontend/src/pages/ChatDetailPage.tsx');
    expect(source).toContain('onSwarmCommand={handleSwarmCommand}');
    expect(source).toContain('swarmActions');
    expect(source).toContain('startSwarm');
    expect(source).toContain('abortSwarm');
    expect(source).toContain("parsed.command === '/swarm-stop'");
    expect(source).toContain('parsed.count');
    expect(source).toContain('parsed.name');
    expect(source).toContain('readSessionSwarmId');
    expect(source).toContain('.swarmId');
    expect(source).toContain('chat-swarm-toggle');
    expect(source).toContain('chat-swarm-notice');
    expect(source).toContain('rightPanelStore.getState().isOpen');
    expect(source).toContain('Could not start the swarm');
  });

  it('mounts the swarm workbench instead of the standalone drawer', () => {
    const source = read('frontend/src/pages/ChatDetailPage.tsx');
    expect(source).toContain("import { SwarmWorkbench, type SwarmWorkbenchTab } from '@/features/swarm/SwarmWorkbench'");
    expect(source).toContain('<SwarmWorkbench');
    expect(source).toContain('mainChat={conversationPane}');
    expect(source).not.toContain('<SwarmDrawer');
    expect(source).not.toContain('<SwarmAgentStripHost');
  });

  it('listens for the S12 tool card and S13 context menu swarm events', () => {
    const source = read('frontend/src/pages/ChatDetailPage.tsx');
    expect(source).toContain("import { OPEN_SWARM_AGENT_EVENT } from '@/features/conversation'");
    expect(source).toContain("const SWARM_OPEN_EVENT = 'copilot:swarm-open'");
    expect(source).toContain('window.addEventListener(OPEN_SWARM_AGENT_EVENT, openAgent)');
    expect(source).toContain('window.addEventListener(SWARM_OPEN_EVENT, swarmOpen)');
    expect(source).toContain('window.removeEventListener(OPEN_SWARM_AGENT_EVENT, openAgent)');
    expect(source).toContain('window.removeEventListener(SWARM_OPEN_EVENT, swarmOpen)');
    expect(source).toContain('swarmActions.selectAgent(targetSwarmId, detail.agentId)');
    expect(source).toContain('swarmActions.refreshSwarm(targetSwarmId)');
    expect(source).toContain('setSwarmIdOverride(targetSwarmId)');
    expect(source).toContain('setSwarmOpen(true)');
    expect(source).toContain('resolveSwarmIdForAgent');
  });

  it('exposes the swarm tab in RightPanel without changing the persisted tab list', () => {
    const panel = read('frontend/src/features/rightPanel/RightPanel.tsx');
    expect(panel).toContain("import { SwarmTab } from '@/features/swarm/SwarmDrawer'");
    expect(panel).toContain('SwarmTab');
    expect(panel).toContain("data-panel-tab={swarmView ? 'swarm' : panel.activeTab}");
    expect(panel).toContain('right-panel-swarm-tab');
    expect(panel).toContain('Swarm');
  });

  it('keeps one MessageComposer in conversation-composer-area and no swarm strip above it', () => {
    const source = read('frontend/src/pages/ChatDetailPage.tsx');
    const composerArea = source.indexOf('data-testid="conversation-composer-area"');
    const composer = source.indexOf('<MessageComposer');
    expect(composerArea).toBeGreaterThan(-1);
    expect(composer).toBeGreaterThan(composerArea);
    expect(source.match(/<MessageComposer\b/g)?.length).toBe(1);
    expect(source).not.toContain('Broadcast to all agents');
    expect(source).not.toContain("toAgentId: 'all'");
  });

  it('keeps the agent overview and selection inside the workbench', () => {
    const workbench = read('frontend/src/features/swarm/SwarmWorkbench.tsx');
    expect(workbench).toContain('data-testid="swarm-overview-sidebar"');
    expect(workbench).toContain('data-testid={`swarm-agent-item-${agent.id}`}');
    expect(workbench).toContain('swarmActions.selectAgent(swarmId, agentId)');
    expect(workbench).toContain('data-testid="swarm-agent-chat-back-to-main"');
    expect(workbench).not.toContain('Broadcast');
    expect(workbench).not.toContain("toAgentId: 'all'");
  });

  it('keeps SwarmDrawer as a closable, Esc-dismissable 520px drawer with static S07/S08/S09 imports', () => {
    const source = read('frontend/src/features/swarm/SwarmDrawer.tsx');
    expect(source).toContain('SWARM_DRAWER_WIDTH = 520');
    expect(source).toContain("event.key === 'Escape'");
    expect(source).toContain('onClose?.()');
    expect(source).toContain('Swarm · {agentCountLabel}');
    expect(source).toContain('data-testid="swarm-drawer"');
    expect(source).toContain('data-testid="swarm-drawer-graph-toggle"');
    expect(source).toContain('swarm-drawer-graph');
    expect(source).toContain("import { swarmActions, swarmStore } from '@/stores/swarmStore'");
    expect(source).toContain("import { SwarmPanel } from './SwarmPanel'");
    expect(source).toContain("import { SwarmGraph } from './SwarmGraph'");
    expect(source).not.toContain('import.meta.glob');
    expect(source).not.toContain('SwarmAgentView');
    expect(source).not.toContain('getSwarmRuntime');
    expect(source).not.toContain("toAgentId: 'all'");
    expect(source).toContain('swarm-action-error');
  });
});

describe('SwarmDrawer rendering', () => {
  it('renders the empty state without an active swarm', () => {
    const html = renderToStaticMarkup(createElement(SwarmDrawer, {}));
    expect(html).toContain('data-testid="swarm-drawer"');
    expect(html).toContain('Swarm · 0 agents');
    expect(html).toContain('data-testid="swarm-drawer-close"');
    expect(html).toContain('data-testid="swarm-empty"');
    expect(html).toContain('No swarm yet');
    expect(html).toContain('Start a swarm with /swarm followed by a task.');
    expect(html).toContain('width:520px');
  });

  it('renders the empty state on its own for the right panel tab', () => {
    const html = renderToStaticMarkup(createElement(SwarmTab, {}));
    expect(html).toContain('data-testid="swarm-tab"');
    expect(html).toContain('Agent graph');
    expect(html).toContain('No swarm yet');
    const empty = renderToStaticMarkup(createElement(SwarmEmptyState));
    expect(empty).toContain('No swarm yet');
  });
});
