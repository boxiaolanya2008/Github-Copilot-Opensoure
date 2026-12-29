import { useId, type ReactNode } from 'react';

type FlowShape = 'rect' | 'round' | 'stadium' | 'diamond' | 'circle';
type FlowEdgeStyle = 'solid' | 'dashed' | 'thick';

interface FlowNode {
  id: string;
  label: string;
  shape: FlowShape;
}

interface FlowEdge {
  from: string;
  to: string;
  label?: string;
  style: FlowEdgeStyle;
}

interface Flowchart {
  direction: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
}

const EDGE_TOKEN_RE =
  /\s*(-->\|[^|]*\||--\s+[^-\n]+?\s+-->|-\.\s+[^.\n]+?\s+\.->|==\s+[^=\n]+?\s+==>|-\.->|-->|---|==>)\s*/g;

const NODE_TOKEN_RE =
  /^([A-Za-z0-9_][\w-]*)\s*(?:::[\w-]+)?\s*(?:\(\((.+)\)\)|\(\[(.+)\]\)|\[\((.+)\)\]|\[(.+)\]|\((.+)\)|\{(.+)\})?$/;

function stripQuotes(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) return trimmed.slice(1, -1);
  return trimmed;
}

function parseNodeToken(raw: string): FlowNode | null {
  const token = raw.replace(/:::[\w-]+$/, '').trim();
  if (!token) return null;
  const match = NODE_TOKEN_RE.exec(token);
  if (!match) return null;
  const id = match[1];
  if (match[2] !== undefined) return { id, label: stripQuotes(match[2]), shape: 'circle' };
  if (match[3] !== undefined) return { id, label: stripQuotes(match[3]), shape: 'stadium' };
  if (match[4] !== undefined) return { id, label: stripQuotes(match[4]), shape: 'round' };
  if (match[5] !== undefined) return { id, label: stripQuotes(match[5]), shape: 'rect' };
  if (match[6] !== undefined) return { id, label: stripQuotes(match[6]), shape: 'round' };
  if (match[7] !== undefined) return { id, label: stripQuotes(match[7]), shape: 'diamond' };
  return { id, label: id, shape: 'rect' };
}

function parseEdgeToken(token: string): { label?: string; style: FlowEdgeStyle } {
  const trimmed = token.trim();
  let label: string | undefined;
  if (trimmed.startsWith('-->|') && trimmed.endsWith('|')) {
    label = trimmed.slice(4, -1).trim() || undefined;
  } else if (trimmed.startsWith('--') && trimmed.endsWith('-->') && trimmed.length > 5) {
    label = trimmed.slice(2, -3).trim() || undefined;
  } else if (trimmed.startsWith('-.') && trimmed.endsWith('.->') && trimmed.length > 6) {
    label = trimmed.slice(2, -3).trim() || undefined;
  } else if (trimmed.startsWith('==') && trimmed.endsWith('==>') && trimmed.length > 5) {
    label = trimmed.slice(2, -3).trim() || undefined;
  }
  const style: FlowEdgeStyle = trimmed.includes('-.') ? 'dashed' : trimmed.includes('==') ? 'thick' : 'solid';
  return { label, style };
}

export function parseFlowchart(code: string): Flowchart {
  const nodes = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  let direction = 'TD';

  const register = (node: FlowNode): FlowNode => {
    const existing = nodes.get(node.id);
    if (existing) {
      if (node.label !== node.id || existing.label === existing.id) {
        existing.label = node.label;
        existing.shape = node.shape;
      }
      return existing;
    }
    nodes.set(node.id, node);
    return node;
  };

  for (const rawLine of code.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%%')) continue;
    const header = /^(?:flowchart|graph)\s+([A-Za-z]{2})?/i.exec(line);
    if (header) {
      if (header[1]) direction = header[1].toUpperCase();
      continue;
    }
    if (/^(subgraph|end|direction|classDef|class|style|click|linkStyle)\b/.test(line)) continue;

    const parts = line.split(EDGE_TOKEN_RE).map((part) => part.trim()).filter(Boolean);
    if (parts.length === 0) continue;

    let previous: FlowNode | null = parseNodeToken(parts[0]);
    if (previous) register(previous);
    for (let i = 1; i < parts.length; i += 2) {
      const edgeToken = parts[i];
      const targetToken = parts[i + 1];
      if (!targetToken) break;
      const target = parseNodeToken(targetToken);
      if (!target) continue;
      register(target);
      if (previous) {
        const edge = parseEdgeToken(edgeToken);
        edges.push({ from: previous.id, to: target.id, label: edge.label, style: edge.style });
      }
      previous = target;
    }
  }

  return { direction, nodes: [...nodes.values()], edges };
}

