import { resolveCartesian, seriesColor, type CartesianInput } from './chartSpec';
import { CartesianAxes, computeCartesianLayout } from './LineChart';

export interface BarChartProps extends CartesianInput {
  width?: number;
  height?: number;
  className?: string;
  title?: string;
  colors?: string[];
  showGrid?: boolean;
  showLegend?: boolean;
  stacked?: boolean;
  ariaLabel?: string;
}

export function BarChart({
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
  stacked = false,
  ariaLabel,
}: BarChartProps) {
  const { labels, series } = resolveCartesian({ labels: labelsProp, series: seriesProp, data });
  const layout = computeCartesianLayout(labels, series, width, height);

  if (series.length === 0 || labels.length === 0) {
    return (
      <div className={className} data-chart="bar">
        <div className="flex h-40 items-center justify-center text-caption text-muted">No data</div>
      </div>
    );
  }

  const categoryWidth = layout.plotWidth / Math.max(1, layout.count);
  const groupPad = categoryWidth * 0.18;
  const seriesCount = stacked ? 1 : series.length;
  const barWidth = Math.max(2, (categoryWidth - groupPad * 2) / seriesCount);
  const baseline = layout.yAt(Math.max(0, layout.min));

  return (
    <div className={className} data-chart="bar">
      {title ? <div className="mb-1 text-body-small text-default">{title}</div> : null}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto' }}
        role="img"
        aria-label={ariaLabel ?? title ?? 'Bar chart'}
      >
        <CartesianAxes labels={labels} layout={layout} width={width} height={height} showGrid={showGrid} />
        {labels.map((_, categoryIndex) => {
          const groupX = layout.plotLeft + categoryIndex * categoryWidth + groupPad;
          if (stacked) {
            let positiveBase = Math.max(0, layout.min);
            let negativeBase = Math.min(0, layout.max);
            return (
              <g key={categoryIndex}>
                {series.map((item, seriesIndex) => {
                  const value = Number.isFinite(item.values[categoryIndex]) ? item.values[categoryIndex] : 0;
                  const baseValue = value >= 0 ? positiveBase : negativeBase;
                  const nextValue = baseValue + value;
                  if (value >= 0) positiveBase = nextValue;
                  else negativeBase = nextValue;
                  const yTop = layout.yAt(Math.max(baseValue, nextValue));
                  const yBottom = layout.yAt(Math.min(baseValue, nextValue));
                  return (
                    <rect
                      key={seriesIndex}
                      x={groupX}
                      y={yTop}
                      width={barWidth}
                      height={Math.max(1, yBottom - yTop)}
                      rx={2}
                      fill={seriesColor(seriesIndex, colors?.[seriesIndex])}
                    />
                  );
                })}
              </g>
            );
          }
          return (
            <g key={categoryIndex}>
              {series.map((item, seriesIndex) => {
                const raw = Number.isFinite(item.values[categoryIndex]) ? item.values[categoryIndex] : 0;
                const y = layout.yAt(raw);
                const top = Math.min(y, baseline);
                const barHeight = Math.max(1, Math.abs(baseline - y));
                return (
                  <rect
                    key={seriesIndex}
                    x={groupX + seriesIndex * barWidth}
                    y={top}
                    width={Math.max(2, barWidth - 2)}
                    height={barHeight}
                    rx={2}
                    fill={seriesColor(seriesIndex, colors?.[seriesIndex])}
                  />
                );
              })}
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

export default BarChart;
