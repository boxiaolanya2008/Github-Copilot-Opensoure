export type FlowDirection = 'TD' | 'LR' | 'RL' | 'BT';

export type FlowShape = 'rect' | 'round' | 'stadium' | 'diamond' | 'hexagon' | 'subroutine' | 'circle';

export interface FlowNode {
  id: string;
  label: string;
  shape: FlowShape;
  layer: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FlowEdge {
  from: string;
  to: string;
  label?: string;
  dashed: boolean;
  thick: boolean;
  bidirectional: boolean;
  hasArrow: boolean;
  path: string;
  labelX: number;
  labelY: number;
}

export interface FlowchartLayout {
  direction: FlowDirection;
  parseable: boolean;
  nodes: FlowNode[];
  edges: FlowEdge[];
  width: number;
  height: number;
}

interface MutableNode {
  id: string;
  label: string;
  shape: FlowShape;
}

interface MutableEdge {
  from: string;
  to: string;
  label?: string;
  dashed: boolean;
  thick: boolean;
  bidirectional: boolean;
  hasArrow: boolean;
}

const SKIPPED_KEYWORDS = /^(?:subgraph|end|classDef|class|click|style|linkStyle|direction|accTitle|accDescr)\b/i;

function cleanLabel(raw: string): string {
  let label = raw.trim();
  if (
    (label.startsWith('"') && label.endsWith('"') && label.length >= 2) ||
    (label.startsWith("'") && label.endsWith("'") && label.length >= 2)
  ) {
    label = label.slice(1, -1);
  }
  return label
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

interface NodeRef {
  id: string;
  label: string;
  shape: FlowShape;
  next: number;
}

const SHAPE_OPENERS: Array<{ open: string; close: string; shape: FlowShape }> = [
  { open: '((', close: '))', shape: 'circle' },
  { open: '([', close: '])', shape: 'stadium' },
  { open: '[[', close: ']]', shape: 'subroutine' },
  { open: '{{', close: '}}', shape: 'hexagon' },
  { open: '[', close: ']', shape: 'rect' },
  { open: '(', close: ')', shape: 'round' },
  { open: '{', close: '}', shape: 'diamond' },
  { open: '>', close: ']', shape: 'rect' },
];

function findClosingShape(text: string, start: number, close: string, open: string): number {
  const openerChar = open[0];
  const closerChar = close[close.length - 1];
  let depth = 1;
  let inQuote = false;
  let index = start;
  while (index < text.length) {
    const ch = text[index];
    if (ch === '"') {
      inQuote = !inQuote;
      index += 1;
      continue;
    }
    if (!inQuote) {
      if (close.length === 1) {
        if (ch === openerChar && openerChar !== closerChar) depth += 1;
        if (ch === closerChar) {
          depth -= 1;
          if (depth === 0) return index;
        }
      } else if (text.startsWith(close, index)) {
        return index;
      }
    }
    index += 1;
  }
  return -1;
}

function parseNodeRef(text: string, pos: number): NodeRef | null {
  let p = pos;
  while (text[p] === ' ' || text[p] === '\t') p += 1;
  const idMatch = /^[A-Za-z0-9_][A-Za-z0-9_.-]*/.exec(text.slice(p));
  if (!idMatch) return null;
  const id = idMatch[0];
  p += id.length;
  let q = p;
  while (text[q] === ' ' || text[q] === '\t') q += 1;
  for (const opener of SHAPE_OPENERS) {
    if (opener.open === '>' && q !== p) continue;
    if (!text.startsWith(opener.open, q)) continue;
    const closeIndex = findClosingShape(text, q + opener.open.length, opener.close, opener.open);
    if (closeIndex === -1) continue;
    const label = cleanLabel(text.slice(q + opener.open.length, closeIndex));
    return {
      id,
      label: label || id,
      shape: opener.shape,
      next: closeIndex + opener.close.length,
    };
  }
  return { id, label: id, shape: 'rect', next: p };
}

interface EdgeToken {
  label?: string;
  dashed: boolean;
  thick: boolean;
  bidirectional: boolean;
  hasArrow: boolean;
  next: number;
}

function consumePipeLabel(text: string, token: EdgeToken): EdgeToken {
  let p = token.next;
  while (text[p] === ' ' || text[p] === '\t') p += 1;
  if (text[p] !== '|') return token;
  const close = text.indexOf('|', p + 1);
  if (close === -1) return token;
  const label = cleanLabel(text.slice(p + 1, close));
  return { ...token, label: label || undefined, next: close + 1 };
}

function parseEdgeToken(text: string, pos: number): EdgeToken | null {
  let p = pos;
  while (text[p] === ' ' || text[p] === '\t') p += 1;
  let bidirectional = false;
  if (text[p] === '<' && (text[p + 1] === '-' || text[p + 1] === '=')) {
    bidirectional = true;
    p += 1;
  }
  let style: 'solid' | 'dashed' | 'thick';
  if (text.startsWith('-.', p)) style = 'dashed';
  else if (text.startsWith('--', p)) style = 'solid';
  else if (text.startsWith('==', p)) style = 'thick';
  else return null;

  p += 2;

  if (text[p] === ' ' || text[p] === '\t') {
    const rest = text.slice(p);
    const labeled =
      style === 'dashed'
        ? /^\s+([\s\S]+?)\s+(\.-+>|\.-+)/.exec(rest)
        : style === 'solid'
          ? /^\s+([\s\S]+?)\s+(--+>|---+|--+[ox])/.exec(rest)
          : /^\s+([\s\S]+?)\s+(==+>|==+|=+[ox])/.exec(rest);
    if (labeled) {
      const closing = labeled[2];
      const token: EdgeToken = {
        label: cleanLabel(labeled[1]) || undefined,
        dashed: style === 'dashed',
        thick: style === 'thick',
        bidirectional,
        hasArrow: /[>ox]$/.test(closing),
        next: p + labeled[0].length,
      };
      return consumePipeLabel(text, token);
    }
  }

  if (style === 'dashed') {
    while (text[p] === '-') p += 1;
    if (text[p] === '.') p += 1;
    const hasArrow = text[p] === '>' || text[p] === 'o' || text[p] === 'x';
    if (hasArrow) p += 1;
    return consumePipeLabel(text, {
      dashed: true,
      thick: false,
      bidirectional,
      hasArrow,
      next: p,
    });
  }

  const marker = style === 'solid' ? '-' : '=';
  while (text[p] === marker) p += 1;
  const hasArrow = text[p] === '>' || text[p] === 'o' || text[p] === 'x';
  if (hasArrow) p += 1;
  return consumePipeLabel(text, {
    dashed: false,
    thick: style === 'thick',
    bidirectional,
    hasArrow,
    next: p,
  });
}

function splitStatements(source: string): string[] {
  const statements: string[] = [];
  for (const rawLine of source.split('\n')) {
    const line = rawLine.replace(/%%.*$/, '').trim();
    if (!line) continue;
    let current = '';
    let depth = 0;
    let inQuote = false;
    for (const ch of line) {
      if (ch === '"') inQuote = !inQuote;
      if (!inQuote) {
        if (ch === '[' || ch === '(' || ch === '{') depth += 1;
        else if (ch === ']' || ch === ')' || ch === '}') depth = Math.max(0, depth - 1);
        if (ch === ';' && depth === 0) {
          if (current.trim()) statements.push(current.trim());
          current = '';
          continue;
        }
      }
      current += ch;
    }
    if (current.trim()) statements.push(current.trim());
  }
  return statements;
}

function parseDirection(header: string): FlowDirection | null {
  const match = /^(?:flowchart|graph)\b\s*([A-Za-z]{2})?/i.exec(header);
  if (!match) return null;
  const raw = (match[1] ?? 'TD').toUpperCase();
  if (raw === 'TB') return 'TD';
  if (raw === 'RL' || raw === 'BT' || raw === 'LR' || raw === 'TD') return raw;
  return 'TD';
}

const NON_FLOWCHART_HEADER =
  /^(?:sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|journey|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|C4Context|C4Container|C4Component|sankey-beta|xychart-beta|block-beta|packet-beta|architecture-beta|kanban|radar-beta)\b/i;

export function parseMermaidFlowchart(source: string): FlowchartLayout {
  const statements = splitStatements(source);
  const empty: FlowchartLayout = {
    direction: 'TD',
    parseable: false,
    nodes: [],
    edges: [],
    width: 0,
    height: 0,
  };
  if (statements.length === 0) return empty;
  if (NON_FLOWCHART_HEADER.test(statements[0])) return empty;

  let direction: FlowDirection = 'TD';
  let startIndex = 0;
  const parsedDirection = parseDirection(statements[0]);
  if (parsedDirection) {
    direction = parsedDirection;
    startIndex = 1;
  }

  const nodeMap = new Map<string, MutableNode>();
  const edges: MutableEdge[] = [];
  const ensureNode = (ref: NodeRef): void => {
    const existing = nodeMap.get(ref.id);
    if (!existing) {
      nodeMap.set(ref.id, { id: ref.id, label: ref.label, shape: ref.shape });
      return;
    }
    if (ref.label !== ref.id || existing.label === existing.id) {
      existing.label = ref.label;
      existing.shape = ref.shape;
    }
  };

  for (let index = startIndex; index < statements.length; index += 1) {
    const statement = statements[index];
    if (SKIPPED_KEYWORDS.test(statement)) continue;
    let cursor = 0;
    const first = parseNodeRef(statement, cursor);
    if (!first) continue;
    ensureNode(first);
    cursor = first.next;
    let previousId = first.id;
    while (cursor < statement.length) {
      const edge = parseEdgeToken(statement, cursor);
      if (!edge) break;
      cursor = edge.next;
      const target = parseNodeRef(statement, cursor);
      if (!target) break;
      ensureNode(target);
      edges.push({
        from: previousId,
        to: target.id,
        label: edge.label,
        dashed: edge.dashed,
        thick: edge.thick,
        bidirectional: edge.bidirectional,
        hasArrow: edge.hasArrow,
      });
      previousId = target.id;
      cursor = target.next;
    }
  }

  if (nodeMap.size === 0) return { ...empty, direction };
  if (!parsedDirection && edges.length === 0) return { ...empty, direction };

  const nodeList = [...nodeMap.values()];
  const layerById = new Map<string, number>();
  for (const node of nodeList) layerById.set(node.id, 0);

  const iterationLimit = nodeList.length;
  for (let iteration = 0; iteration < iterationLimit; iteration += 1) {
    let changed = false;
    for (const edge of edges) {
      if (edge.from === edge.to) continue;
      const sourceLayer = layerById.get(edge.from) ?? 0;
      const targetLayer = layerById.get(edge.to) ?? 0;
      if (targetLayer < sourceLayer + 1 && sourceLayer + 1 <= iterationLimit) {
        layerById.set(edge.to, sourceLayer + 1);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const layers = new Map<number, MutableNode[]>();
  for (const node of nodeList) {
    const layer = layerById.get(node.id) ?? 0;
    const bucket = layers.get(layer);
    if (bucket) bucket.push(node);
    else layers.set(layer, [node]);
  }

  const layerKeys = [...layers.keys()].sort((a, b) => a - b);
  const horizontal = direction === 'LR' || direction === 'RL';
  const padding = 20;
  const nodeGap = 24;
  const layerGap = 52;

  const measure = (node: MutableNode): { width: number; height: number; lines: string[] } => {
    const lines = node.label.split('\n').map((line) => line.trim()).filter(Boolean);
    const longest = Math.max(1, ...lines.map((line) => line.length));
    const width = Math.min(220, Math.max(76, longest * 7.4 + 28));
    const height = Math.max(34, lines.length * 16 + 18) + (node.shape === 'diamond' ? 12 : 0);
    return { width, height, lines };
  };

  interface PlacedNode extends FlowNode {
    lines: string[];
  }
  const placed = new Map<string, PlacedNode>();
  let totalWidth = 0;
  let totalHeight = 0;

  if (horizontal) {
    const columns = layerKeys.map((key) => layers.get(key) ?? []);
    const columnSizes = columns.map((column) => {
      const sizes = column.map(measure);
      const width = Math.max(...sizes.map((size) => size.width), 0);
      const height = sizes.reduce((sum, size) => sum + size.height, 0) + nodeGap * Math.max(0, sizes.length - 1);
      return { sizes, width, height };
    });
    totalHeight = Math.max(...columnSizes.map((column) => column.height)) + padding * 2;
    totalWidth = columnSizes.reduce((sum, column) => sum + column.width, 0) + layerGap * Math.max(0, columnSizes.length - 1) + padding * 2;

    let x = padding;
    columnSizes.forEach((column, columnIndex) => {
      let y = (totalHeight - column.height) / 2;
      const nodesInColumn = columns[columnIndex];
      nodesInColumn.forEach((node, nodeIndex) => {
        const size = column.sizes[nodeIndex];
        placed.set(node.id, {
          id: node.id,
          label: node.label,
          shape: node.shape,
          layer: layerKeys[columnIndex],
          x: x + (column.width - size.width) / 2,
          y,
          width: size.width,
          height: size.height,
          lines: size.lines,
        });
        y += size.height + nodeGap;
      });
      x += column.width + layerGap;
    });
  } else {
    const rows = layerKeys.map((key) => layers.get(key) ?? []);
    const rowSizes = rows.map((row) => {
      const sizes = row.map(measure);
      const width = sizes.reduce((sum, size) => sum + size.width, 0) + nodeGap * Math.max(0, sizes.length - 1);
      const height = Math.max(...sizes.map((size) => size.height), 0);
      return { sizes, width, height };
    });
    totalWidth = Math.max(...rowSizes.map((row) => row.width)) + padding * 2;
    totalHeight = rowSizes.reduce((sum, row) => sum + row.height, 0) + layerGap * Math.max(0, rowSizes.length - 1) + padding * 2;

    let y = padding;
    rowSizes.forEach((row, rowIndex) => {
      let x = (totalWidth - row.width) / 2;
      const nodesInRow = rows[rowIndex];
      nodesInRow.forEach((node, nodeIndex) => {
        const size = row.sizes[nodeIndex];
        placed.set(node.id, {
          id: node.id,
          label: node.label,
          shape: node.shape,
          layer: layerKeys[rowIndex],
          x,
          y: y + (row.height - size.height) / 2,
          width: size.width,
          height: size.height,
          lines: size.lines,
        });
        x += size.width + nodeGap;
      });
      y += row.height + layerGap;
    });
  }

  if (direction === 'RL') {
    for (const node of placed.values()) node.x = totalWidth - node.x - node.width;
  } else if (direction === 'BT') {
    for (const node of placed.values()) node.y = totalHeight - node.y - node.height;
  }

  const flowEdges: FlowEdge[] = edges.map((edge) => {
    const source = placed.get(edge.from);
    const target = placed.get(edge.to);
    if (!source || !target) {
      return { ...edge, path: '', labelX: 0, labelY: 0 };
    }
    let path = '';
    let labelX = (source.x + source.width / 2 + target.x + target.width / 2) / 2;
    let labelY = (source.y + source.height / 2 + target.y + target.height / 2) / 2;

    if (edge.from === edge.to) {
      const startX = source.x + source.width;
      const startY = source.y + source.height / 2;
      const loop = 28;
      path = `M ${startX} ${startY} C ${startX + loop} ${startY - 24}, ${startX + loop} ${startY + 24}, ${startX} ${startY + 12}`;
      labelX = startX + loop;
      labelY = startY - 20;
    } else if (horizontal) {
      const forward = target.x > source.x;
      if (forward) {
        const startX = source.x + source.width;
        const startY = source.y + source.height / 2;
        const endX = target.x;
        const endY = target.y + target.height / 2;
        const control = Math.max(24, (endX - startX) / 2);
        path = `M ${startX} ${startY} C ${startX + control} ${startY}, ${endX - control} ${endY}, ${endX} ${endY}`;
        labelX = (startX + endX) / 2;
        labelY = (startY + endY) / 2 - 8;
      } else {
        const startX = source.x + source.width / 2;
        const startY = source.y + source.height;
        const endX = target.x + target.width / 2;
        const endY = target.y + target.height;
        const bulge = 34;
        path = `M ${startX} ${startY} C ${startX} ${startY + bulge}, ${endX} ${endY + bulge}, ${endX} ${endY}`;
        labelX = (startX + endX) / 2;
        labelY = Math.max(startY, endY) + bulge;
      }
    } else {
      const forward = target.y > source.y;
      if (forward) {
        const startX = source.x + source.width / 2;
        const startY = source.y + source.height;
        const endX = target.x + target.width / 2;
        const endY = target.y;
        const control = Math.max(24, (endY - startY) / 2);
        path = `M ${startX} ${startY} C ${startX} ${startY + control}, ${endX} ${endY - control}, ${endX} ${endY}`;
        labelX = (startX + endX) / 2 + 10;
        labelY = (startY + endY) / 2;
      } else {
        const startX = source.x + source.width;
        const startY = source.y + source.height / 2;
        const endX = target.x + target.width;
        const endY = target.y + target.height / 2;
        const bulge = 34;
        path = `M ${startX} ${startY} C ${startX + bulge} ${startY}, ${endX + bulge} ${endY}, ${endX} ${endY}`;
        labelX = Math.max(startX, endX) + bulge;
        labelY = (startY + endY) / 2;
      }
    }

    return { ...edge, path, labelX, labelY };
  });

  return {
    direction,
    parseable: true,
    nodes: [...placed.values()],
    edges: flowEdges,
    width: Math.ceil(totalWidth),
    height: Math.ceil(totalHeight),
  };
}
