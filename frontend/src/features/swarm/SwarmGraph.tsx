import { useCallback, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type WheelEvent } from 'react';
import {
  collectActiveSwarmPath,
  edgeKey,
  layoutSwarmGraph,
  NODE_HEIGHT,
  NODE_WIDTH,
  type SwarmAgentNode,
  type SwarmAgentStatus,
  type SwarmGraphData,
} from './swarmLayout';

export interface SwarmGraphProps {
  graph: SwarmGraphData;
  width?: number;
  height?: number;
  activeAgentId?: string | null;
  onSelectAgent?: (agentId: string) => void;
  className?: string;
}

export const SWARM_STATUS_COLORS: Record<SwarmAgentStatus, string> = {
  running: 'var(--true-color-blue, #2f81f7)',
  done: 'var(--true-color-green, #2da44e)',
  error: 'var(--true-color-red, #cf222e)',
  idle: 'var(--true-color-gray, #8b949e)',
  aborted: 'var(--true-color-orange, #d29922)',
};

export const SWARM_STATUS_LABELS: Record<SwarmAgentStatus, string> = {
  running: 'Running',
  done: 'Done',
  error: 'Error',
  idle: 'Idle',
  aborted: 'Aborted',
};

const STATUS_ORDER: SwarmAgentStatus[] = ['running', 'done', 'error', 'idle', 'aborted'];
const KNOWN_STATUSES = new Set<SwarmAgentStatus>(STATUS_ORDER);

export function normalizeSwarmStatus(status: string | null | undefined): SwarmAgentStatus {
  return KNOWN_STATUSES.has(status as SwarmAgentStatus) ? (status as SwarmAgentStatus) : 'idle';
}
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.4;
const ZOOM_STEP = 0.2;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const ZOOM_BUTTON_STYLE: CSSProperties = {
  minWidth: 28,
  padding: '4px 8px',
  fontSize: 13,
  lineHeight: '18px',
  fontWeight: 600,
  color: 'var(--text-color-default)',
  background: 'transparent',
  border: '1px solid transparent',
  borderRadius: 6,
  cursor: 'pointer',
};

