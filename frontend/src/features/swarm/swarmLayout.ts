export type SwarmAgentStatus = 'running' | 'done' | 'error' | 'idle' | 'aborted';

export interface SwarmAgentNode {
  id: string;
  name: string;
  role: string;
  status: SwarmAgentStatus;
  depth?: number;
  parentAgentId?: string | null;
}

export interface SwarmAgentEdge {
  from: string;
  to: string;
}

export interface SwarmGraphData {
  nodes: SwarmAgentNode[];
  edges: SwarmAgentEdge[];
}

export interface SwarmGraphSize {
  width: number;
  height: number;
}

export interface SwarmLayoutNode {
  id: string;
  x: number;
  y: number;
  level: number;
}

export interface SwarmLayoutEdge {
  from: string;
  to: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface SwarmLayoutResult {
  width: number;
  height: number;
  nodes: SwarmLayoutNode[];
  edges: SwarmLayoutEdge[];
}

export const NODE_WIDTH = 160;
export const NODE_HEIGHT = 56;
export const HORIZONTAL_GAP = 24;
export const COMPACT_HORIZONTAL_GAP = 14;
export const VERTICAL_GAP = 72;
export const LAYOUT_PADDING = 32;

const round2 = (value: number) => Math.round(value * 100) / 100;

export function computeSwarmLevels(nodes: SwarmAgentNode[]): Map<string, number> {
  const ids = new Set(nodes.map((node) => node.id));
  const childrenByParent = new Map<string, string[]>();
  const roots: string[] = [];
  for (const node of nodes) {
    const parent = node.parentAgentId;
    if (parent && parent !== node.id && ids.has(parent)) {
      const list = childrenByParent.get(parent) ?? [];
      list.push(node.id);
      childrenByParent.set(parent, list);
    } else {
      roots.push(node.id);
    }
  }

  const levels = new Map<string, number>();
  const assign = (startIds: string[]) => {
    let frontier = startIds.filter((id) => !levels.has(id));
    let level = 0;
    while (frontier.length > 0) {
      const next: string[] = [];
      for (const id of frontier) {
        if (levels.has(id)) continue;
        levels.set(id, level);
        for (const child of childrenByParent.get(id) ?? []) {
          if (!levels.has(child)) next.push(child);
        }
      }
      frontier = next;
      level += 1;
    }
  };

  assign(roots);
  for (const node of nodes) {
    if (!levels.has(node.id)) assign([node.id]);
  }
  return levels;
}

export function layoutSwarmGraph(
  graph: Pick<SwarmGraphData, 'nodes'> & { edges?: SwarmAgentEdge[] },
  size: SwarmGraphSize,
): SwarmLayoutResult {
  const nodes = graph.nodes ?? [];
  const edges = graph.edges ?? [];
  const requestedWidth = Math.max(NODE_WIDTH + LAYOUT_PADDING * 2, Number.isFinite(size.width) ? size.width : 0);
  const requestedHeight = Math.max(NODE_HEIGHT + LAYOUT_PADDING * 2, Number.isFinite(size.height) ? size.height : 0);

  if (nodes.length === 0) {
    return { width: requestedWidth, height: requestedHeight, nodes: [], edges: [] };
  }

  const levels = computeSwarmLevels(nodes);
  const rows = new Map<number, SwarmAgentNode[]>();
  let maxLevel = 0;
  for (const node of nodes) {
    const level = levels.get(node.id) ?? 0;
    maxLevel = Math.max(maxLevel, level);
    const row = rows.get(level) ?? [];
    row.push(node);
    rows.set(level, row);
  }

  let widestRow = 1;
  for (const row of rows.values()) widestRow = Math.max(widestRow, row.length);
  const horizontalGap = widestRow > 5 ? COMPACT_HORIZONTAL_GAP : HORIZONTAL_GAP;
  const minWidthForRow = LAYOUT_PADDING * 2 + widestRow * NODE_WIDTH + (widestRow - 1) * horizontalGap;
  const width = Math.max(requestedWidth, minWidthForRow);
  const height = Math.max(
    requestedHeight,
    LAYOUT_PADDING * 2 + (maxLevel + 1) * NODE_HEIGHT + maxLevel * VERTICAL_GAP,
  );

  const positioned = new Map<string, SwarmLayoutNode>();
  const layoutNodes: SwarmLayoutNode[] = [];
  const innerWidth = width - LAYOUT_PADDING * 2 - NODE_WIDTH;
  for (let level = 0; level <= maxLevel; level += 1) {
    const row = rows.get(level) ?? [];
    const y = LAYOUT_PADDING + level * (NODE_HEIGHT + VERTICAL_GAP);
    row.forEach((node, index) => {
      const x =
        row.length === 1
          ? (width - NODE_WIDTH) / 2
          : LAYOUT_PADDING + (innerWidth * index) / (row.length - 1);
      const placed: SwarmLayoutNode = { id: node.id, x: round2(x), y: round2(y), level };
      positioned.set(node.id, placed);
      layoutNodes.push(placed);
    });
  }

  const layoutEdges: SwarmLayoutEdge[] = [];
  for (const edge of edges) {
    const from = positioned.get(edge.from);
    const to = positioned.get(edge.to);
    if (!from || !to) continue;
    layoutEdges.push({
      from: edge.from,
      to: edge.to,
      x1: round2(from.x + NODE_WIDTH / 2),
      y1: round2(from.y + NODE_HEIGHT),
      x2: round2(to.x + NODE_WIDTH / 2),
      y2: round2(to.y),
    });
  }

  return { width: round2(width), height: round2(height), nodes: layoutNodes, edges: layoutEdges };
}

export function edgeKey(from: string, to: string): string {
  return `${from}->${to}`;
}

export interface ActiveSwarmPath {
  nodeIds: Set<string>;
  edgeKeys: Set<string>;
}

export function collectActiveSwarmPath(
  nodes: SwarmAgentNode[],
  activeAgentId: string | null | undefined,
): ActiveSwarmPath {
  const nodeIds = new Set<string>();
  const edgeKeys = new Set<string>();
  if (!activeAgentId) return { nodeIds, edgeKeys };
  const byId = new Map(nodes.map((node) => [node.id, node]));
  let current = byId.get(activeAgentId);
  while (current && !nodeIds.has(current.id)) {
    nodeIds.add(current.id);
    const parentId = current.parentAgentId;
    if (!parentId) break;
    const parent = byId.get(parentId);
    if (!parent) break;
    edgeKeys.add(edgeKey(parent.id, current.id));
    current = parent;
  }
  return { nodeIds, edgeKeys };
}
