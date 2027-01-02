import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  COMPACT_HORIZONTAL_GAP,
  layoutSwarmGraph,
  NODE_WIDTH,
  type SwarmAgentNode,
  type SwarmGraphData,
} from '../frontend/src/features/swarm/swarmLayout';
import { SwarmGraph } from '../frontend/src/features/swarm/SwarmGraph';

function makeNode(id: string, status: SwarmAgentNode['status'], parentAgentId?: string): SwarmAgentNode {
  return { id, name: id, role: parentAgentId ? 'Worker' : 'Lead', status, parentAgentId: parentAgentId ?? null };
}

describe('SW3 SwarmGraph live states', () => {
  const graph: SwarmGraphData = {
    nodes: [
      makeNode('root', 'running'),
      makeNode('worker', 'done', 'root'),
      makeNode('failed', 'error', 'root'),
    ],
    edges: [
      { from: 'root', to: 'worker' },
      { from: 'root', to: 'failed' },
    ],
  };
  const html = renderToStaticMarkup(createElement(SwarmGraph, { graph, activeAgentId: 'root' }));

  it('renders a pulsing animation and status text for running nodes', () => {
    expect(html).toContain('<animate attributeName="r"');
    expect(html).toContain('swarm-graph-node-status-root');
    expect(html).toContain('swarm-graph-node-status-worker');
    expect(html).toContain('>Running<');
    expect(html).toContain('>Done<');
    expect(html).toContain('>Error<');
    const animates = html.match(/<animate /g) ?? [];
    expect(animates.length).toBeGreaterThanOrEqual(2);
  });

  it('keeps status data attributes and wraps legend counts with a testid', () => {
    expect(html).toContain('data-testid="swarm-graph-node-root" data-status="running"');
    expect(html).toContain('data-testid="swarm-graph-node-worker" data-status="done"');
    expect(html).toContain('data-testid="swarm-graph-node-failed" data-status="error"');
    expect(html).toContain('data-testid="swarm-graph-status-counts"');
    expect(html).toContain('Running (1)');
    expect(html).toContain('Done (1)');
    expect(html).toContain('Error (1)');
  });

  it('shows an empty state when there are no agents', () => {
    const emptyHtml = renderToStaticMarkup(createElement(SwarmGraph, { graph: { nodes: [], edges: [] } }));
    expect(emptyHtml).toContain('data-testid="swarm-graph-empty"');
    expect(emptyHtml).toContain('No agents yet');
    expect(emptyHtml).toContain('0 agents');
    expect(emptyHtml).not.toContain('swarm-graph-node-status-');
  });

  it('grows the viewBox width and allows horizontal scrolling for wide layouts', () => {
    const nodes: SwarmAgentNode[] = [makeNode('root', 'running')];
    const edges = [];
    for (let i = 0; i < 8; i += 1) {
      nodes.push(makeNode(`child-${i}`, 'done', 'root'));
      edges.push({ from: 'root', to: `child-${i}` });
    }
    const wide = renderToStaticMarkup(createElement(SwarmGraph, { graph: { nodes, edges }, width: 960, height: 560 }));
    const expectedWidth = 32 * 2 + 8 * NODE_WIDTH + 7 * COMPACT_HORIZONTAL_GAP;
    expect(expectedWidth).toBeGreaterThan(960);
    expect(wide).toContain(`viewBox="0 0 ${expectedWidth} ${layoutSwarmGraph({ nodes, edges }, { width: 960, height: 560 }).height}"`);
    expect(wide).toContain('overflow-x:auto');
    expect(wide).toContain(`min-width:${expectedWidth}px`);
  });

  it('compacts spacing once a row holds more than five nodes without overlap', () => {
    const nodes: SwarmAgentNode[] = [makeNode('root', 'running')];
    const edges = [];
    for (let i = 0; i < 7; i += 1) {
      nodes.push(makeNode(`child-${i}`, 'done', 'root'));
      edges.push({ from: 'root', to: `child-${i}` });
    }
    const layout = layoutSwarmGraph({ nodes, edges }, { width: 600, height: 400 });
    const row = layout.nodes.filter((node) => node.level === 1).sort((a, b) => a.x - b.x);
    expect(row).toHaveLength(7);
    for (let i = 1; i < row.length; i += 1) {
      expect(row[i].x - row[i - 1].x).toBeGreaterThanOrEqual(NODE_WIDTH);
    }
    expect(layout.width).toBe(32 * 2 + 7 * NODE_WIDTH + 6 * COMPACT_HORIZONTAL_GAP);
  });
});
