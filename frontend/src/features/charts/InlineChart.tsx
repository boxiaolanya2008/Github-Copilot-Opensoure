import { cx } from '@/lib/utils';
import { BarChart } from './BarChart';
import { LineChart } from './LineChart';
import { Sparkline } from './Sparkline';
import type {
  ChartDatum,
  ChartRow,
  ChartSeries,
  InlineChartInput,
  InlineChartProps,
  InlineChartSpec,
} from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickRows(source: unknown): ChartRow[] {
  if (Array.isArray(source)) return source.filter(isRecord);
  if (isRecord(source) && Array.isArray(source.values)) return source.values.filter(isRecord);
  return [];
}

function extractInput(input: InlineChartInput): { spec: InlineChartSpec; rows: ChartRow[] } {
  const outer = input as Record<string, unknown>;
  const nested = isRecord(outer.chart_spec)
    ? outer.chart_spec
    : isRecord(outer.chartSpec)
      ? outer.chartSpec
      : null;
  const spec = (nested ?? outer) as InlineChartSpec;
  const rowsFromSpec = pickRows(spec.data);
  const rowsFromOuter = pickRows(outer.data);
  const rowsFromValues = pickRows(spec.values);
  const rows = rowsFromSpec.length > 0 ? rowsFromSpec : rowsFromOuter.length > 0 ? rowsFromOuter : rowsFromValues;
  return { spec, rows };
}

function fieldOf(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = fieldOf(item);
      if (found) return found;
    }
    return undefined;
  }
  if (isRecord(value) && typeof value.field === 'string') return value.field;
  return undefined;
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const trimmed = value.trim().replace(/,/g, '');
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

interface BuiltSeries {
  series: ChartSeries[];
  labels: string[];
}

function buildSeriesFromRows(rows: ChartRow[], spec: InlineChartSpec): BuiltSeries {
  if (rows.length === 0) return { series: [], labels: [] };
  const encodings = spec.encodings ?? {};
  const xField = spec.x ?? fieldOf(encodings.x) ?? fieldOf(encodings.category) ?? fieldOf(encodings.label);
  const yField = spec.y ?? fieldOf(encodings.y) ?? fieldOf(encodings.value) ?? fieldOf(encodings.theta);
  const seriesField =
    spec.seriesField ?? fieldOf(encodings.color) ?? fieldOf(encodings.series) ?? fieldOf(encodings.group);

  const firstRow = rows[0];
  const keys = Object.keys(firstRow);
  const xKey =
    xField && keys.includes(xField)
      ? xField
      : keys.find((key) => key !== seriesField && typeof firstRow[key] === 'string') ?? keys[0];
  if (!xKey) return { series: [], labels: [] };

  const numericKeys = keys.filter(
    (key) => key !== xKey && key !== seriesField && rows.some((row) => toNumber(row[key]) !== null),
  );
  const yKey = yField && rows.some((row) => toNumber(row[yField]) !== null) ? yField : numericKeys[0];
  const valueKeys = yKey ? [yKey] : numericKeys;
  if (valueKeys.length === 0) return { series: [], labels: [] };

  const labels = rows.map((row, index) =>
    row[xKey] !== undefined && row[xKey] !== null ? String(row[xKey]) : String(index + 1),
  );

  if (!yKey) {
    const series = valueKeys.map((key) => ({
      name: key,
      data: rows.map((row, index) => ({ label: labels[index], y: toNumber(row[key]) ?? Number.NaN })),
    }));
    return { series, labels };
  }

  if (seriesField && rows.some((row) => row[seriesField] !== undefined)) {
    const groups = new Map<string, ChartDatum[]>();
    rows.forEach((row, index) => {
      const y = toNumber(row[yKey]);
      if (y === null) return;
      const rawGroup = row[seriesField];
      const groupName = rawGroup === undefined || rawGroup === null ? 'Series' : String(rawGroup);
      const list = groups.get(groupName) ?? [];
      list.push({ label: labels[index], y });
      groups.set(groupName, list);
    });
    return {
      series: [...groups.entries()].map(([name, data]) => ({ name, data })),
      labels,
    };
  }

  const data: ChartDatum[] = [];
  rows.forEach((row, index) => {
    const y = toNumber(row[yKey]);
    if (y !== null) data.push({ label: labels[index], y });
  });
  return {
    series: data.length > 0 ? [{ name: spec.y ?? yKey, data }] : [],
    labels,
  };
}

