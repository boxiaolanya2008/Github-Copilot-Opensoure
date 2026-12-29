import type { ReactNode } from 'react';

export interface ChartPoint {
  x?: number | string;
  y: number;
  label?: string;
}

export type ChartDatum = number | ChartPoint;

export interface ChartSeries {
  name: string;
  data: ChartDatum[];
  color?: string;
}

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
}

export interface LineChartProps {
  series: ChartSeries[];
  labels?: string[];
  width?: number;
  height?: number;
  title?: string;
  subtitle?: string;
  showLegend?: boolean;
  showGrid?: boolean;
  showArea?: boolean;
  showPoints?: boolean;
  color?: string;
  className?: string;
  ariaLabel?: string;
  valueFormatter?: (value: number) => string;
}

export interface BarChartProps {
  data?: BarDatum[];
  series?: ChartSeries[];
  labels?: string[];
  width?: number;
  height?: number;
  title?: string;
  subtitle?: string;
  showLegend?: boolean;
  showGrid?: boolean;
  className?: string;
  ariaLabel?: string;
  valueFormatter?: (value: number) => string;
}

export interface SparklineProps {
  data: number[];
  width?: number;
  height?: number;
  color?: string;
  strokeWidth?: number;
  showArea?: boolean;
  showLastPoint?: boolean;
  className?: string;
  ariaLabel?: string;
}

export interface StatTileProps {
  label: string;
  value: string | number;
  delta?: number | string;
  trend?: 'up' | 'down' | 'flat';
  hint?: string;
  icon?: ReactNode;
  className?: string;
  onClick?: () => void;
}

export type ChartRow = Record<string, unknown>;

export interface ChartEncodingChannel {
  field?: string;
  type?: string;
  aggregate?: string;
  title?: string;
}

export type ChartEncodingValue = string | ChartEncodingChannel | Array<string | ChartEncodingChannel>;

export interface InlineChartSeriesInput {
  name?: string;
  label?: string;
  color?: string;
  data?: ChartDatum[];
  values?: ChartRow[];
}

export interface InlineChartSpec {
  chartType?: string;
  type?: string;
  title?: string;
  subtitle?: string;
  x?: string;
  y?: string;
  seriesField?: string;
  labels?: string[];
  series?: InlineChartSeriesInput[];
  data?: ChartRow[] | { values?: ChartRow[] };
  values?: ChartRow[];
  encodings?: Record<string, ChartEncodingValue>;
  width?: number;
  height?: number;
  color?: string;
  ariaLabel?: string;
  className?: string;
  [key: string]: unknown;
}

export interface InlineChartArtifact {
  chart_spec?: InlineChartSpec;
  chartSpec?: InlineChartSpec;
  data?: { values?: ChartRow[] } | ChartRow[];
  [key: string]: unknown;
}

export type InlineChartInput = InlineChartSpec | InlineChartArtifact;

export interface InlineChartProps {
  spec: InlineChartInput;
  className?: string;
}
