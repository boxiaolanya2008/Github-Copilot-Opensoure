# S26 — Markdown rendering and charts

Frontend-only component library for rendering Markdown (chat messages, document previews, editors) and hand-drawn
SVG charts (dashboards, inline chart artifacts, KPI tiles). No backend RPC is owned here; all data arrives through
props. No external Markdown, KaTeX, Mermaid or charting package is used.

## Files

| File | Purpose |
|---|---|
| `frontend/src/features/markdown/index.tsx` | Public barrel (imports `markdown.css`, re-exports components, parsers, types) |
| `frontend/src/features/markdown/MarkdownView.tsx` | `MarkdownView({ content, streaming?, className? })` renderer |
| `frontend/src/features/markdown/blockParser.ts` | `parseMarkdownBlocks(source)` — block-level parser |
| `frontend/src/features/markdown/inlineParser.ts` | `parseInline(source)`, `stripHtmlComments`, `sanitizeUrl` — inline scanner |
| `frontend/src/features/markdown/math.tsx` | `MathExpression({ tex, display? })`, `parseMathExpression(tex)` — TeX subset |
| `frontend/src/features/markdown/mermaid.ts` | `parseMermaidFlowchart(source)` — flowchart parser + layered layout |
| `frontend/src/features/markdown/MermaidDiagram.tsx` | `MermaidDiagram({ source, className? })` — SVG / fallback list renderer |
| `frontend/src/features/markdown/CodeBlock.tsx` | `CodeBlock({ code, language?, className? })` — fenced code card |
| `frontend/src/features/markdown/MarkdownToolbar.tsx` | `MarkdownToolbar`, `MARKDOWN_FORMAT_SNIPPETS` |
| `frontend/src/features/markdown/CommentThread.tsx` | `CommentThread({ comments, resolved?, onReply?, onResolve? })` |
| `frontend/src/features/markdown/types.ts` | Block/inline AST and component prop types |
| `frontend/src/features/markdown/markdown.css` | Styles prefixed `md-` |
| `frontend/src/features/markdown/README.md` | Module overview |
| `frontend/src/features/charts/index.tsx` | Public barrel (imports `charts.css`, re-exports charts, helpers, types) |
| `frontend/src/features/charts/InlineChart.tsx` | `InlineChart({ spec })` — `chart_spec` artifact normalization |
| `frontend/src/features/charts/LineChart.tsx` | `LineChart({ series, width?, height?, … })` |
| `frontend/src/features/charts/BarChart.tsx` | `BarChart({ data?, series?, width?, height?, … })` |
| `frontend/src/features/charts/Sparkline.tsx` | `Sparkline({ data, width?, height?, … })` |
| `frontend/src/features/charts/StatTile.tsx` | `StatTile({ label, value, delta?, trend?, … })` |
| `frontend/src/features/charts/chartMath.ts` | Normalization, axis ticks, path builders, compact number formatting |
| `frontend/src/features/charts/types.ts` | Chart, series, spec and artifact types |
| `frontend/src/features/charts/charts.css` | Styles prefixed `chart-` |
| `frontend/src/features/charts/README.md` | Module overview |

## Components

### `MarkdownView({ content, streaming?, className? })`

- Renders blocks via React elements (never `dangerouslySetInnerHTML`). Raw HTML in the source is displayed as escaped
  text; links with `javascript:`, `vbscript:`, `data:` or unknown schemes are rejected and shown as plain text.
- Supported blocks: ATX and setext headings (`h1`–`h6`), paragraphs, fenced code blocks (backtick/tilde, optional
  language, unclosed fences tolerated), `mermaid` fences, `$$…$$` display math, blockquotes (recursive), ordered
  and unordered lists (nested via indentation), task lists (`- [ ]` / `- [x]`, read-only checkboxes), GFM tables
  with column alignment, thematic breaks, HTML comment stripping.
