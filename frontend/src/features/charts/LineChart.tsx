import { useId } from 'react';
import {
  dataRange,
  formatNumber,
  niceMax,
  resolveCartesian,
  seriesColor,
  type CartesianInput,
  type ChartSeries,
} from './chartSpec';

export interface LineChartProps extends CartesianInput {
  width?: number;
  height?: number;
  className?: string;
  title?: string;
  colors?: string[];
  showGrid?: boolean;
  showLegend?: boolean;
  area?: boolean;
  ariaLabel?: string;
}

const PADDING = { top: 16, right: 16, bottom: 28, left: 46 };

export function computeCartesianLayout(labels: string[], series: ChartSeries[], width: number, height: number) {
  const range = dataRange(series);
  const max = niceMax(range.max);
  const min = range.min < 0 ? -niceMax(-range.min) : 0;
  const plotLeft = PADDING.left;
  const plotTop = PADDING.top;
  const plotWidth = Math.max(10, width - PADDING.left - PADDING.right);
  const plotHeight = Math.max(10, height - PADDING.top - PADDING.bottom);
  const span = max - min || 1;
  const count = Math.max(1, labels.length, ...series.map((item) => item.values.length));
  const xAt = (index: number) => (count === 1 ? plotLeft + plotWidth / 2 : plotLeft + (plotWidth * index) / (count - 1));
  const yAt = (value: number) => plotTop + plotHeight - ((value - min) / span) * plotHeight;
  return { min, max, span, plotLeft, plotTop, plotWidth, plotHeight, count, xAt, yAt };
}

export function CartesianAxes({
  labels,
  layout,
  width,
  height,
  showGrid = true,
}: {
  labels: string[];
  layout: ReturnType<typeof computeCartesianLayout>;
  width: number;
  height: number;
  showGrid?: boolean;
}) {
  const ticks = 4;
  const tickValues = Array.from({ length: ticks + 1 }, (_, index) => layout.min + (layout.span * index) / ticks);
  const maxLabels = Math.max(1, Math.floor(layout.plotWidth / 64));
  const step = Math.max(1, Math.ceil(labels.length / maxLabels));
  return (
    <g aria-hidden="true" fontFamily="inherit" fontSize={11} fill="var(--text-color-muted)">
      {tickValues.map((tick, index) => {
        const y = layout.yAt(tick);
        return (
          <g key={`tick-${index}`}>
            {showGrid ? (
              <line
                x1={layout.plotLeft}
                x2={width - PADDING.right}
                y1={y}
                y2={y}
                stroke="var(--border-color-muted)"
                strokeWidth={1}
                strokeDasharray={index === 0 ? undefined : '2 3'}
              />
            ) : null}
            <text x={layout.plotLeft - 8} y={y} textAnchor="end" dominantBaseline="central">
              {formatNumber(Number(tick.toFixed(4)))}
            </text>
          </g>
        );
      })}
      <line
        x1={layout.plotLeft}
        x2={width - PADDING.right}
        y1={height - PADDING.bottom}
        y2={height - PADDING.bottom}
        stroke="var(--border-color-default)"
        strokeWidth={1}
      />
      {labels.map((label, index) => {
        if (index % step !== 0 && index !== labels.length - 1) return null;
        const x = labels.length === 1 ? layout.plotLeft + layout.plotWidth / 2 : layout.plotLeft + (layout.plotWidth * index) / Math.max(1, labels.length - 1);
        return (
          <text key={`label-${index}`} x={x} y={height - PADDING.bottom + 16} textAnchor="middle">
            {label.length > 12 ? `${label.slice(0, 11)}…` : label}
          </text>
        );
      })}
    </g>
  );
}

export function LineChart({
  labels: labelsProp,
  series: seriesProp,
  data,
  width = 640,
  height = 280,
  className,
  title,
  colors,
  showGrid = true,
  showLegend = false,
  area = false,
  ariaLabel,
}: LineChartProps) {
  const { labels, series } = resolveCartesian({ labels: labelsProp, series: seriesProp, data });
  const layout = computeCartesianLayout(labels, series, width, height);
  const gradientBase = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  if (series.length === 0 || labels.length === 0) {
    return (
      <div className={className} data-chart="line">
        <div className="flex h-40 items-center justify-center text-caption text-muted">No data</div>
      </div>
    );
  }

  const showPoints = layout.count <= 60;

  return (
    <div className={className} data-chart="line">
      {title ? <div className="mb-1 text-body-small text-default">{title}</div> : null}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto' }}
        role="img"
        aria-label={ariaLabel ?? title ?? 'Line chart'}
      >
        <CartesianAxes labels={labels} layout={layout} width={width} height={height} showGrid={showGrid} />
        {series.map((item, seriesIndex) => {
          const color = seriesColor(seriesIndex, colors?.[seriesIndex]);
          const points = item.values.map((value, index) => ({
            x: layout.count === 1 ? layout.plotLeft + layout.plotWidth / 2 : layout.plotLeft + (layout.plotWidth * index) / Math.max(1, layout.count - 1),
            y: layout.yAt(Number.isFinite(value) ? value : 0),
          }));
          if (points.length === 0) return null;
          const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ');
          const baseline = layout.yAt(Math.max(0, layout.min));
          const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(2)} ${baseline.toFixed(2)} L${points[0].x.toFixed(2)} ${baseline.toFixed(2)} Z`;
          return (
            <g key={seriesIndex} data-chart-series={item.name ?? seriesIndex}>
              {area ? (
                <>
                  <defs>
                    <linearGradient id={`line-fill-${gradientBase}-${seriesIndex}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={color} stopOpacity={0.22} />
                      <stop offset="100%" stopColor={color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <path d={areaPath} fill={`url(#line-fill-${gradientBase}-${seriesIndex})`} stroke="none" />
                </>
              ) : null}
              <path d={linePath} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              {showPoints
                ? points.map((point, pointIndex) => (
                    <circle key={pointIndex} cx={point.x} cy={point.y} r={2.5} fill={color} />
                  ))
                : null}
            </g>
          );
        })}
      </svg>
      {showLegend && series.length > 1 ? (
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
          {series.map((item, index) => (
            <span key={index} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block rounded-full"
                style={{ width: 8, height: 8, background: seriesColor(index, colors?.[index]) }}
              />
              {item.name ?? `Series ${index + 1}`}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default LineChart;
