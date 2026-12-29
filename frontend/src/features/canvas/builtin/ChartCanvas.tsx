import type { CanvasRecord, CanvasStateValue, ChartCanvasState, ChartSeries } from '@shared/domain/canvases';
import { useCanvasDraft } from '../useCanvasDraft';

const SERIES_COLORS = ['var(--accent)', 'var(--success)', 'var(--purple)', 'var(--warning)', 'var(--danger)'];
const CHART_WIDTH = 480;
const CHART_HEIGHT = 220;
const CHART_PADDING = 32;
const CHART_TYPES: Array<NonNullable<ChartCanvasState['chartType']>> = ['bar', 'line', 'area', 'scatter', 'pie'];

function isChartType(value: unknown): value is NonNullable<ChartCanvasState['chartType']> {
  return typeof value === 'string' && (CHART_TYPES as string[]).includes(value);
}

function readChartState(raw: CanvasStateValue): ChartCanvasState {
  const labels = Array.isArray(raw.labels) ? raw.labels.map((label) => String(label)) : [];
  const series: ChartSeries[] = Array.isArray(raw.series)
    ? (raw.series as unknown[])
        .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === 'object')
        .map((entry, index) => ({
          name: typeof entry.name === 'string' && entry.name.length > 0 ? entry.name : `Series ${index + 1}`,
          values: Array.isArray(entry.values) ? entry.values.map((value) => Number(value) || 0) : [],
          color: typeof entry.color === 'string' ? entry.color : undefined,
        }))
    : [];
  const chartType = isChartType(raw.chartType) ? raw.chartType : 'bar';
  return {
    title: typeof raw.title === 'string' ? raw.title : undefined,
    chartType,
    labels,
    series,
  };
}

function seriesColor(series: ChartSeries, index: number): string {
  return series.color ?? SERIES_COLORS[index % SERIES_COLORS.length];
}

function maxValue(series: ChartSeries[]): number {
  let max = 0;
  for (const entry of series) {
    for (const value of entry.values) {
      if (value > max) max = value;
    }
  }
  return max > 0 ? max : 1;
}

function buildPieSlices(values: number[]): Array<{ start: number; end: number }> {
  const total = values.reduce((sum, value) => sum + Math.max(value, 0), 0);
  if (total <= 0) return [];
  let cursor = -Math.PI / 2;
  return values.map((value) => {
    const angle = (Math.max(value, 0) / total) * Math.PI * 2;
    const start = cursor;
    cursor += angle;
    return { start, end: cursor };
  });
}

