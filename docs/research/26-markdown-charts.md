# 26 — Markdown rendering and charts — source research

Source assets sampled in `github-app-no-soure/files/github-exe-extracted/assets/` (treated as read-only data):

| Asset | Size | Role |
|---|---|---|
| `vendor-markdown-CRgw4NM8.js` | 331 KB | Bundled unified/remark/rehype pipeline: `remark-parse`, `remark-gfm`, `remark-math`, `rehype-katex`, `hast` utilities |
| `remark-strip-html-comments-D2ELRhwp.js` | 163 KB | Remark plugin removing `<!-- … -->` HTML comment nodes (bundled with its dependencies) |
| `rehype-katex-7Dmql9iw.js` | 4.9 KB | Lazy loader for KaTeX-rendered rehype output |
| `katex-CtmBb8ev.js` + `katex-B-Q3nfDX.css` + `KaTeX_*.woff2/woff/ttf` | 259 KB + 30 KB + fonts | KaTeX math rendering engine and stylesheet |
| `lazyKatexRendering-BWYDqmZg.js` | 1.7 KB | Deferred KaTeX rendering wrapper |
| `lazyMarkdownLibraries-dLba9Kmk.js` | 2 KB | Lazy loader for the markdown pipeline modules |
| `markdown-BYOwaDjH.js`, `markdownRendererLibraries-*.js`, `markdownDocumentHistory-*.js` | 59 KB / small | Markdown renderer glue, body-markdown hook, document edit history |
| `streamingMarkdownBlocks-CjjtlgRy.js` | 11 KB | Splits streaming Markdown into stable completed blocks + trailing block |
| `splitProgressiveMarkdown-CwmYPWCI.js` | 24 KB | Progressive Markdown splitting (block keying for incremental rendering) |
| `markdown-progressive-processing-BqPRP6Ud.js` | 6.3 KB | Progressive render thresholds and character scanners for fences, containers, lists, HTML |
| `useBodyMarkdown-OAGh7Pjs.js` | 9.6 KB | Hook composing streaming block splitting with rendering |
| `markdown-toolbar-Tv4Yxegi.js` | 5 KB | Markdown surface header: live/raw mode toggle, copy, gist share, formatting slot |
| `markdown-toolbar-plugin-DqnpqR-c.js` | 15 KB | Formatting action definitions (bold/italic/heading/link/code/list…) |
| `MarkdownCommentSurfaceContext-6HLTq9hN.js` | 193 B | React contexts for Markdown comment surfaces |
| `comments-plugin-BICgVdyo.js` + `.css` | 88 KB + 0.6 KB | Editor comment anchoring plugin (contenteditable markers) |
| `markdownClipboard.worker-CCOCeN3z.js` | 219 KB | Worker turning selected Markdown/HTML into clipboard payloads |
| `markdownCommentMappings.worker-CrL046TS.js` | 8.3 KB | Worker mapping comment anchors to document ranges |
| `documentPreviewMarkdownParser-CfUgU8iZ.js` + `documentPreviewMarkdown.worker-*.js` | 76 KB / 3 KB | Document preview Markdown parser in a worker |
| `code-highlight-CFoHpn_e.js` | 9.1 KB | Syntax highlighting wrapper for fenced code blocks |
| `gemoji-hI5VcuMK.js` + `gemoji-qP5XbzaE.js` | 226 KB / small | Emoji shortcode table (`:name:` → emoji, names/tags/category) |
| `InlineChartImpl-DJO7_589.js` | 944 KB | Inline chart engine: `chart_spec` schema, encodings, static chart renderer, chart type menu |
| `inlineChartArtifact-CWO9iCv9.js` | 1.1 KB | Chart artifact path/slug helpers (`charts/<slug>-<hash>.chart.json`) |
| `VegaLiteChart-Bflbzdnr.js` | 2.9 KB | Vega-Lite embedding wrapper (`renderer: 'svg'`, remote loader disabled) |
| `MermaidRendererImpl-Cq37bNvP.js` | 50 KB | Mermaid render host, fullscreen viewer |
| `beautiful-mermaid-v2-D6piK3Vr.js` | 116 KB | Pure-JS Mermaid renderer (alternate to mermaid.js) |
| `mermaidPreviewSizeCache-CSVIamy5.js`, `mermaidThemePalette-Bf_NnRne.js`, `mermaid-Bk4SNUv9.js` | 5.5 KB / 2.9 KB / 29 KB | Mermaid preview sizing, theme palette mapping, lazy loader |
| `KaTeX_*` fonts, `mermaid-fullscreen-viewer-*` | — | Supporting assets |

## Markdown pipeline