const NODE_WIDTH = 156;
const NODE_HEIGHT = 44;
const GAP_X = 64;
const GAP_Y = 46;
const PADDING = 20;

function nodeSize(node: FlowNode): { width: number; height: number } {
  if (node.shape === 'diamond') return { width: NODE_WIDTH, height: NODE_HEIGHT + 14 };
  if (node.shape === 'circle') return { width: NODE_HEIGHT + 18, height: NODE_HEIGHT + 18 };
  return { width: NODE_WIDTH, height: NODE_HEIGHT };
}

function wrapLabel(label: string, maxChars = 18): string[] {
  const words = label.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) current = word;
    else if (`${current} ${word}`.length <= maxChars) current = `${current} ${word}`;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length === 0) return [''];
  return lines.slice(0, 3).map((line) => (line.length > maxChars + 4 ? `${line.slice(0, maxChars + 3)}…` : line));
}

function rectAnchor(cx: number, cy: number, width: number, height: number, tx: number, ty: number): { x: number; y: number } {
  const dx = tx - cx;
  const dy = ty - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const halfW = width / 2;
  const halfH = height / 2;
  const scale = Math.min(
    dx === 0 ? Number.POSITIVE_INFINITY : halfW / Math.abs(dx),
    dy === 0 ? Number.POSITIVE_INFINITY : halfH / Math.abs(dy),
  );
  return { x: cx + dx * scale, y: cy + dy * scale };
}

