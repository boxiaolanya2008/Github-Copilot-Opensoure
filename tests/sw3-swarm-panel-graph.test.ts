import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RightPanel } from '../frontend/src/features/rightPanel/RightPanel';
import { rightPanelStore } from '../frontend/src/stores/rightPanelStore';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

const RIGHT_PANEL_FILE = 'frontend/src/features/rightPanel/RightPanel.tsx';

describe('SW3 right panel has no swarm tab or graph view', () => {
  it('does not import or render SwarmTab and only exposes the persisted panel tabs', () => {
    const panel = read(RIGHT_PANEL_FILE);
    expect(panel).not.toContain('SwarmTab');
    expect(panel).not.toContain('SwarmDrawer');
    expect(panel).not.toContain('right-panel-swarm-tab');
    expect(panel).not.toContain('swarmView');
    expect(panel).not.toContain('data-panel-tab={swarmView');
    expect(panel).toContain('data-panel-tab={panel.activeTab}');
    expect(panel).toContain('panel.tabs.map((tab) =>');
  });

  it('renders only Files, Changes, Terminal and Context tabs', () => {
    rightPanelStore.setState({ isOpen: true, activeTab: 'files', width: 420 });
    const markup = renderToStaticMarkup(createElement(RightPanel, {}));
    for (const label of ['Files', 'Changes', 'Terminal', 'Context']) {
      expect(markup).toContain(`title="${label}"`);
    }
    expect(markup).not.toContain('title="Swarm"');
    expect(markup).not.toContain('data-testid="right-panel-swarm-tab"');
    expect(markup).toContain('data-panel-tab="files"');
    expect(markup).not.toContain('Agent graph');
    rightPanelStore.setState({ isOpen: false });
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
});
