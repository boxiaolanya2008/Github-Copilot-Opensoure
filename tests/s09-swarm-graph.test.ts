import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  collectActiveSwarmPath,
  computeSwarmLevels,
  layoutSwarmGraph,
  NODE_HEIGHT,
  NODE_WIDTH,
  type SwarmAgentEdge,
  type SwarmAgentNode,
  type SwarmGraphData,
} from '../frontend/src/features/swarm/swarmLayout';
import {
  SWARM_STATUS_COLORS,
  SWARM_STATUS_LABELS,
  SwarmGraph,
} from '../frontend/src/features/swarm/SwarmGraph';

function makeAgent(index: number, depth: number, parentAgentId?: string): SwarmAgentNode {
  const statuses: SwarmAgentNode['status'][] = ['running', 'done', 'error', 'idle'];
  return {
    id: `agent-${index}`,
    name: `Agent ${index}`,
    role: depth === 0 ? 'Lead' : 'Worker',
    status: statuses[index % statuses.length],
    depth,
    parentAgentId,
  };
}

function makeGraphFromParents(pairs: Array<[string, string | undefined]>, statusById: Record<string, SwarmAgentNode['status']> = {}): SwarmGraphData {
  const depthOf = new Map<string, number>();
  const depth = (id: string): number => {
    if (depthOf.has(id)) return depthOf.get(id) as number;
    const pair = pairs.find(([nodeId]) => nodeId === id);
    const parent = pair?.[1];
    const value = parent ? depth(parent) + 1 : 0;
    depthOf.set(id, value);
    return value;
  };
  const nodes = pairs.map(([id, parent], index) => ({
    id,
    name: id,
    role: parent ? 'Worker' : 'Lead',
    status: statusById[id] ?? (index === 0 ? 'running' : 'done'),
    depth: depth(id),
    parentAgentId: parent ?? null,
  }));
  const edges: SwarmAgentEdge[] = pairs
    .filter(([, parent]) => Boolean(parent))
    .map(([id, parent]) => ({ from: parent as string, to: id }));
  return { nodes, edges };
}

function overlapArea(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const overlapX = Math.min(a.x + NODE_WIDTH, b.x + NODE_WIDTH) - Math.max(a.x, b.x);
  const overlapY = Math.min(a.y + NODE_HEIGHT, b.y + NODE_HEIGHT) - Math.max(a.y, b.y);
  return overlapX > 0 && overlapY > 0 ? overlapX * overlapY : 0;
}

function assertAllPairsDisjoint(nodes: Array<{ id: string; x: number; y: number }>): void {
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      expect(
        overlapArea(nodes[i], nodes[j]),
        `${nodes[i].id} overlaps ${nodes[j].id}`,
      ).toBe(0);
    }
  }
}

