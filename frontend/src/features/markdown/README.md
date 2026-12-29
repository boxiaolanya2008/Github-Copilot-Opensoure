# Markdown rendering (`@/features/markdown`)

Dependency-free Markdown renderer for chat messages, document previews and editors. All output is built as React
elements (never `dangerouslySetInnerHTML`), so raw HTML in the source is shown as escaped text and unsafe URLs are
rejected.

## Usage

```tsx
import { MarkdownView, MarkdownToolbar, CommentThread } from '@/features/markdown';

<MarkdownView content={text} streaming={isStreaming} className="chat-markdown" />
```

## Public exports (`index.tsx`)

| Export | Description |
|---|---|
| `MarkdownView({ content, streaming?, className? })` | Renders headings, paragraphs, emphasis, strikethrough, links, inline code, fenced code blocks (language label + copy), blockquotes, ordered/unordered/task lists, tables, horizontal rules, images, inline/display math and Mermaid flowcharts. Shows a blinking cursor while `streaming`. |
| `MarkdownToolbar({ onAction?, disabled?, className?, actions? })` | Formatting button bar; emits `(action, snippet)` where snippet is `MARKDOWN_FORMAT_SNIPPETS[action]`. |
| `CodeBlock({ code, language?, className? })` | Code card with language label, copy-to-clipboard button and lightweight token highlighting. |
| `CommentThread({ comments, resolved?, className?, onReply?, onResolve? })` | Comment list with nested replies, Markdown bodies, reply form and resolve toggle. |
| `MermaidDiagram({ source, className? })` | SVG flowchart renderer; falls back to a line list for non-flowchart diagrams. |
| `MathExpression({ tex, display? })` | Simple TeX renderer (`^`, `_`, `\frac`, `\sqrt`, Greek letters and common symbols). |
| `parseMarkdownBlocks(source)` | Block parser → `MarkdownBlock[]`. |
| `parseInline(source)` | Inline parser → `InlineNode[]`. |
| `sanitizeUrl(raw, allowRasterImageData?)` | URL allow-list (`http`, `https`, `mailto`, `tel`, relative paths, raster `data:image`). |
| `parseMermaidFlowchart(source)` | Flowchart parser + layered layout → `FlowchartLayout`. |
| `MARKDOWN_FORMAT_SNIPPETS` | Insertion templates used by `MarkdownToolbar`. |

## Files

| File | Responsibility |
|---|---|
| `types.ts` | Block/inline AST types and component prop types |
| `blockParser.ts` | Line-based block parser (fences, headings, quotes, lists, tasks, tables, math, comments) |
| `inlineParser.ts` | Inline scanner (emphasis, code spans, links/images, autolinks, math, emoji shortcodes) |
| `math.tsx` | TeX subset parser + renderer |
| `mermaid.ts` | Mermaid flowchart parser and layered SVG layout |
| `MermaidDiagram.tsx` | SVG renderer for the flowchart layout |
| `CodeBlock.tsx` | Fenced code block with tokenizer and copy action |
| `MarkdownToolbar.tsx` | Formatting toolbar and snippet map |
| `CommentThread.tsx` | Comment thread component |
| `MarkdownView.tsx` | Block/inline React renderer |
| `markdown.css` | Styles prefixed `md-`, driven by global design tokens |
| `index.tsx` | Barrel (imports `markdown.css`) |

## Behaviour notes

- Fenced code blocks left unclosed (streaming) still render as code with `closed: false`.
- HTML comments (`<!-- … -->`) are stripped; an unterminated comment hides the trailing text.
- Mermaid supports `flowchart`/`graph` with `TD`/`TB`/`LR`/`RL`/`BT`, node shapes `[]`, `()`, `{}`, `([])`, `(())`,
  `[[]]`, `{{}}` and edges `-->`, `---`, `-.->`, `==>`, `<-->` with `|label|` or `-- label -->` forms.
- Other diagram types (`sequenceDiagram`, `classDiagram`, `pie`, …) fall back to a text list preview.
