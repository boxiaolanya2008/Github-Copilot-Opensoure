# Charts and stat tiles (`@/features/charts`)

Hand-drawn SVG charts for dashboards, inline chat charts and compact KPI rows. No charting dependency; every color
is a CSS variable (`var(--accent)`, `var(--success)`, …), so charts follow light/dark themes automatically.

## Usage

```tsx
import { LineChart, BarChart, Sparkline, StatTile, InlineChart } from '@/features/charts';

<LineChart series={[{ name: 'Sessions', data: [3, 7, 5, 9] }]} labels={['W1', 'W2', 'W3', 'W4']} />
<BarChart data={[{ label: 'Repo A', value: 12 }, { label: 'Repo B', value: 7 }]} />
<Sparkline data={[2, 4, 3, 8, 6]} />
<StatTile label="Open PRs" value={14} delta={-3} trend="down" />
<InlineChart spec={spec} />
```

## Public exports (`index.tsx`)

| Export | Props | Description |
|---|---|---|
| `LineChart` | `{ series, labels?, width?, height?, title?, subtitle?, showLegend?, showGrid?, showArea?, showPoints?, color?, className?, ariaLabel?, valueFormatter? }` | Multi-series line/area chart with grid, y-axis ticks, x labels and hover titles. `series[].data` accepts numbers or `{ x, y, label }` points. |
| `BarChart` | `{ data?, series?, labels?, width?, height?, title?, subtitle?, showLegend?, showGrid?, className?, ariaLabel?, valueFormatter? }` | Single-series bars via `data: { label, value, color? }[]` or grouped bars via `series`; zero baseline, supports negatives. |
| `Sparkline` | `{ data, width?, height?, color?, strokeWidth?, showArea?, showLastPoint?, className?, ariaLabel? }` | Tiny trend line with area fill and `data-trend` (`up`/`down`). |
| `StatTile` | `{ label, value, delta?, trend?, hint?, icon?, className?, onClick? }` | KPI card; interactive (button semantics) when `onClick` is given. |
| `InlineChart` | `{ spec, className? }` | Normalizes a Copilot `chart_spec` artifact (or plain spec) into one of the charts above. |
| `normalizeSeries`, `normalizePoints`, `collectCategoryLabels` | — | Data normalization helpers (`ChartSeries` → `NormalizedSeries`). |
| `computeAxisScale`, `niceStep`, `scaleValue`, `formatCompactNumber`, `chooseLabelStep` | — | Axis/scale math helpers. |
| `CHART_PALETTE` | — | CSS variable color sequence for multi-series charts. |

## InlineChart spec contract

`spec` accepts either a plain object or a chart artifact:

```ts
interface InlineChartArtifact {
  chart_spec?: InlineChartSpec;   // chartSpec also accepted
  data?: { values?: ChartRow[] } | ChartRow[];
}
```

Supported fields: `chartType`/`type`, `title`, `subtitle`, `encodings` (`x`, `y`, `color`/`series`/`group` as
field names or `{ field }` objects), `x`, `y`, `seriesField`, `labels`, `series` (`[{ name, color, data | values }]`),
`data` (`ChartRow[]` or `{ values }`), `values`, `width`, `height`, `color`, `ariaLabel`.

Chart type routing: `*spark*` → `Sparkline`; `*bar*`/`*column*`/`*histogram*`/`*pie*`/`*donut*` → `BarChart` (pie data
is shown as bars); `*line*`/`*area*`/`*scatter*`/`*dot*` → `LineChart`; otherwise bars for short single-series data
and lines otherwise. Empty or unparseable specs render a "No chart data to display." state.

## Files

| File | Responsibility |
|---|---|
| `types.ts` | Prop, data, spec and artifact types |
| `chartMath.ts` | Normalization, nice axis ticks, path builders, compact number formatting |
| `LineChart.tsx` | Multi-series line/area SVG chart |
| `BarChart.tsx` | Single/grouped vertical bar SVG chart |
| `Sparkline.tsx` | Compact trend SVG |
| `StatTile.tsx` | KPI tile |
| `InlineChart.tsx` | `chart_spec` normalization and chart selection |
| `charts.css` | Styles prefixed `chart-`, using global design tokens |
| `index.tsx` | Barrel (imports `charts.css`) |