function describeArc(cx: number, cy: number, radius: number, start: number, end: number): string {
  const x1 = cx + radius * Math.cos(start);
  const y1 = cy + radius * Math.sin(start);
  const x2 = cx + radius * Math.cos(end);
  const y2 = cy + radius * Math.sin(end);
  const largeArc = end - start > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

function ChartPlot({ state }: { state: ChartCanvasState }) {
  const labels = state.labels;
  const series = state.series;
  const chartType = state.chartType ?? 'bar';
  const innerWidth = CHART_WIDTH - CHART_PADDING * 2;
  const innerHeight = CHART_HEIGHT - CHART_PADDING * 2;
  const peak = maxValue(series);

  if (chartType === 'pie') {
    const values = series[0]?.values ?? [];
    const slices = buildPieSlices(values);
    const radius = Math.min(innerWidth, innerHeight) / 2;
    const cx = CHART_WIDTH / 2;
    const cy = CHART_HEIGHT / 2;
    return (
      <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} role="img" aria-label={state.title ?? 'Pie chart'}>
        {slices.map((slice, index) => (
          <path
            key={index}
            d={describeArc(cx, cy, radius, slice.start, slice.end)}
            fill={SERIES_COLORS[index % SERIES_COLORS.length]}
            stroke="var(--bg)"
            strokeWidth={1}
          />
        ))}
      </svg>
    );
  }

  const count = Math.max(labels.length, 1);
  const step = innerWidth / count;

  if (chartType === 'line' || chartType === 'area') {
    const pointX = (index: number) => CHART_PADDING + step * (index + 0.5);
    const pointY = (value: number) => CHART_PADDING + innerHeight - (value / peak) * innerHeight;
    return (
      <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} role="img" aria-label={state.title ?? 'Line chart'}>
        <line x1={CHART_PADDING} y1={CHART_PADDING + innerHeight} x2={CHART_WIDTH - CHART_PADDING} y2={CHART_PADDING + innerHeight} stroke="var(--border)" />
        {series.map((entry, seriesIndex) => {
          const points = entry.values.map((value, index) => `${pointX(index)},${pointY(value)}`).join(' ');
          const color = seriesColor(entry, seriesIndex);
          const areaPoints = `${pointX(0)},${CHART_PADDING + innerHeight} ${points} ${pointX(entry.values.length - 1)},${CHART_PADDING + innerHeight}`;
          return (
            <g key={entry.name}>
              {chartType === 'area' && entry.values.length > 0 ? <polygon points={areaPoints} fill={color} opacity={0.18} /> : null}
              <polyline points={points} fill="none" stroke={color} strokeWidth={2} />
              {entry.values.map((value, index) => (
                <circle key={index} cx={pointX(index)} cy={pointY(value)} r={3} fill={color} />
              ))}
            </g>
          );
        })}
      </svg>
    );
  }

  if (chartType === 'scatter') {
    const pointX = (index: number) => CHART_PADDING + step * (index + 0.5) + (index % 2 === 0 ? -6 : 6);
    const pointY = (value: number) => CHART_PADDING + innerHeight - (value / peak) * innerHeight;
    return (
      <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} role="img" aria-label={state.title ?? 'Scatter chart'}>
        <line x1={CHART_PADDING} y1={CHART_PADDING + innerHeight} x2={CHART_WIDTH - CHART_PADDING} y2={CHART_PADDING + innerHeight} stroke="var(--border)" />
        {series.map((entry, seriesIndex) =>
          entry.values.map((value, index) => (
            <circle key={`${entry.name}-${index}`} cx={pointX(index)} cy={pointY(value)} r={4} fill={seriesColor(entry, seriesIndex)} />
          )),
        )}
      </svg>
    );
  }

  const groupWidth = step;
  const barWidth = Math.max(4, (groupWidth * 0.7) / Math.max(series.length, 1));
  return (
    <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} role="img" aria-label={state.title ?? 'Bar chart'}>
      <line x1={CHART_PADDING} y1={CHART_PADDING + innerHeight} x2={CHART_WIDTH - CHART_PADDING} y2={CHART_PADDING + innerHeight} stroke="var(--border)" />
      {series.map((entry, seriesIndex) =>
        entry.values.map((value, index) => {
          const height = (value / peak) * innerHeight;
          const x = CHART_PADDING + groupWidth * index + groupWidth * 0.15 + barWidth * seriesIndex;
          const y = CHART_PADDING + innerHeight - height;
          return <rect key={`${entry.name}-${index}`} x={x} y={y} width={barWidth} height={Math.max(height, 0)} rx={2} fill={seriesColor(entry, seriesIndex)} />;
        }),
      )}
      {labels.map((label, index) => (
        <text
          key={`${label}-${index}`}
          x={CHART_PADDING + groupWidth * (index + 0.5)}
          y={CHART_HEIGHT - 8}
          textAnchor="middle"
          fontSize={10}
          fill="var(--fg-muted)"
        >
          {label}
        </text>
      ))}
    </svg>
  );
}

export function ChartCanvas({ canvas }: { canvas: CanvasRecord }) {
  const { draft, updateDraft } = useCanvasDraft(canvas, readChartState);
  const hasData = (draft.series ?? []).some((entry) => entry.values.length > 0) && (draft.labels ?? []).length > 0;
  return (
    <>
      <div className="canvas-toolbar">
        <span>{draft.title ?? 'Untitled chart'}</span>
        <span className="canvas-toolbar-grow" />
        <select
          className="ui-select"
          aria-label="Chart type"
          value={draft.chartType ?? 'bar'}
          onChange={(event) => updateDraft({ chartType: event.target.value as ChartCanvasState['chartType'] })}
        >
          {CHART_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </div>
      {hasData ? (
        <div className="canvas-chart">
          <ChartPlot state={draft} />
          <div className="canvas-chart-legend">
            {(draft.series ?? []).map((entry, index) => (
              <span className="canvas-chart-legend-item" key={entry.name}>
                <span className="canvas-chart-swatch" style={{ background: seriesColor(entry, index) }} />
                {entry.name}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="canvas-state">
          <p className="canvas-state-title">No chart data</p>
          <p className="canvas-state-description">This chart has no series data to display yet.</p>
        </div>
      )}
    </>
  );
}
