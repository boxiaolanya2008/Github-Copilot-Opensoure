import type { ChartDatum, ChartSeries } from './types';

export const CHART_PALETTE = [
  'var(--accent)',
  'var(--success)',
  'var(--warning)',
  'var(--purple)',
  'var(--danger)',
  'var(--fg-muted)',
];

export interface NormalizedPoint {
  label: string;
  value: number;
}

export interface NormalizedSeries {
  name: string;
  color: string;
  points: NormalizedPoint[];
}

export interface AxisScale {
  min: number;
  max: number;
  ticks: number[];
}

export function normalizePoints(data: ChartDatum[], labels?: string[]): NormalizedPoint[] {
  const points: NormalizedPoint[] = [];
  data.forEach((datum, index) => {
    if (typeof datum === 'number') {
      if (Number.isFinite(datum)) {
        points.push({ label: labels?.[index] ?? String(index + 1), value: datum });
      }
      return;
    }
    if (!datum || typeof datum !== 'object') return;
    if (!Number.isFinite(datum.y)) return;
    const label =
      datum.label ?? (datum.x !== undefined ? String(datum.x) : labels?.[index] ?? String(index + 1));
    points.push({ label, value: datum.y });
  });
  return points;
}

export function normalizeSeries(series: ChartSeries[], labels?: string[], colorOverride?: string): NormalizedSeries[] {
  return series.map((entry, seriesIndex) => ({
    name: entry.name || `Series ${seriesIndex + 1}`,
    color:
      entry.color ??
      (colorOverride && series.length === 1
        ? colorOverride
        : CHART_PALETTE[seriesIndex % CHART_PALETTE.length]),
    points: normalizePoints(entry.data ?? [], labels),
  }));
}

export function collectCategoryLabels(series: NormalizedSeries[], labels?: string[]): string[] {
  const maxLength = series.reduce((longest, entry) => Math.max(longest, entry.points.length), 0);
  if (labels && labels.length > 0) {
    return labels.length >= maxLength ? labels.slice() : [...labels, ...Array.from({ length: maxLength - labels.length }, (_, index) => String(labels.length + index + 1))];
  }
  return Array.from({ length: maxLength }, (_, index) => {
    for (const entry of series) {
      const point = entry.points[index];
      if (point) return point.label;
    }
    return String(index + 1);
  });
}

export function niceStep(range: number, tickCount: number): number {
  const raw = range / Math.max(1, tickCount);
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  let step: number;
  if (normalized <= 1) step = 1;
  else if (normalized <= 2) step = 2;
  else if (normalized <= 5) step = 5;
  else step = 10;
  return step * magnitude;
}

export function computeAxisScale(
  values: number[],
  options: { tickCount?: number; includeZero?: boolean } = {},
): AxisScale {
  const { tickCount = 4, includeZero = false } = options;
  const finite = values.filter(Number.isFinite);
  if (finite.length === 0) return { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1] };

  let min = Math.min(...finite);
  let max = Math.max(...finite);
  if (includeZero) {
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }

  const step = niceStep(max - min, tickCount);
  const niceMin = Math.floor(min / step) * step;
  const niceMax = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  const count = Math.round((niceMax - niceMin) / step);
  for (let index = 0; index <= count; index += 1) {
    ticks.push(Number((niceMin + index * step).toPrecision(12)));
  }
  return { min: niceMin, max: niceMax, ticks };
}

export function scaleValue(value: number, scale: AxisScale, start: number, end: number): number {
  if (scale.max === scale.min) return (start + end) / 2;
  const ratio = (value - scale.min) / (scale.max - scale.min);
  return start + (end - start) * ratio;
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '';
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${trimDecimal(value / 1e9)}B`;
  if (abs >= 1e6) return `${trimDecimal(value / 1e6)}M`;
  if (abs >= 1e3) return `${trimDecimal(value / 1e3)}k`;
  if (abs >= 100) return String(Math.round(value));
  if (abs > 0 && abs < 1) return value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return trimDecimal(value);
}

function trimDecimal(value: number): string {
  return value.toFixed(1).replace(/\.0$/, '');
}

export function buildLinePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${round(point.x)} ${round(point.y)}`)
    .join(' ');
}

export function buildAreaPath(points: Array<{ x: number; y: number }>, baselineY: number): string {
  if (points.length === 0) return '';
  const first = points[0];
  const last = points[points.length - 1];
  const line = buildLinePath(points);
  return `${line} L ${round(last.x)} ${round(baselineY)} L ${round(first.x)} ${round(baselineY)} Z`;
}

export function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function chooseLabelStep(count: number, availableWidth: number, minLabelSpacing = 56): number {
  if (count <= 1) return 1;
  const maxLabels = Math.max(2, Math.floor(availableWidth / minLabelSpacing));
  return Math.max(1, Math.ceil(count / maxLabels));
}