The desktop app renders Markdown through a unified pipeline (`vendor-markdown-*`): `remark-parse` + `remark-gfm`
(tables, task lists, strikethrough, autolinks) + `remark-math` + `rehype-katex`, plus `remark-strip-html-comments`
and a custom plugin that removes email autolinks and strikethrough handling during streaming. HTML is serialized by
the framework and comment nodes are stripped.

### Streaming (`streamingMarkdownBlocks-*`, `splitProgressiveMarkdown-*`, `markdown-progressive-processing-*`)

- The streamed source is split into an array of **complete blocks** (`{ key, source }`) plus a **trailing** partial
  string (`trailing`, `trailingOffset`), so the UI can memoize finished blocks and only re-parse the last chunk.
- Block keys are `trailingOffset + block start offset`, i.e. stable character positions in the full document.
- A cached splitter state tracks: last parsed blocks, trailing offset, `htmlReached` (sticky boundary once an
  unclosed HTML block is hit), `requiresWholeDocument` (tables/HTML/spread styling force whole-document parsing),
  and `refExpansionLeakOffset` for inline Copilot references.
- Fast-path scanners locate block boundaries without parsing: fenced code openers (3+ backticks/tildes with
  container indent), ATX headings, blockquote/list markers, thematic breaks, table rows, and HTML block openers
  (`<pre|script|style|textarea>`, `<!--`, `<?`, `<![CDATA[`, declarations). An unclosed fence or HTML comment keeps
  trailing content in the partial block until closed.
- `markdown-progressive-processing-*` batches characters into groups (target ~2 KB per group) for incremental
  splits; thresholds include 2 s / 6 s chunk budgets and a 2 KB accumulated-source limit before flushing a group.
- Incomplete streaming constructs (unclosed emphasis delimiters, `[` labels) remain in the trailing block and are
  re-parsed once completed.

### Comment stripping

`remark-strip-html-comments` removes complete `<!-- … -->` nodes from the tree. The streaming block splitter treats
`<!--` without a following `-->` as incomplete and keeps the remainder in the trailing block; a trailing block that
consists only of a complete comment is dropped.

### Code blocks (`code-highlight-*`)

Fenced code blocks carry an info string whose first token is the language id; highlighting is applied per language
with a lazily imported highlighter. The reconstruction implements a lightweight built-in tokenizer (keywords,
strings, comments, numbers, literals) per language family instead of bundling a highlighter.

### Emoji (`gemoji-*`)

`gemoji` provides a table of `{ emoji, names, tags, description, category }`. The reconstruction maps a curated
subset of common `:shortcode:` names (smile, +1, tada, rocket, warning, white_check_mark, …) to Unicode emoji.

### Toolbar and sharing (`markdown-toolbar-*`, `markdown-toolbar-plugin-*`)

- Surface header (`MarkdownToolbar` in the app) has `live` (rich text) vs `raw` mode toggle, copy action, gist
  export button ("Share as secret gist" / "Shared!" for 1.5 s), and a formatting override slot.
- Formatting plugin defines actions with keyboard shortcuts and insert templates (bold, italic, strikethrough,
  heading, link, inline code, code block, quote, bullet/numbered/task list, table, horizontal rule).
- The reconstruction exposes `MarkdownToolbar` with the action/snippet map `MARKDOWN_FORMAT_SNIPPETS` for editors
  (worker-17) to apply to their textarea.

### Comments (`comments-plugin-*`, `MarkdownCommentSurfaceContext-*`, `markdownCommentMappings.worker-*`)

The source has an in-editor comment surface: React context holds the active comment surface and selection anchor;
a ProseMirror-style plugin places zero-height marker nodes (`_node_*`) before headings and paragraphs; a worker
maps comment anchors to document ranges. The reconstruction keeps the data-level equivalent: `CommentThread`
renders comment/reply lists with Markdown bodies and resolve state.

### Document preview and clipboard workers

- `documentPreviewMarkdownParser-*` parses Markdown for document previews (headings, lists, code, tables) inside a
  worker to keep the main thread free.
- `markdownClipboard.worker-*` converts selections to clipboard-safe Markdown/HTML payloads.
- The reconstruction does not port the workers; editors can call `MarkdownView` synchronously for previews.

## Charts

### InlineChart (`InlineChartImpl-*`, `inlineChartArtifact-*`, `VegaLiteChart-*`)

- The inline chart artifact is a JSON document at `charts/<slug>-<hash>.chart.json` with media type
  `application/json`, scoped to a workspace/session. The slug is derived from `chart_spec.title` (lowercased
  alphanumeric words joined by `-`, max 48 chars, fallback `chart`); the hash is FNV-1a 32-bit over the trimmed
  spec with normalized line ending/whitespace; `FileGenerator` displays the title-cased slug when no spec is loaded.