describe('S09 layoutSwarmGraph', () => {
  it('places a single root node centered in its level', () => {
    const graph = makeGraphFromParents([['root', undefined]]);
    const layout = layoutSwarmGraph(graph, { width: 800, height: 400 });
    expect(layout.nodes).toHaveLength(1);
    expect(layout.nodes[0].level).toBe(0);
    expect(layout.nodes[0].x).toBeCloseTo((800 - NODE_WIDTH) / 2, 1);
    expect(layout.nodes[0].y).toBeGreaterThanOrEqual(0);
    expect(layout.nodes[0].y + NODE_HEIGHT).toBeLessThanOrEqual(layout.height);
    expect(layout.edges).toHaveLength(0);
  });

  it('lays out a multi-level tree by depth with children below parents and no overlap', () => {
    const graph = makeGraphFromParents([
      ['root', undefined],
      ['a', 'root'],
      ['b', 'root'],
      ['c', 'root'],
      ['a1', 'a'],
      ['a2', 'a'],
      ['b1', 'b'],
      ['c1', 'c'],
      ['c2', 'c'],
    ]);
    const layout = layoutSwarmGraph(graph, { width: 960, height: 560 });
    expect(layout.nodes).toHaveLength(9);
    expect(layout.edges).toHaveLength(8);

    const levels = computeSwarmLevels(graph.nodes);
    expect(levels.get('root')).toBe(0);
    expect(levels.get('a')).toBe(1);
    expect(levels.get('b')).toBe(1);
    expect(levels.get('a1')).toBe(2);
    expect(levels.get('c2')).toBe(2);

    const byId = new Map(layout.nodes.map((node) => [node.id, node]));
    expect(byId.get('root')!.level).toBe(0);
    for (const child of ['a', 'b', 'c']) {
      expect(byId.get(child)!.level).toBe(1);
      expect(byId.get(child)!.y).toBeGreaterThan(byId.get('root')!.y);
    }
    for (const leaf of ['a1', 'a2', 'b1', 'c1', 'c2']) {
      expect(byId.get(leaf)!.level).toBe(2);
      expect(byId.get(leaf)!.y).toBeGreaterThan(byId.get('a')!.y);
    }
    assertAllPairsDisjoint(layout.nodes);

    const edge = layout.edges.find((item) => item.from === 'root' && item.to === 'a')!;
    const rootPos = byId.get('root')!;
    expect(edge.x1).toBeCloseTo(rootPos.x + NODE_WIDTH / 2, 1);
    expect(edge.y1).toBeCloseTo(rootPos.y + NODE_HEIGHT, 1);
    expect(edge.y2).toBeCloseTo(byId.get('a')!.y, 1);
    for (const item of layout.edges) {
      for (const value of [item.x1, item.y1, item.x2, item.y2]) {
        expect(Number.isFinite(value)).toBe(true);
      }
    }
  });

  it('handles 30 agents across several depths without overlap and with legal coordinates', () => {
    const pairs: Array<[string, string | undefined]> = [['agent-0', undefined]];
    for (let i = 1; i < 30; i += 1) {
      const parentIndex = i <= 4 ? 0 : Math.max(1, Math.min(i - 1, 4 + ((i - 5) % 5) + 1));
      pairs.push([`agent-${i}`, `agent-${parentIndex}`]);
    }
    const graph = makeGraphFromParents(pairs);
    expect(graph.nodes).toHaveLength(30);

    const size = { width: 1200, height: 720 };
    const layout = layoutSwarmGraph(graph, size);
    expect(layout.nodes).toHaveLength(30);
    expect(new Set(layout.nodes.map((node) => node.id)).size).toBe(30);

    for (const node of layout.nodes) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.y).toBeGreaterThanOrEqual(0);
      expect(node.x + NODE_WIDTH).toBeLessThanOrEqual(layout.width + 0.01);
      expect(node.y + NODE_HEIGHT).toBeLessThanOrEqual(layout.height + 0.01);
      expect(node.level).toBeGreaterThanOrEqual(0);
    }
    assertAllPairsDisjoint(layout.nodes);
    expect(layout.width).toBeGreaterThanOrEqual(size.width);
  });

  it('ignores edges that reference unknown agents and survives cycles', () => {
    const graph: SwarmGraphData = {
      nodes: [
        { id: 'a', name: 'A', role: 'Lead', status: 'running', parentAgentId: 'b' },
        { id: 'b', name: 'B', role: 'Worker', status: 'done', parentAgentId: 'a' },
      ],
      edges: [
        { from: 'a', to: 'b' },
        { from: 'a', to: 'missing' },
      ],
    };
    const layout = layoutSwarmGraph(graph, { width: 640, height: 360 });
    expect(layout.nodes).toHaveLength(2);
    expect(layout.edges).toHaveLength(1);
    expect(layout.edges[0].from).toBe('a');
    expect(layout.edges[0].to).toBe('b');
  });

  it('returns an empty layout for an empty graph', () => {
    const layout = layoutSwarmGraph({ nodes: [], edges: [] }, { width: 500, height: 300 });
    expect(layout.nodes).toEqual([]);
    expect(layout.edges).toEqual([]);
    expect(layout.width).toBe(500);
    expect(layout.height).toBe(300);
  });
});