function buildSeriesFromSpec(spec: InlineChartSpec, rows: ChartRow[]): BuiltSeries {
  const fromRows = buildSeriesFromRows(rows, spec);
  if (Array.isArray(spec.series) && spec.series.length > 0) {
    const series: ChartSeries[] = [];
    spec.series.forEach((entry, index) => {
      const fallbackName = entry.name ?? entry.label ?? `Series ${index + 1}`;
      if (Array.isArray(entry.data) && entry.data.length > 0) {
        series.push({ name: fallbackName, color: entry.color, data: entry.data });
        return;
      }
      const entryRows = pickRows(entry.values);
      if (entryRows.length > 0) {
        const built = buildSeriesFromRows(entryRows, spec);
        const data = built.series.length === 1 ? built.series[0].data : built.series.flatMap((item) => item.data);
        if (data.length > 0) series.push({ name: fallbackName, color: entry.color, data });
      }
    });
    if (series.length > 0) return { series, labels: spec.labels ?? fromRows.labels };
  }
  return fromRows;
}

export function InlineChart({ spec: input, className }: InlineChartProps) {
  const { spec, rows } = extractInput(input);
  const { series, labels } = buildSeriesFromSpec(spec, rows);
  const chartType = String(spec.chartType ?? spec.type ?? '').toLowerCase();
  const title = spec.title?.trim() || undefined;
  const subtitle = spec.subtitle?.trim() || undefined;
  const width = typeof spec.width === 'number' && spec.width > 0 ? spec.width : 520;
  const height = typeof spec.height === 'number' && spec.height > 0 ? spec.height : 220;
  const mergedClass = cx('chart-inline', className, spec.className);

  if (series.length === 0) {
    return (
      <div className={cx('chart-root', mergedClass)} data-chart="inline">
        {title ? <div className="chart-title">{title}</div> : null}
        {subtitle ? <div className="chart-subtitle">{subtitle}</div> : null}
        <div className="chart-empty">No chart data to display.</div>
      </div>
    );
  }

  if (/spark/.test(chartType)) {
    const values = series[0].data
      .map((datum) => (typeof datum === 'number' ? datum : datum.y))
      .filter((value) => Number.isFinite(value));
    return (
      <div className={cx('chart-root', mergedClass)} data-chart="sparkline">
        {title ? <div className="chart-title">{title}</div> : null}
        {subtitle ? <div className="chart-subtitle">{subtitle}</div> : null}
        <Sparkline
          data={values}
          width={Math.min(Math.max(width, 48), 200)}
          height={Math.min(Math.max(height, 20), 48)}
          color={spec.color}
          ariaLabel={spec.ariaLabel ?? title ?? 'Trend sparkline'}
        />
      </div>
    );
  }

  const isBar = /bar|column|histogram|pie|donut/.test(chartType);
  const isLine = /line|area|scatter|dot|point/.test(chartType);
  const useBar = isBar || (!isLine && series.length <= 1 && (labels.length > 0 ? labels.length : series[0].data.length) <= 8);

  if (useBar) {
    return (
      <BarChart
        series={series}
        labels={spec.labels ?? labels}
        width={width}
        height={height}
        title={title}
        subtitle={subtitle}
        showLegend={series.length > 1}
        ariaLabel={spec.ariaLabel ?? title ?? 'Inline bar chart'}
        className={mergedClass}
      />
    );
  }

  return (
    <LineChart
      series={series}
      labels={spec.labels ?? labels}
      width={width}
      height={height}
      title={title}
      subtitle={subtitle}
      color={spec.color}
      showArea={/area/.test(chartType)}
      showPoints={series.length <= 4}
      showLegend={series.length > 1}
      ariaLabel={spec.ariaLabel ?? title ?? 'Inline line chart'}
      className={mergedClass}
    />
  );
}
