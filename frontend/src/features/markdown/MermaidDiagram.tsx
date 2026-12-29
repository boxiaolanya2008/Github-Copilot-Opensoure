import { useId, useMemo, type ReactNode } from 'react';
import type { FlowNode } from './mermaid';
import { parseMermaidFlowchart } from './mermaid';

function renderNodeShape(node: FlowNode, key: string): ReactNode {
  const { x, y, width, height, shape } = node;
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  switch (shape) {
    case 'diamond': {
      const points = [
        `${centerX},${y}`,
        `${x + width},${centerY}`,
        `${centerX},${y + height}`,
        `${x},${centerY}`,
      ].join(' ');
      return <polygon key={key} points={points} className="md-mermaid-node-shape" />;
    }
    case 'circle':
      return <ellipse key={key} cx={centerX} cy={centerY} rx={width / 2} ry={height / 2} className="md-mermaid-node-shape" />;
    case 'stadium':
      return <rect key={key} x={x} y={y} width={width} height={height} rx={height / 2} className="md-mermaid-node-shape" />;
    case 'round':
      return <rect key={key} x={x} y={y} width={width} height={height} rx={10} className="md-mermaid-node-shape" />;
    case 'hexagon': {
      const inset = Math.min(16, width / 5);
      const points = [
        `${x + inset},${y}`,
        `${x + width - inset},${y}`,
        `${x + width},${centerY}`,
        `${x + width - inset},${y + height}`,
        `${x + inset},${y + height}`,
        `${x},${centerY}`,
      ].join(' ');
      return <polygon key={key} points={points} className="md-mermaid-node-shape" />;
    }
    case 'subroutine':
      return (
        <g key={key}>
          <rect x={x} y={y} width={width} height={height} rx={3} className="md-mermaid-node-shape" />
          <line x1={x + 8} y1={y} x2={x + 8} y2={y + height} className="md-mermaid-node-line" />
          <line x1={x + width - 8} y1={y} x2={x + width - 8} y2={y + height} className="md-mermaid-node-line" />
        </g>
      );
    default:
      return <rect key={key} x={x} y={y} width={width} height={height} rx={5} className="md-mermaid-node-shape" />;
  }
}

function renderNodeLabel(node: FlowNode, key: string): ReactNode {
  const lines = node.label.split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) return null;
  const centerX = node.x + node.width / 2;
  const centerY = node.y + node.height / 2;
  const lineHeight = 15;
  const firstOffset = -((lines.length - 1) * lineHeight) / 2;
  return (
    <text key={key} x={centerX} y={centerY + firstOffset} textAnchor="middle" dominantBaseline="middle" className="md-mermaid-node-label">
      {lines.map((line, index) => (
        <tspan key={index} x={centerX} dy={index === 0 ? 0 : lineHeight}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

export function MermaidDiagram({ source, className }: { source: string; className?: string }) {
  const markerId = useId().replace(/:/g, '');
  const layout = useMemo(() => parseMermaidFlowchart(source), [source]);
  const rootClass = className ? `md-mermaid ${className}` : 'md-mermaid';

  if (!layout.parseable || layout.nodes.length === 0) {
    const lines = source
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    return (
      <div className={`${rootClass} md-mermaid--fallback`} data-mermaid-renderer="fallback">
        <div className="md-mermaid-fallback-title">Mermaid preview</div>
        <ul className="md-mermaid-fallback-list">
          {lines.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      </div>
    );
  }

  const edgeLabels = layout.edges.filter((edge) => edge.label);
  return (
    <div className={rootClass} data-mermaid-renderer="svg">
      <svg
        className="md-mermaid-svg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`Mermaid flowchart with ${layout.nodes.length} nodes`}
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
            <path d="M 0 0 L 10 5 L 0 10 z" className="md-mermaid-arrow" />
          </marker>
        </defs>
        <g className="md-mermaid-edges">
          {layout.edges.map((edge, index) => (
            <g key={`${edge.from}-${edge.to}-${index}`}>
              <path
                d={edge.path}
                className={edge.thick ? 'md-mermaid-edge md-mermaid-edge--thick' : 'md-mermaid-edge'}
                strokeDasharray={edge.dashed ? '5 4' : undefined}
                markerEnd={edge.hasArrow ? `url(#${markerId})` : undefined}
                markerStart={edge.bidirectional ? `url(#${markerId})` : undefined}
              />
            </g>
          ))}
        </g>
        <g className="md-mermaid-nodes">
          {layout.nodes.map((node) => (
            <g key={node.id}>
              {renderNodeShape(node, `${node.id}-shape`)}
              {renderNodeLabel(node, `${node.id}-label`)}
            </g>
          ))}
        </g>
        <g className="md-mermaid-edge-labels">
          {edgeLabels.map((edge, index) => {
            const width = (edge.label?.length ?? 0) * 6.6 + 12;
            return (
              <g key={`label-${edge.from}-${edge.to}-${index}`}>
                <rect
                  x={edge.labelX - width / 2}
                  y={edge.labelY - 9}
                  width={width}
                  height={18}
                  rx={4}
                  className="md-mermaid-edge-label-bg"
                />
                <text x={edge.labelX} y={edge.labelY} textAnchor="middle" dominantBaseline="middle" className="md-mermaid-edge-label">
                  {edge.label}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
