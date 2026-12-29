import { useId } from 'react';

export interface SparklineProps {
  values: number[];
  width?: number;
  height?: number;
  className?: string;
  color?: string;
  showFill?: boolean;
  ariaLabel?: string;
}

export function Sparkline({
  values,
  width = 120,
  height = 32,
  className,
  color = 'currentColor',
  showFill = false,
  ariaLabel,
}: SparklineProps) {
  const gradientId = `sparkline-fill-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const finite = values.map((value) => (Number.isFinite(value) ? value : 0));
  if (finite.length === 0) {
    return <div className={className} data-chart="sparkline" style={{ width, height }} />;
  }

  const pad = 2;
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const span = max - min || 1;
  const innerWidth = Math.max(1, width - pad * 2);
  const innerHeight = Math.max(1, height - pad * 2);
  const points = finite.map((value, index) => {
    const x = finite.length === 1 ? width / 2 : pad + (innerWidth * index) / (finite.length - 1);
    const y = pad + innerHeight - ((value - min) / span) * innerHeight;
    return { x, y };
  });
  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ');
  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(2)} ${(height - pad).toFixed(2)} L${points[0].x.toFixed(2)} ${(height - pad).toFixed(2)} Z`;

  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ariaLabel ?? 'Sparkline'}
      data-chart="sparkline"
    >
      {showFill ? (
        <>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.25} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${gradientId})`} stroke="none" />
        </>
      ) : null}
      <path d={linePath} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      {finite.length === 1 ? <circle cx={points[0].x} cy={points[0].y} r={2} fill={color} /> : null}
    </svg>
  );
}

export default Sparkline;