- Supported inline nodes: bold, italic, bold-italic, strikethrough, inline code spans, `$…$` math, links, images,
  autolinks (`<https://…>`, `<a@b.c>`), bare URLs, hard breaks (`  \n` or `\` at line end), backslash escapes and a
  curated `:emoji:` shortcode map.
- Images allow `http(s)`, relative and raster `data:image/(png|jpeg|gif|webp)` sources; external links open with
  `target="_blank" rel="noopener noreferrer"`.
- When `streaming` is true a blinking cursor (`md-streaming-cursor`) is appended after the last block; empty
  streaming content renders only the cursor.

### `CodeBlock({ code, language?, className? })`

- Header shows the normalized language (or `text`) and a Copy button using `navigator.clipboard.writeText` with a
  1.5 s "Copied" state. Copy failures are silently ignored.
- Lightweight tokenizer covers keywords, strings, comments (`//`, `/* */`, `#`, `--` by language family), numbers,
  literals and plain text; CSS classes `md-code-*` are token-colored with design tokens.

### `MarkdownToolbar({ onAction?, disabled?, className?, actions? })`

- Renders buttons for `bold`, `italic`, `strikethrough`, `heading`, `link`, `inlineCode`, `codeBlock`, `quote`,
  `bulletList`, `numberedList`, `taskList`, `table`, `horizontalRule` (subset via `actions`).
- Clicking emits `onAction(action, MARKDOWN_FORMAT_SNIPPETS[action])`; snippets carry `before`, `after`,
  `placeholder` and optional `linePrefix` for textarea editors (used by worker-17's `MarkdownFileEditor`).

### `CommentThread({ comments, resolved?, className?, onReply?, onResolve? })`

- Renders `CommentEntry { id, author, body, avatarUrl?, createdAt?, resolved?, replies? }` with initials avatar,
  author, timestamp, Markdown body (`MarkdownView`) and nested replies.
- `onReply(commentId, body)` enables a reply form per comment; `onResolve(next)` adds a thread header with a
  Resolve/Reopen toggle and comment count.

### `MermaidDiagram({ source, className? })`

- Flowchart parser supports `flowchart`/`graph` with `TD`/`TB`/`LR`/`RL`/`BT`; node shapes rect, round, stadium,
  diamond, hexagon, subroutine, circle; edges solid/dashed/thick, arrows (`>`, `o`, `x`), bidirectional (`<-->`),
  labels (`|text|` or `-- text -->`), and chained statements (`A --> B --> C`).
- Layout assigns longest-path layers, sizes nodes from label length, centers rows/columns, and draws cubic Bezier
  edges with arrow markers. SVG colors are CSS variables.
- Non-flowchart diagrams (`sequenceDiagram`, `classDiagram`, `pie`, `gantt`, …) or unparseable input render a
  fallback list of the source lines (`data-mermaid-renderer="fallback"`).

### `MathExpression({ tex, display? })`

- Supports `^`/`_` scripts, `\frac`, `\sqrt` (optional root index), `\text`/`\mathrm`/`\mathbf`/`\mathit` groups,
  `\left`/`\right` delimiters, Greek letters and common operators/relations (`\times`, `\le`, `\infty`, `\sum`,
  `\int`, `\to`, …). Rendered with CSS spans (`md-math-*`) including stacked fractions.

### Charts

- Palette: `CHART_PALETTE = ['var(--accent)', 'var(--success)', 'var(--warning)', 'var(--purple)', 'var(--danger)',
  'var(--fg-muted)']`; SVG strokes/fills use these CSS variables so light/dark themes apply automatically.
- `LineChart({ series, labels?, width=520, height=220, title?, subtitle?, showLegend?, showGrid?, showArea?,
  showPoints?, color?, className?, ariaLabel?, valueFormatter? })` — `series: { name, data: Array<number | { x?, y,
  label? }>, color? }[]`; nice y ticks, grid lines, category x labels (thinned by width), per-point `<title>`
  tooltips.
- `BarChart({ data?, series?, labels?, width=520, height=220, … })` — `data: { label, value, color? }[]` for single
  series (per-bar colors honored) or grouped `series`; zero baseline with negative-value support.
- `Sparkline({ data, width=96, height=28, color?, strokeWidth?, showArea?, showLastPoint?, className?, ariaLabel? })`
  — compact trend SVG with `data-trend="up|down"`.
- `StatTile({ label, value, delta?, trend?, hint?, icon?, className?, onClick? })` — KPI tile; interactive when
  `onClick` is provided (`role="button"`, Enter/Space activation).
- `InlineChart({ spec, className? })` — accepts `InlineChartSpec` or `InlineChartArtifact`
  (`{ chart_spec, data: { values } }`). Extracts rows from `chart_spec.data`, top-level `data`, or `chart_spec.values`;
  resolves `x`/`y`/`color` fields from explicit props or `encodings` (`string`, `{ field }` or arrays); groups rows by
  the series field; supports `series: [{ name, color, data | values }]`. Routes by `chartType`: `spark*` →
  `Sparkline`, `bar|column|histogram|pie|donut` → `BarChart`, `line|area|scatter|dot|point` → `LineChart`, default
  bars for short single-series data else lines. Empty/unparseable input renders "No chart data to display.".
- Helpers exported: `normalizePoints`, `normalizeSeries`, `collectCategoryLabels`, `computeAxisScale`, `niceStep`,
  `scaleValue`, `formatCompactNumber`, `chooseLabelStep`, `buildLinePath`, `buildAreaPath`, `round`.

## Integration

- Worker-09 (conversation timeline) and worker-17 (`MarkdownPreview` / `MarkdownFileEditor`) import `MarkdownView`
  from `@/features/markdown`; worker-17 also reads `MarkdownToolbar` / `MARKDOWN_FORMAT_SNIPPETS`.
- Dashboards, spaces and canvas wrappers import `LineChart`, `BarChart`, `Sparkline`, `StatTile`, `InlineChart`
  from `@/features/charts`.
- Both barrels import their own CSS; consumers only need the import path. Global tokens (`--bg`, `--fg`, `--border`,
  `--accent`, `--success`, `--warning`, `--danger`, `--purple`, spacing, radii, font stacks) come from
  `frontend/src/styles/tokens.css`.

## Edge cases and limits

- XSS: React escaping only; URL scheme allow-list covers link/image destinations; raw HTML tags render as text;
  HTML comments are stripped (unterminated comment hides trailing text).
- Unclosed code fences during streaming render as code blocks with `closed: false`; unclosed inline constructs stay
  literal.
- Mermaid cycles: layer relaxation is bounded by node count; back edges are routed as curved loops.
- Charts filter non-finite values; single-point series render a point, not a line; constant series get a padded
  axis so bars/lines remain visible.
- Not ported: streaming block memoization, ProseMirror comment anchors, clipboard/document-preview workers, KaTeX
  font metrics and matrices, Mermaid non-flowchart diagrams, Vega-Lite interactivity.

## Verification

- `npx tsc --noEmit -p frontend` — no diagnostics in `features/markdown/**` or `features/charts/**`.
- Server-render smoke checks (`react-dom/server` `renderToStaticMarkup`) covered: block/inline parsing, tables,
  task lists, code fences, math fractions, Mermaid SVG + fallback, XSS escaping and unsafe URL rejection;
  `LineChart`/`BarChart`/`Sparkline`/`StatTile`/`InlineChart` SVG output, grouped series, artifact `chart_spec`
  shape and empty state.
