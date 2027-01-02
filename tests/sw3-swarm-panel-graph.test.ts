import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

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
      account: null,
    }),
    subscribe: () => () => {},
  },
  swarmActions: {
    loadSwarms: () => Promise.resolve(),
    abortSwarm: () => Promise.resolve(),
    selectAgent: () => {},
    sendMessage: () => Promise.resolve(null),
  },
}));

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

const SWARM_PANEL_FILE = 'frontend/src/features/swarm/SwarmPanel.tsx';
const SWARM_DRAWER_FILE = 'frontend/src/features/swarm/SwarmDrawer.tsx';
const SWARM_WORKBENCH_FILE = 'frontend/src/features/swarm/SwarmWorkbench.tsx';
const CHAT_DETAIL_FILE = 'frontend/src/pages/ChatDetailPage.tsx';
const RIGHT_PANEL_FILE = 'frontend/src/features/rightPanel/RightPanel.tsx';

describe('SW3 swarm panel is overview-only (no duplicated Main chat)', () => {
  it('SwarmPanel does not render the agent chat, the agent list or broadcast controls', async () => {
    const { SwarmPanel } = await import('../frontend/src/features/swarm/SwarmPanel');
    const html = renderToStaticMarkup(
      createElement(SwarmPanel, {
        swarmId: 'sw1',
        swarm: { id: 'sw1', title: 'Task', status: 'running' },
        agents: [
          { id: 'a1', parentAgentId: null, name: 'Lead', role: 'orchestrator', status: 'running' },
          { id: 'a2', parentAgentId: 'a1', name: 'Worker', role: 'worker', status: 'done' },
        ],
        activeAgentId: 'a2',
      }),
    );
    expect(html).toContain('data-testid="swarm-panel-summary"');
    expect(html).not.toContain('data-testid="swarm-agent-chat"');
    expect(html).not.toContain('data-testid="swarm-agent-list"');
    expect(html).not.toContain('data-testid="swarm-agent-input"');
    expect(html).not.toContain('data-testid="swarm-broadcast-input"');
    expect(html).not.toContain('data-testid="swarm-broadcast-send"');
    expect(html).not.toContain('messagesByAgent');
  });

  it('SwarmPanel source has no SwarmAgentChat import and no 520px chat split', () => {
    const source = read(SWARM_PANEL_FILE);
    expect(source).not.toContain('SwarmAgentChat');
    expect(source).not.toContain('swarm-agent-chat');
    expect(source).not.toContain('swarm-agent-list');
    expect(source).not.toContain('Broadcast');
    expect(source).toContain('SwarmGraph');
    expect(source).toContain('data-testid="swarm-panel-graph"');
  });

  it('SwarmDrawer stays exported for the right panel and the workbench replaces it in ChatDetailPage', async () => {
    const { SwarmDrawer } = await import('../frontend/src/features/swarm/SwarmDrawer');
    const html = renderToStaticMarkup(createElement(SwarmDrawer, {}));
    expect(html).toContain('data-testid="swarm-drawer"');
    expect(html).toContain('data-testid="swarm-drawer-title"');
    expect(html).toContain('data-testid="swarm-drawer-close"');
    expect(html).toContain('data-testid="swarm-drawer-graph-toggle"');
    expect(html).toContain('data-testid="swarm-empty"');
    expect(html).not.toContain('data-testid="swarm-agent-chat"');
    const source = read(SWARM_DRAWER_FILE);
    expect(source).toContain('data-testid="swarm-drawer-graph"');
    expect(source).not.toContain('SwarmAgentChat');
    expect(source).not.toContain('SwarmAgentList');

    const page = read(CHAT_DETAIL_FILE);
    expect(page).toContain("import { SwarmWorkbench, type SwarmWorkbenchTab } from '@/features/swarm/SwarmWorkbench'");
    expect(page).toContain('<SwarmWorkbench');
    expect(page).not.toContain('<SwarmDrawer');
    expect(page).not.toContain('<SwarmAgentStripHost');
    const workbench = read(SWARM_WORKBENCH_FILE);
    expect(workbench).toContain('data-testid="swarm-navbar"');
    expect(workbench).toContain('data-testid="swarm-overview-sidebar"');
    expect(workbench).toContain('<SwarmGraph');
  });

  it('SwarmTab renders the standalone graph view and selects agents on click', async () => {
    const { SwarmTab } = await import('../frontend/src/features/swarm/SwarmDrawer');
    const html = renderToStaticMarkup(createElement(SwarmTab, {}));
    expect(html).toContain('data-testid="swarm-tab"');
    expect(html).toContain('data-testid="swarm-tab-graph-toggle"');
    expect(html).toContain('data-testid="swarm-empty"');
    expect(html).not.toContain('data-testid="swarm-agent-chat"');
    const source = read(SWARM_DRAWER_FILE);
    expect(source).toContain('data-testid="swarm-tab-graph"');
    expect(source).toContain('SwarmGraph');
    expect(source).toContain('swarmActions.selectAgent(swarmId, agentId)');
    expect(source).not.toContain('messagesByAgent');
  });
});

describe('SW3 right panel tab bar scrollbar fix', () => {
  it('hides the native scrollbar on the tablist while keeping horizontal scrolling', () => {
    const panel = read(RIGHT_PANEL_FILE);
    expect(panel).toContain('role="tablist"');
    expect(panel).toContain('overflow-x-auto');
    expect(panel).toContain('scrollbarWidth');
    expect(panel).toMatch(/scrollbarWidth:\s*'none'/);
    expect(panel).toMatch(/msOverflowStyle:\s*'none'/);
    expect(panel).toContain('[&::-webkit-scrollbar]:hidden');
  });

  it('keeps the swarm tab and data-panel-tab wiring unchanged', () => {
    const panel = read(RIGHT_PANEL_FILE);
    expect(panel).toContain('data-testid="right-panel-swarm-tab"');
    expect(panel).toContain("data-panel-tab={swarmView ? 'swarm' : panel.activeTab}");
    expect(panel).toContain("import { SwarmTab } from '@/features/swarm/SwarmDrawer'");
    expect(panel).toContain('<SwarmTab />');
  });
});
