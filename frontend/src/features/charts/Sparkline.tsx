import { cx } from '@/lib/utils';
import { buildAreaPath, buildLinePath, round } from './chartMath';
import type { SparklineProps } from './types';

export function Sparkline({
  data,
  width = 96,
  height = 28,
  color,
  strokeWidth = 1.5,
  showArea = true,
  showLastPoint = true,
  className,
  ariaLabel,
}: SparklineProps) {
  const chartWidth = Math.max(24, width);
  const chartHeight = Math.max(12, height);
  const strokeColor = color ?? 'var(--accent)';
  const values = data.filter(Number.isFinite);
  const rootClass = cx('chart-sparkline', className);

  if (values.length === 0) {
    return (
      <span className={cx(rootClass, 'chart-sparkline--empty')} aria-hidden="true">
        —
      </span>
    );
  }

  const padding = Math.max(2, strokeWidth);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const innerWidth = chartWidth - padding * 2;
  const innerHeight = chartHeight - padding * 2;
  const points = values.map((value, index) => ({
    x: padding + (values.length <= 1 ? innerWidth / 2 : (index / (values.length - 1)) * innerWidth),
    y: padding + (1 - (value - min) / range) * innerHeight,
  }));
  const last = points[points.length - 1];

  return (
    <svg
      className={rootClass}
      width={chartWidth}
      height={chartHeight}
      viewBox={`0 0 ${chartWidth} ${chartHeight}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={ariaLabel ?? 'Trend sparkline'}
      data-trend={values[values.length - 1] >= values[0] ? 'up' : 'down'}
    >
      {showArea && points.length > 1 ? (
        <path d={buildAreaPath(points, chartHeight)} fill={strokeColor} fillOpacity={0.12} stroke="none" />
      ) : null}
      {points.length > 1 ? (
        <path
          d={buildLinePath(points)}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {showLastPoint || points.length === 1 ? (
        <circle cx={round(last.x)} cy={round(last.y)} r={Math.max(1.5, strokeWidth + 0.5)} fill={strokeColor} />
      ) : null}
    </svg>
  );
}