- The artifact body has `{ chart_spec, data: { values }, semantic_types? }`:
  - `chart_spec.chartType` — e.g. `Line Chart`, `Bar Chart`, `Area`, `Scatter`, `Ranged Dot Plot`,
    `Strip Plot`; chart-type pivots compute alternative views from encodings.
  - `chart_spec.title`, `chart_spec.subtitle`, `chart_spec.encodings` (channels `x`, `y`, `theta`, `color`, `size`,
    … each a field name or `{ field, type, aggregate }`), `chart_spec.baseSize`, `chart_spec.canvasSize`,
    `chart_spec.options.maxStretch`.
  - `data.values` — array of row objects; `semantic_types` maps field names to types (`quantitative`,
    `nominal`, `temporal`).
- `VegaLiteChart` compiles a Vega-Lite spec with the interpreter and renders SVG; external loaders
  (`load`, `sanitize`, `http`, `file`) throw "Inline charts cannot load external resources." so chart specs cannot
  fetch remote images/URLs. Charts resize via CSS aspect ratio `--chart-width` / `--chart-aspect`.
- A cached chart surface renders a static SVG snapshot (`data-testid="inline-chart-cached"`) before live
  interactivity mounts; a "Chart type" menu lists alternative views with an "Original" marker.
- The reconstruction keeps the data contract (`chart_spec` + `data.values` + `encodings`) and maps it to
  hand-drawn SVG charts: Sparkline / BarChart / LineChart with CSS-variable palette. Pie/donut types degrade to bars
  and unsupported specs render an empty state.

### Mermaid (`MermaidRendererImpl-*`, `beautiful-mermaid-v2-*`, `mermaidThemePalette-*`, `mermaidPreviewSizeCache-*`)

- Mermaid diagrams are rendered as SVG from fenced ` ```mermaid ` blocks. The app supports a primary renderer
  (mermaid.js core) and a pure-JS fallback (`beautiful-mermaid-v2`), a theme palette mapping Mermaid theme
  variables to app CSS tokens, cached preview sizes, and a fullscreen viewer.
- The reconstruction implements a lightweight flowchart parser (directions `TD`/`TB`/`LR`/`RL`/`BT`; node shapes
  `[]`, `()`, `{}`, `([])`, `(())`, `[[]]`, `{{}}`; edges `-->`, `---`, `-.->`, `==>`, `<-->`, `-- text -->`,
  `|label|`; chained edges `A --> B --> C`) with a layered layout (longest-path layering, centered rows/columns)
  and SVG rendering using CSS variables. Non-flowchart diagrams (`sequenceDiagram`, `classDiagram`, `pie`, …) use a
  line-list fallback preview.

## Rename map (source → reconstruction)

| Source symbol / artifact | Reconstruction |
|---|---|
| streaming block splitter (`y`, `S`, state `v`) | partial-block tolerance in `parseMarkdownBlocks` (unclosed fences stay as code with `closed: false`); splitter itself not ported |
| comment stripping helper (`d`, `l`, `s`) | `stripHtmlComments` in `inlineParser.ts` |
| link sanitizer / URL guards | `sanitizeUrl` |
| inline chart artifact path/hash helpers (`t`, `n`, `o`, `l`) | documented artifact contract; `InlineChart` input types in `charts/types.ts` |
| `[title, subtitle]` → Vega title block (`HF`) | `InlineChartSpec.title` / `subtitle` rendered as `.chart-title` / `.chart-subtitle` |
| encoding field resolver (`mo`) | `fieldOf` in `InlineChart.tsx` |
| `VegaLiteChart` (`x`) | `LineChart` / `BarChart` / `Sparkline` |
| `InlineChart` (`jL`) | `InlineChart` |
| `MarkdownCommentSurfaceContext` contexts (`r`, `i`) | `CommentThread` props (`comments`, `onReply`, `onResolve`) |
| `markdown-toolbar` share/copy header | `MarkdownToolbar` + `CodeBlock` copy action |
| `gemoji` entries | `EMOJI_SHORTCODES` in `inlineParser.ts` |

## Gaps and unknowns

- Full GFM parity (footnotes, reference-style links, nested emphasis edge cases, HTML tables inside Markdown) is
  not implemented; the parser covers the common chat/document subset.
- The streaming splitter's block-key memoization and `requiresWholeDocument` heuristics are not ported; `MarkdownView`
  re-parses the full content per change (acceptable for chat-sized messages).
- KaTeX font metrics, matrices, aligned environments and `\left…\right` sizing are approximated by CSS spans.
- Mermaid support is limited to flowcharts; sequence/class/state/pie diagrams show a text preview.
- ProseMirror comment marker rendering, clipboard worker transforms and document-preview worker parsing are not
  ported (only the comment data model is rendered).
- Vega-Lite interactivity (signals, data updates, tooltips) is replaced by static SVG charts with native `<title>`
  tooltips.