function renderNodeShape(node: FlowNode, x: number, y: number, key: string): ReactNode {
  const { width, height } = nodeSize(node);
  const cx = x + width / 2;
  const cy = y + height / 2;
  const fill = 'var(--background-color-default, transparent)';
  const stroke = 'var(--text-color-muted, currentColor)';
  const common = { fill, stroke, strokeWidth: 1.25 };

  let shape: ReactNode;
  if (node.shape === 'diamond') {
    shape = (
      <polygon
        points={`${cx},${y} ${x + width},${cy} ${cx},${y + height} ${x},${cy}`}
        {...common}
      />
    );
  } else if (node.shape === 'circle') {
    shape = <ellipse cx={cx} cy={cy} rx={width / 2} ry={height / 2} {...common} />;
  } else if (node.shape === 'stadium') {
    shape = <rect x={x} y={y} width={width} height={height} rx={height / 2} {...common} />;
  } else if (node.shape === 'round') {
    shape = <rect x={x} y={y} width={width} height={height} rx={12} {...common} />;
  } else {
    shape = <rect x={x} y={y} width={width} height={height} rx={4} {...common} />;
  }

  const lines = wrapLabel(node.label);
  const lineHeight = 15;
  const startY = cy - ((lines.length - 1) * lineHeight) / 2;

  return (
    <g key={key} data-mermaid-node={node.id}>
      {shape}
      <text
        textAnchor="middle"
        dominantBaseline="central"
        fill="var(--text-color-default, currentColor)"
        fontFamily="inherit"
        fontSize={13}
      >
        {lines.map((line, index) => (
          <tspan key={index} x={cx} y={startY + index * lineHeight}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}

function MermaidSvg({ chart }: { chart: Flowchart }) {
  const rawId = useId();
  const markerId = `mermaid-arrow-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const rank = new Map<string, number>();
  for (const node of chart.nodes) rank.set(node.id, 0);
  for (let pass = 0; pass < chart.nodes.length; pass += 1) {
    let changed = false;
    for (const edge of chart.edges) {
      if (edge.from === edge.to) continue;
      const fromRank = rank.get(edge.from);
      const toRank = rank.get(edge.to);
      if (fromRank === undefined || toRank === undefined) continue;
      if (toRank < fromRank + 1) {
        rank.set(edge.to, fromRank + 1);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const horizontal = chart.direction === 'LR' || chart.direction === 'RL';
  const reversed = chart.direction === 'RL' || chart.direction === 'BT';
  const maxRank = Math.max(0, ...[...rank.values()]);
  for (const [id, value] of rank) rank.set(id, reversed ? maxRank - value : value);

  const groups = new Map<number, FlowNode[]>();
  for (const node of chart.nodes) {
    const r = rank.get(node.id) ?? 0;
    const list = groups.get(r);
    if (list) list.push(node);
    else groups.set(r, [node]);
  }

  const positions = new Map<string, { x: number; y: number; width: number; height: number }>();
  let maxX = 0;
  let maxY = 0;
  for (const [r, list] of groups) {
    let cross = 0;
    for (const node of list) {
      const size = nodeSize(node);
      const x = horizontal ? PADDING + r * (NODE_WIDTH + GAP_X) : PADDING + cross;
      const y = horizontal ? PADDING + cross : PADDING + r * (NODE_HEIGHT + 14 + GAP_Y);
      positions.set(node.id, { x, y, width: size.width, height: size.height });
      maxX = Math.max(maxX, x + size.width);
      maxY = Math.max(maxY, y + size.height);
      cross += horizontal ? size.height + GAP_Y : size.width + GAP_X;
    }
  }

  const width = maxX + PADDING;
  const height = maxY + PADDING;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: '100%', height: 'auto', maxWidth: width }}
      role="img"
      aria-label="Flowchart"
      data-mermaid-svg=""
    >
      <defs>
        <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
        </marker>
      </defs>
      <g style={{ color: 'var(--text-color-muted, currentColor)' }}>
        {chart.edges.map((edge, index) => {
          const from = positions.get(edge.from);
          const to = positions.get(edge.to);
          if (!from || !to) return null;
          const fromCx = from.x + from.width / 2;
          const fromCy = from.y + from.height / 2;
          const toCx = to.x + to.width / 2;
          const toCy = to.y + to.height / 2;
          const start = rectAnchor(fromCx, fromCy, from.width, from.height, toCx, toCy);
          const end = rectAnchor(toCx, toCy, to.width, to.height, fromCx, fromCy);
          const midX = (start.x + end.x) / 2;
          const midY = (start.y + end.y) / 2;
          return (
            <g key={`edge-${index}`} data-mermaid-edge={`${edge.from}->${edge.to}`}>
              <line
                x1={start.x}
                y1={start.y}
                x2={end.x}
                y2={end.y}
                stroke="currentColor"
                strokeWidth={edge.style === 'thick' ? 2.5 : 1.25}
                strokeDasharray={edge.style === 'dashed' ? '5 4' : undefined}
                markerEnd={`url(#${markerId})`}
              />
              {edge.label ? (
                <g>
                  <rect
                    x={midX - Math.min(60, edge.label.length * 3.6 + 8)}
                    y={midY - 10}
                    width={Math.min(120, edge.label.length * 7.2 + 16)}
                    height={20}
                    rx={4}
                    fill="var(--background-color-default, transparent)"
                    stroke="var(--border-color-muted, currentColor)"
                  />
                  <text
                    x={midX}
                    y={midY}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={11}
                    fill="var(--text-color-default, currentColor)"
                  >
                    {edge.label}
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}
        {chart.nodes.map((node) => {
          const pos = positions.get(node.id);
          if (!pos) return null;
          return renderNodeShape(node, pos.x, pos.y, node.id);
        })}
      </g>
    </svg>
  );
}

export function MermaidDiagram({ code, className }: { code: string; className?: string }) {
  const chart = parseFlowchart(code);
  const isFlowchart = /^\s*(flowchart|graph)\b/im.test(code);

  if (!isFlowchart || chart.nodes.length === 0) {
    return (
      <div className={`rounded-medium border border-muted ${className ?? ''}`} data-testid="mermaid-source">
        <div className="border-b border-muted px-3 py-1.5 text-caption text-muted">Mermaid</div>
        <pre className="overflow-auto bg-muted p-3 text-caption" data-selectable="true">
          <code>{code}</code>
        </pre>
      </div>
    );
  }

  return (
    <div className={className} data-testid="mermaid-diagram">
      <MermaidSvg chart={chart} />
    </div>
  );
}
