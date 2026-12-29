import { cx } from '@/lib/utils';
import {
  CHART_PALETTE,
  chooseLabelStep,
  collectCategoryLabels,
  computeAxisScale,
  formatCompactNumber,
  normalizeSeries,
  round,
  scaleValue,
} from './chartMath';
import type { BarChartProps } from './types';

const MARGIN = { top: 14, right: 18, bottom: 28, left: 48 };

function truncateLabel(value: string, maxLength = 12): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}

export function BarChart({
  data,
  series,
  labels,
  width = 520,
  height = 220,
  title,
  subtitle,
  showLegend = true,
  showGrid = true,
  className,
  ariaLabel,
  valueFormatter = formatCompactNumber,
}: BarChartProps) {
  const chartWidth = Math.max(160, width);
  const chartHeight = Math.max(100, height);

  const usingSeries = Boolean(series && series.length > 0);
  const normalized = usingSeries
    ? normalizeSeries(series ?? [], labels)
    : (data ?? []).length > 0
      ? [
          {
            name: title ?? 'Value',
            color: CHART_PALETTE[0],
            points: (data ?? []).map((datum, index) => ({
              label: datum.label ?? String(index + 1),
              value: datum.value,
              color: datum.color,
            })),
          },
        ]
      : [];

  const categories = collectCategoryLabels(
    normalized.map((entry) => ({ ...entry, points: entry.points.map(({ label, value }) => ({ label, value })) })),
    labels,
  );
  const values = normalized.flatMap((entry) => entry.points.map((point) => point.value));
  const scale = computeAxisScale(values, { tickCount: 4, includeZero: true });

  const plotLeft = MARGIN.left;
  const plotRight = chartWidth - MARGIN.right;
  const plotTop = MARGIN.top;
  const plotBottom = chartHeight - MARGIN.bottom;
  const plotWidth = Math.max(1, plotRight - plotLeft);

  const yFor = (value: number): number => scaleValue(value, scale, plotBottom, plotTop);
  const zeroY = Math.min(plotBottom, Math.max(plotTop, yFor(0)));
  const bandWidth = plotWidth / Math.max(1, categories.length);
  const innerPadding = Math.min(10, bandWidth * 0.16);
  const bandInner = Math.max(1, bandWidth - innerPadding * 2);
  const slotCount = Math.max(1, normalized.length);
  const barGap = slotCount > 1 ? 2 : 0;
  const barWidth = Math.max(2, Math.min(36, (bandInner - barGap * (slotCount - 1)) / slotCount));
  const barsTotalWidth = slotCount * barWidth + barGap * (slotCount - 1);
  const labelStep = chooseLabelStep(categories.length, plotWidth, 48);

  const rootClass = cx('chart-root', className);
  const hasData = normalized.length > 0 && categories.length > 0 && values.length > 0;

  return (
    <div className={rootClass} data-chart="bar">
      {title ? <div className="chart-title">{title}</div> : null}
      {subtitle ? <div className="chart-subtitle">{subtitle}</div> : null}
      {!hasData ? (
        <div className="chart-empty">No data available.</div>
      ) : (
        <>
          {showLegend && (usingSeries || normalized.length > 1) ? (
            <div className="chart-legend">
              {normalized.map((entry, index) => (
                <span key={`${entry.name}-${index}`} className="chart-legend-item">
                  <span
                    className="chart-swatch"
                    style={{ backgroundColor: usingSeries ? entry.color : CHART_PALETTE[0] }}
                    aria-hidden="true"
                  />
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
            aria-label={ariaLabel ?? title ?? 'Bar chart'}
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
            <line x1={plotLeft} y1={round(zeroY)} x2={plotRight} y2={round(zeroY)} className="chart-axis-line" />
            <g className="chart-bars">
              {categories.map((category, categoryIndex) => {
                const slotStart = plotLeft + categoryIndex * bandWidth + (bandWidth - barsTotalWidth) / 2;
                return normalized.map((entry, seriesIndex) => {
                  const point = entry.points[categoryIndex] as
                    | { label: string; value: number; color?: string }
                    | undefined;
                  if (!point || !Number.isFinite(point.value)) return null;
                  const valueY = yFor(point.value);
                  const rectY = Math.min(valueY, zeroY);
                  const rectHeight = Math.max(0, Math.abs(zeroY - valueY));
                  const fill = point.color ?? entry.color;
                  const x = slotStart + seriesIndex * (barWidth + barGap);
                  return (
                    <rect
                      key={`${categoryIndex}-${entry.name}-${seriesIndex}`}
                      x={round(x)}
                      y={round(rectY)}
                      width={round(barWidth)}
                      height={round(rectHeight)}
                      rx={2}
                      fill={fill}
                      className="chart-bar"
                    >
                      <title>{`${entry.name} · ${category}: ${valueFormatter(point.value)}`}</title>
                    </rect>
                  );
                });
              })}
            </g>
            <g className="chart-x-labels">
              {categories.map((category, index) =>
                index % labelStep === 0 ? (
                  <text
                    key={`${category}-${index}`}
                    x={round(plotLeft + index * bandWidth + bandWidth / 2)}
                    y={chartHeight - 8}
                    textAnchor="middle"
                    className="chart-axis-label"
                  >
                    {truncateLabel(category)}
                  </text>
                ) : null,
              )}
            </g>
          </svg>
        </>
      )}
    </div>
  );
}
