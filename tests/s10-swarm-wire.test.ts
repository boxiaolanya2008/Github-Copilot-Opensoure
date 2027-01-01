import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SwarmDrawer, SwarmEmptyState, SwarmTab } from '../frontend/src/features/swarm/SwarmDrawer';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

describe('S10 swarm wiring contracts', () => {
  it('wires /swarm and /swarm-stop in ChatDetailPage through onSwarmCommand', () => {
    const source = read('frontend/src/pages/ChatDetailPage.tsx');
    expect(source).toContain('onSwarmCommand');
    expect(source).toContain('startSwarm');
    expect(source).toContain('abortSwarm');
    expect(source).toContain("parsed.command === '/swarm-stop'");
    expect(source).toContain('parsed.count');
    expect(source).toContain('parsed.name');
    expect(source).toContain('SwarmDrawer');
    expect(source).toContain('readSessionSwarmId');
    expect(source).toContain('swarmId');
    expect(source).toContain('chat-swarm-toggle');
    expect(source).toContain('chat-swarm-notice');
    expect(source).toContain('rightPanelStore.getState().isOpen');
  });

  it('exposes the swarm tab in RightPanel without changing the persisted tab list', () => {
    const panel = read('frontend/src/features/rightPanel/RightPanel.tsx');
    expect(panel).toContain("import { SwarmTab } from '@/features/swarm/SwarmDrawer'");
    expect(panel).toContain('SwarmTab');
    expect(panel).toContain("data-panel-tab={swarmView ? 'swarm' : panel.activeTab}");
    expect(panel).toContain('right-panel-swarm-tab');
    expect(panel).toContain('Swarm');
    const store = read('frontend/src/stores/rightPanelStore.ts');
    expect(store).toContain('RIGHT_PANEL_TABS');
    expect(store).not.toMatch(/RIGHT_PANEL_ERRORS|TODO/);
  });

  it('keeps SwarmDrawer as a closable, Esc-dismissable 520px drawer with a collapsible graph', () => {
    const source = read('frontend/src/features/swarm/SwarmDrawer.tsx');
    expect(source).toContain('SWARM_DRAWER_WIDTH = 520');
    expect(source).toContain("event.key === 'Escape'");
    expect(source).toContain('onClose?.()');
    expect(source).toContain('Swarm · {agentCountLabel}');
    expect(source).toContain('data-testid="swarm-drawer"');
    expect(source).toContain('data-testid="swarm-drawer-graph-toggle"');
    expect(source).toContain('swarm-drawer-graph');
    expect(source).toContain("import.meta.glob");
    expect(source).toContain('SwarmPanel');
    expect(source).toContain('SwarmGraph');
  });
});

describe('SwarmDrawer rendering', () => {
  it('renders the empty state without a swarm store', () => {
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