function truncate(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 1))}…`;
}

export function SwarmGraph({
  graph,
  width = 960,
  height = 560,
  activeAgentId = null,
  onSelectAgent,
  className,
}: SwarmGraphProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const markerId = `swarm-arrow-${uid}`;
  const gridId = `swarm-grid-${uid}`;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);

  const layout = useMemo(() => layoutSwarmGraph(graph, { width, height }), [graph, width, height]);
  const nodeById = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph.nodes]);
  const activePath = useMemo(
    () => collectActiveSwarmPath(graph.nodes, activeAgentId),
    [graph.nodes, activeAgentId],
  );
  const statusCounts = useMemo(() => {
    const counts: Record<SwarmAgentStatus, number> = { running: 0, done: 0, error: 0, idle: 0, aborted: 0 };
    for (const node of graph.nodes) counts[normalizeSwarmStatus(node.status)] += 1;
    return counts;
  }, [graph.nodes]);

  const adjustZoom = useCallback((delta: number) => {
    setZoom((current) => clamp(Math.round((current + delta) * 100) / 100, MIN_ZOOM, MAX_ZOOM));
  }, []);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleWheel = useCallback((event: WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    adjustZoom(event.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP);
  }, [adjustZoom]);

  const handlePointerDown = useCallback((event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // pointer capture is unavailable in non-browser renderers
    }
  }, [pan.x, pan.y]);

  const handlePointerMove = useCallback((event: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setPan({
      x: drag.originX + (event.clientX - drag.startX),
      y: drag.originY + (event.clientY - drag.startY),
    });
  }, []);

  const handlePointerUp = useCallback((event: PointerEvent<SVGSVGElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // pointer capture was never taken
    }
  }, []);

  const selectNode = useCallback((id: string) => {
    onSelectAgent?.(id);
  }, [onSelectAgent]);

  const transform = `translate(${pan.x} ${pan.y}) scale(${zoom})`;

  return (
    <div
      className={className}
      data-testid="swarm-graph"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        width: '100%',
        minWidth: 0,
        color: 'var(--text-color-default)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          fontSize: 12,
          color: 'var(--text-color-muted)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span data-testid="swarm-graph-total" style={{ fontWeight: 600, color: 'var(--text-color-default)' }}>
            {graph.nodes.length} {graph.nodes.length === 1 ? 'agent' : 'agents'}
          </span>
          <span
            data-testid="swarm-graph-status-counts"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}
          >
            {STATUS_ORDER.map((status) => (
              <span key={status} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: SWARM_STATUS_COLORS[status],
                  }}
                />
                {SWARM_STATUS_LABELS[status]} ({statusCounts[status]})
              </span>
            ))}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            aria-label="Zoom out"
            data-testid="swarm-graph-zoom-out"
            onClick={() => adjustZoom(-ZOOM_STEP)}
            style={ZOOM_BUTTON_STYLE}
          >
            −
          </button>
          <span
            data-testid="swarm-graph-zoom"
            style={{
              minWidth: 44,
              textAlign: 'center',
              fontWeight: 600,
              color: 'var(--text-color-default)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            data-testid="swarm-graph-zoom-in"
            onClick={() => adjustZoom(ZOOM_STEP)}
            style={ZOOM_BUTTON_STYLE}
          >
            +
          </button>
          <button
            type="button"
            aria-label="Reset view"
            data-testid="swarm-graph-reset"
            onClick={resetView}
            style={{ ...ZOOM_BUTTON_STYLE, padding: '4px 10px', fontSize: 12 }}
          >
            Reset
          </button>
        </div>
      </div>

      <div
        style={{
          position: 'relative',
          width: '100%',
          height,
          overflowX: 'auto',
          overflowY: 'auto',
          borderRadius: 10,
          border: '1px solid var(--border-color-muted)',
          background:
            'radial-gradient(120% 90% at 50% 0%, color-mix(in srgb, var(--true-color-blue, #2f81f7) 5%, transparent), transparent 60%), var(--background-color-default)',
        }}
      >
        {graph.nodes.length === 0 ? (
          <div
            data-testid="swarm-graph-empty"
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 13,
              color: 'var(--text-color-muted)',
              pointerEvents: 'none',
            }}
          >
            No agents yet
          </div>
        ) : null}
        <svg
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          role="img"
          aria-label="Sub-agent graph"
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            display: 'block',
            width: '100%',
            minWidth: layout.width,
            cursor: 'grab',
            touchAction: 'none',
            userSelect: 'none',
          }}
        >
          <defs>
            <marker
              id={markerId}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--border-color-default)" />
            </marker>
            <marker
              id={`${markerId}-active`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--true-color-blue, #2f81f7)" />
            </marker>
            <pattern id={gridId} width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="1" fill="var(--border-color-muted)" opacity="0.4" />
            </pattern>
            {STATUS_ORDER.map((status) => (
              <linearGradient key={status} id={`swarm-node-fill-${status}-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={SWARM_STATUS_COLORS[status]} stopOpacity="0.12" />
                <stop offset="100%" stopColor={SWARM_STATUS_COLORS[status]} stopOpacity="0.02" />
              </linearGradient>
            ))}
          </defs>
          <rect
            x="0"
            y="0"
            width={layout.width}
            height={layout.height}
            fill={`url(#${gridId})`}
            aria-hidden="true"
          />
          <g transform={transform}>
            {layout.edges.map((edge) => {
              const active = activePath.edgeKeys.has(edgeKey(edge.from, edge.to));
              const midY = (edge.y1 + edge.y2) / 2;
              return (
                <path
                  key={`${edge.from}-${edge.to}`}
                  data-testid={`swarm-graph-edge-${edge.from}-${edge.to}`}
                  data-active={active ? 'true' : 'false'}
                  d={`M ${edge.x1} ${edge.y1} C ${edge.x1} ${midY}, ${edge.x2} ${midY}, ${edge.x2} ${edge.y2}`}
                  fill="none"
                  stroke={active ? 'var(--true-color-blue, #2f81f7)' : 'var(--border-color-default)'}
                  strokeWidth={active ? 2 : 1.25}
                  strokeLinecap="round"
                  opacity={active ? 1 : 0.8}
                  markerEnd={active ? `url(#${markerId}-active)` : `url(#${markerId})`}
                />
              );
            })}
            {layout.nodes.map((placed) => {
              const node = nodeById.get(placed.id) as SwarmAgentNode | undefined;
              if (!node) return null;
              const status = normalizeSwarmStatus(node.status);
              const color = SWARM_STATUS_COLORS[status];
              const active = placed.id === activeAgentId;
              const onPath = activePath.nodeIds.has(placed.id);
              return (
                <g
                  key={placed.id}
                  data-testid={`swarm-graph-node-${placed.id}`}
                  data-status={status}
                  data-level={placed.level}
                  data-active={active ? 'true' : 'false'}
                  transform={`translate(${placed.x} ${placed.y})`}
                  onClick={() => selectNode(placed.id)}
                  style={{ cursor: 'pointer' }}
                >
                  {status === 'running' ? (
                    <circle cx={16} cy={20} r={6} fill="none" stroke={color} strokeWidth={1.5}>
                      <animate attributeName="r" values="6;14;6" dur="1.6s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.9;0;0.9" dur="1.6s" repeatCount="indefinite" />
                    </circle>
                  ) : null}
                  <rect
                    width={NODE_WIDTH}
                    height={NODE_HEIGHT}
                    rx={12}
                    ry={12}
                    fill="var(--background-color-default)"
                    stroke={color}
                    strokeOpacity={active ? 0.9 : onPath ? 0.6 : 0.35}
                    strokeWidth={active ? 1.75 : 1}
                    opacity={status === 'idle' && !onPath ? 0.85 : 1}
                  />
                  <rect
                    width={NODE_WIDTH}
                    height={NODE_HEIGHT}
                    rx={12}
                    ry={12}
                    fill={`url(#swarm-node-fill-${status}-${uid})`}
                    opacity={active || status === 'running' ? 1 : 0.7}
                    pointerEvents="none"
                  />
                  <rect x={1.5} y={12} width={3} height={NODE_HEIGHT - 24} rx={1.5} fill={color} opacity={active || status === 'running' ? 1 : 0.6} />
                  <circle cx={18} cy={20} r={4.5} fill={color} />
                  <text
                    x={30}
                    y={21}
                    fontSize={12}
                    fontWeight={600}
                    fill="var(--text-color-default)"
                    dominantBaseline="middle"
                  >
                    {truncate(node.name, 14)}
                  </text>
                  <text
                    x={NODE_WIDTH - 12}
                    y={21}
                    fontSize={13}
                    fill="var(--text-color-muted)"
                    textAnchor="end"
                    dominantBaseline="middle"
                    aria-hidden="true"
                  >
                    ›
                  </text>
                  <text x={18} y={36} fontSize={11} fill="var(--text-color-muted)">
                    {truncate(node.role, 22)}
                  </text>
                  <text
                    data-testid={`swarm-graph-node-status-${placed.id}`}
                    x={18}
                    y={50}
                    fontSize={10}
                    fontWeight={status === 'running' ? 600 : 500}
                    fill={color}
                  >
                    {SWARM_STATUS_LABELS[status]}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>
    </div>
  );
}
