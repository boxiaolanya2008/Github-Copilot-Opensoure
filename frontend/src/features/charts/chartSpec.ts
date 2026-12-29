export type ChartKind = 'line' | 'area' | 'bar' | 'scatter' | 'pie';

export interface ChartPoint {
  label: string;
  value: number;
}

export interface ChartSeries {
  name?: string;
  values: number[];
}

export interface NormalizedChart {
  kind: ChartKind;
  title?: string;
  labels: string[];
  series: ChartSeries[];
}

export const CHART_COLORS = [
  'var(--text-color-accent)',
  'var(--text-color-success)',
  'var(--text-color-attention)',
  'var(--text-color-danger)',
  'var(--text-color-muted)',
];

export function seriesColor(index: number, override?: string): string {
  return override ?? CHART_COLORS[index % CHART_COLORS.length];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function fieldOf(channel: unknown): string | undefined {
  if (typeof channel === 'string') return channel;
  if (isRecord(channel)) {
    if (typeof channel.field === 'string') return channel.field;
    if (typeof channel.value === 'string') return channel.value;
  }
  return undefined;
}

function detectKind(raw: Record<string, unknown>): ChartKind {
  const candidates = [raw.chartType, raw.type, raw.mark, isRecord(raw.mark) ? raw.mark.type : undefined, raw.chart_type]
    .map((value) => (typeof value === 'string' ? value.toLowerCase() : undefined))
    .filter((value): value is string => Boolean(value));
  for (const candidate of candidates) {
    if (candidate.includes('area')) return 'area';
    if (candidate.includes('line')) return 'line';
    if (candidate.includes('bar') || candidate.includes('column') || candidate.includes('histogram')) return 'bar';
    if (candidate.includes('scatter') || candidate.includes('point') || candidate.includes('dot')) return 'scatter';
    if (candidate.includes('pie') || candidate.includes('donut') || candidate.includes('arc')) return 'pie';
  }
  return 'line';
}

function toRows(value: unknown): unknown[] | null {
  if (Array.isArray(value)) return value;
  if (isRecord(value) && Array.isArray(value.values)) return value.values;
  return null;
}

function coerceNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim();
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function normalizeChartSpec(input: unknown): NormalizedChart | null {
  if (!isRecord(input)) return null;
  const spec = isRecord(input.chart_spec) ? input.chart_spec : isRecord(input.spec) ? input.spec : input;
  const encodings = isRecord(spec.encodings) ? spec.encodings : isRecord(spec.encoding) ? spec.encoding : undefined;

  const rawRows = toRows(spec.data) ?? toRows(input.data);
  if (!rawRows || rawRows.length === 0) return null;

  const title = asString(spec.title) ?? asString(input.title);
  const kind = detectKind(spec);

  const firstRow = rawRows[0];
  if (typeof firstRow === 'number' || typeof firstRow === 'string') {
    const values = rawRows.map(coerceNumber);
    return {
      kind,
      title,
      labels: values.map((_, index) => String(index + 1)),
      series: [{ values }],
    };
  }

  const rows = rawRows.filter(isRecord);
  if (rows.length === 0) return null;

  const keys = Object.keys(rows[0]);
  let xField = encodings ? fieldOf(encodings.x) : undefined;
  let yField = encodings ? fieldOf(encodings.y) : undefined;
  const colorField = encodings ? fieldOf(encodings.color) ?? fieldOf(encodings.series) ?? fieldOf(encodings.detail) : undefined;

  if (!xField || !keys.includes(xField)) {
    xField = keys.find((key) => rows.some((row) => typeof row[key] === 'string'));
  }
  if (!yField || !keys.includes(yField)) {
    yField = keys.find((key) => key !== xField && rows.some((row) => typeof row[key] === 'number'));
  }

  if (!yField) {
    const numericKeys = keys.filter((key) => rows.every((row) => typeof row[key] === 'number' || row[key] === undefined || row[key] === null));
    if (numericKeys.length === 0) return null;
    const labels = rows.map((row, index) => (xField ? String(row[xField] ?? index) : String(index + 1)));
    return { kind, title, labels, series: numericKeys.map((key) => ({ name: key, values: rows.map((row) => coerceNumber(row[key])) })) };
  }

  const labels = rows.map((row, index) => (xField ? String(row[xField] ?? index + 1) : String(index + 1)));

  if (colorField) {
    const groups = new Map<string, number[]>();
    rows.forEach((row, index) => {
      const name = String(row[colorField] ?? 'Series');
      const values = groups.get(name) ?? new Array<number>(rows.length).fill(0);
      values[index] = coerceNumber(row[yField!]);
      groups.set(name, values);
    });
    return { kind, title, labels, series: [...groups.entries()].map(([name, values]) => ({ name, values })) };
  }

  return { kind, title, labels, series: [{ name: asString(spec.yLabel) ?? undefined, values: rows.map((row) => coerceNumber(row[yField!])) }] };
}

export function parseChartCode(code: string): NormalizedChart | null {
  try {
    return normalizeChartSpec(JSON.parse(code));
  } catch {
    return null;
  }
}

export function niceMax(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const fraction = value / 10 ** exponent;
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return niceFraction * 10 ** exponent;
}

export function dataRange(series: ChartSeries[]): { min: number; max: number } {
  let min = 0;
  let max = 0;
  let seen = false;
  for (const item of series) {
    for (const raw of item.values) {
      const value = Number.isFinite(raw) ? raw : 0;
      if (!seen) {
        min = value;
        max = value;
        seen = true;
      } else {
        if (value < min) min = value;
        if (value > max) max = value;
      }
    }
  }
  if (!seen) return { min: 0, max: 1 };
  if (min > 0) min = 0;
  if (max < 0) max = 0;
  if (min === max) max = min + 1;
  return { min, max };
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}K`;
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(2).replace(/\.?0+$/, '');
}

export function chartFromPoints(points: ChartPoint[]): { labels: string[]; series: ChartSeries[] } {
  return {
    labels: points.map((point) => point.label),
    series: [{ values: points.map((point) => point.value) }],
  };
}

export interface CartesianInput {
  labels?: string[];
  series?: ChartSeries[];
  data?: ChartPoint[];
}

export function resolveCartesian(input: CartesianInput): { labels: string[]; series: ChartSeries[] } {
  if (input.data && input.data.length > 0 && !input.series) return chartFromPoints(input.data);
  const series = input.series && input.series.length > 0 ? input.series : input.data ? [chartFromPoints(input.data).series[0]] : [];
  const labels = input.labels && input.labels.length > 0 ? input.labels : input.data ? input.data.map((point) => point.label) : [];
  if (labels.length === 0 && series.length > 0) {
    return { labels: series[0].values.map((_, index) => String(index + 1)), series };
  }
  return { labels, series };
}