describe('S09 active path highlighting helper', () => {
  it('walks from the active agent up to the root collecting nodes and edges', () => {
    const graph = makeGraphFromParents([
      ['root', undefined],
      ['mid', 'root'],
      ['leaf', 'mid'],
      ['other', 'root'],
    ]);
    const path = collectActiveSwarmPath(graph.nodes, 'leaf');
    expect([...path.nodeIds].sort()).toEqual(['leaf', 'mid', 'root']);
    expect([...path.edgeKeys].sort()).toEqual(['mid->leaf', 'root->mid']);
    expect(path.nodeIds.has('other')).toBe(false);
  });

  it('returns an empty path when no agent is active', () => {
    const graph = makeGraphFromParents([['root', undefined], ['child', 'root']]);
    const path = collectActiveSwarmPath(graph.nodes, null);
    expect(path.nodeIds.size).toBe(0);
    expect(path.edgeKeys.size).toBe(0);
  });
});

describe('S09 SwarmGraph rendering', () => {
  const graph = makeGraphFromParents(
    [
      ['root', undefined],
      ['planner', 'root'],
      ['coder', 'root'],
      ['qa', 'coder'],
    ],
    { root: 'running', coder: 'running', planner: 'done', qa: 'error' },
  );

  const html = renderToStaticMarkup(
    createElement(SwarmGraph, { graph, activeAgentId: 'coder' }),
  );

  it('renders the graph container, legend, total and zoom controls', () => {
    expect(html).toContain('data-testid="swarm-graph"');
    expect(html).toContain('data-testid="swarm-graph-total"');
    expect(html).toContain('4 agents');
    expect(html).toContain('data-testid="swarm-graph-zoom-in"');
    expect(html).toContain('data-testid="swarm-graph-zoom-out"');
    expect(html).toContain('data-testid="swarm-graph-reset"');
    for (const label of Object.values(SWARM_STATUS_LABELS)) {
      expect(html).toContain(label);
    }
    for (const color of Object.values(SWARM_STATUS_COLORS)) {
      expect(html).toContain(color);
    }
  });

  it('renders every agent node with its testid, status and role', () => {
    for (const node of graph.nodes) {
      expect(html).toContain(`data-testid="swarm-graph-node-${node.id}"`);
      expect(html).toContain(`data-testid="swarm-graph-node-${node.id}" data-status="${node.status}"`);
    }
    expect(html).toContain('>Lead<');
    expect(html).toContain('>Worker<');
    expect(html).toContain(SWARM_STATUS_COLORS.running);
    expect(html).toContain(SWARM_STATUS_COLORS.done);
    expect(html).toContain(SWARM_STATUS_COLORS.error);
    expect(html).toContain(SWARM_STATUS_COLORS.idle);
  });

  it('renders parent→child edges with arrows and highlights the active path', () => {
    for (const edge of graph.edges) {
      expect(html).toContain(`data-testid="swarm-graph-edge-${edge.from}-${edge.to}"`);
    }
    expect(html).toContain('marker-end="url(#swarm-arrow-');
    expect(html).toContain('data-testid="swarm-graph-node-coder" data-status="running" data-level="1" data-active="true"');
    expect(html).toContain('data-testid="swarm-graph-edge-root-coder" data-active="true"');
    const activeEdges = html.match(/data-active="true"/g) ?? [];
    // node coder, edge root->coder, and the active arrow marker url count separately; at least node + edge are marked
    expect(activeEdges.length).toBeGreaterThanOrEqual(2);
  });

  it('wires node clicks to onSelectAgent through source code', () => {
    const source = loadSwarmSource('SwarmGraph.tsx');
    expect(source).toContain('onSelectAgent?: (agentId: string) => void');
    expect(source).toContain('onSelectAgent?.(id)');
    expect(source).toContain('onClick={() => selectNode(placed.id)}');
    expect(source).toContain('data-testid={`swarm-graph-node-${placed.id}`}');
    expect(source).toContain('onWheel={handleWheel}');
    expect(source).toContain('onPointerDown={handlePointerDown}');
  });
});

function loadSwarmSource(fileName: string): string {
  const url = new URL(`../frontend/src/features/swarm/${fileName}`, import.meta.url);
  return readFileSync(fileURLToPath(url), 'utf8').replace(/\r\n/g, '\n');
}
