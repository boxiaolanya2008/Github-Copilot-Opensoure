import { cx } from '@/lib/utils';
import {
  buildAreaPath,
  buildLinePath,
  chooseLabelStep,
  collectCategoryLabels,
  computeAxisScale,
  formatCompactNumber,
  normalizeSeries,
  round,
  scaleValue,
} from './chartMath';
import type { LineChartProps } from './types';

const MARGIN = { top: 14, right: 18, bottom: 28, left: 48 };

function truncateLabel(value: string, maxLength = 12): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}

export function LineChart({
  series,
  labels,
  width = 520,
  height = 220,
  title,
  subtitle,
  showLegend = true,
  showGrid = true,
  showArea = false,
  showPoints = true,
  color,
  className,
  ariaLabel,
  valueFormatter = formatCompactNumber,
}: LineChartProps) {
  const chartWidth = Math.max(160, width);
  const chartHeight = Math.max(100, height);
  const normalized = normalizeSeries(series, labels, color);
  const categories = collectCategoryLabels(normalized, labels);
  const values = normalized.flatMap((entry) => entry.points.map((point) => point.value));
  const scale = computeAxisScale(values, { tickCount: 4 });

  const plotLeft = MARGIN.left;
  const plotRight = chartWidth - MARGIN.right;
  const plotTop = MARGIN.top;
  const plotBottom = chartHeight - MARGIN.bottom;
  const plotWidth = Math.max(1, plotRight - plotLeft);
  const plotHeight = Math.max(1, plotBottom - plotTop);

  const xFor = (index: number): number => {
    if (categories.length <= 1) return plotLeft + plotWidth / 2;
    return plotLeft + (index / (categories.length - 1)) * plotWidth;
  };
  const yFor = (value: number): number => scaleValue(value, scale, plotBottom, plotTop);
  const labelStep = chooseLabelStep(categories.length, plotWidth);

  const rootClass = cx('chart-root', className);
  const hasData = normalized.length > 0 && categories.length > 0 && values.length > 0;

  return (
    <div className={rootClass} data-chart="line">
      {title ? <div className="chart-title">{title}</div> : null}
      {subtitle ? <div className="chart-subtitle">{subtitle}</div> : null}
      {!hasData ? (
        <div className="chart-empty">No data available.</div>
      ) : (
        <>
          {showLegend && normalized.length > 0 ? (
            <div className="chart-legend">
              {normalized.map((entry) => (
                <span key={entry.name} className="chart-legend-item">
                  <span className="chart-swatch" style={{ backgroundColor: entry.color }} aria-hidden="true" />
                  {entry.name}
                </span>
              ))}
            </div>
          ) : null}
          <svg
            className="chart-svg"
            width={chartWidth}
            height={chartHeight}
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label={ariaLabel ?? title ?? 'Line chart'}
          >
            {showGrid ? (
              <g className="chart-grid">
                {scale.ticks.map((tick) => {
                  const y = round(yFor(tick));
                  return (
                    <g key={tick}>
                      <line x1={plotLeft} y1={y} x2={plotRight} y2={y} className="chart-grid-line" />
                      <text x={plotLeft - 8} y={y} dy={4} textAnchor="end" className="chart-axis-label">
                        {valueFormatter(tick)}
                      </text>
                    </g>
                  );
                })}
              </g>
            ) : null}
            <line x1={plotLeft} y1={plotBottom} x2={plotRight} y2={plotBottom} className="chart-axis-line" />
            <g className="chart-x-labels">
              {categories.map((label, index) =>
                index % labelStep === 0 ? (
                  <text
                    key={`${label}-${index}`}
                    x={round(xFor(index))}
                    y={chartHeight - 8}
                    textAnchor="middle"
                    className="chart-axis-label"
                  >
                    {truncateLabel(label)}
                  </text>
                ) : null,
              )}
            </g>
            <g className="chart-series">
              {normalized.map((entry) => {
                const points = entry.points
                  .map((point, index) => ({
                    x: xFor(index),
                    y: yFor(point.value),
                    label: point.label,
                    value: point.value,
                  }))
                  .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
                if (points.length === 0) return null;
                const linePath = buildLinePath(points);
                return (
                  <g key={entry.name}>
                    {showArea && points.length > 1 ? (
                      <path d={buildAreaPath(points, plotBottom)} fill={entry.color} fillOpacity={0.14} stroke="none" />
                    ) : null}
                    {points.length > 1 ? (
                      <path
                        d={linePath}
                        fill="none"
                        stroke={entry.color}
                        strokeWidth={2}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    ) : null}
                    {showPoints
                      ? points.map((point, index) => (
                          <circle
                            key={`${entry.name}-${index}`}
                            cx={round(point.x)}
                            cy={round(point.y)}
                            r={2.75}
                            fill={entry.color}
                            className="chart-point"
                          >
                            <title>{`${entry.name} · ${point.label}: ${valueFormatter(point.value)}`}</title>
                          </circle>
                        ))
                      : null}
                  </g>
                );
              })}
            </g>
          </svg>
        </>
      )}
    </div>
  );
}
