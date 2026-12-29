# S26 Markdown 渲染与图表子系统

- 调研文档：[research/26-markdown-charts.md](../research/26-markdown-charts.md)
- 代码目录：`frontend/src/features/markdown/`、`frontend/src/features/charts/`
- 模块 README：[markdown/README.md](../../frontend/src/features/markdown/README.md)、[charts/README.md](../../frontend/src/features/charts/README.md)

## 1. 职责

- 将 Markdown 字符串渲染为与原版一致的 DOM（`prose` 容器、标题 slug、表格滚动包装、任务列表、代码块工具栏与复制按钮、`chart`/`mermaid` 围栏分支、流式光标）。
- 提供编辑器工具栏 `MarkdownToolbar` 与文档评论线程 `CommentThread`。
- 提供无外部依赖的手绘 SVG 图表组件（折线、柱状、迷你趋势线、指标卡）与 `chart_spec` 内联图表渲染器。
- 仅前端实现，不新增依赖，不修改 `styles/original/**`。

## 2. 导出 API

### features/markdown（`@/features/markdown`）

| 导出 | 类型 | 说明 |
|---|---|---|
| `MarkdownView` | `({ content, streaming?, className?, size?, tone?, compact? }) => JSX.Element` | 主渲染组件；`size: 'small'|'medium'|'large'` 对应 `prose-sm|prose-base|prose-lg`，`tone: 'default'|'muted'` 对应 `text-default|text-muted`；`streaming=true` 时在文末渲染 `animate-pulse` 光标 |
| `MarkdownToolbar` | `({ mode?, onModeChange?, copyValue?, showModeToggle?, formattingSlot?, trailingActions?, onCopyError?, ... }) => JSX.Element` | 原版 `data-markdown-toolbar` 结构；含 `Editor mode` 切换（`Rich text editing` / `Raw`）与 `Copy markdown contents` |
| `CodeBlock` | `({ code, language?, showHeader?, showLineNumbers?, headerActions?, size?, className?, contentClassName? }) => JSX.Element` | 原版代码块 DOM；`showHeader` 时显示语言标签与悬停出现的复制按钮；复制后图标切换并 1500ms 复位 |
| `CommentThread` | `({ id, comments, resolved?, title?, anchorText?, onReply?, onResolve?, onReopen?, onDelete? }) => JSX.Element` | `data-review-thread` 评论线程；回复框 placeholder `Reply to this thread...`，支持 `Mark as resolved` / `Re-open` / `Delete` |
| `MermaidDiagram` | `({ code, className? }) => JSX.Element` | `flowchart/graph` 流程图解析与分层 SVG 渲染；其他图类型回退源码块 |
| `MathExpression` | `({ expression, display }) => JSX.Element` | `$…$` / `$$…$$` 简单数学渲染，根节点 `.katex` / `.katex-display` |
| `parseMarkdown` / `parseInline` / `inlinePlainText` / `slugifyHeading` | 函数 | Markdown 块级/行内解析器与工具 |
| `sanitizeUrl` / `formatLanguage` / `writeClipboard` | 函数 | URL 安全过滤、语言显示名格式化、剪贴板写入（含 `execCommand` 回退） |

### features/charts（`@/features/charts`）

| 导出 | 类型 | 说明 |
|---|---|---|
| `LineChart` | `({ labels?, series?, data?, width?, height?, title?, colors?, showGrid?, showLegend?, area?, className? }) => JSX.Element` | SVG 折线/面积图；`data?: { label, value }[]` 为便捷入口 |
| `BarChart` | 同上 + `stacked?: boolean` | SVG 分组/堆叠柱状图，支持负值基线 |
| `Sparkline` | `({ values, width?, height?, color?, showFill?, className?, ariaLabel? }) => JSX.Element` | 无坐标轴迷你趋势线，默认 `currentColor` |
| `StatTile` | `({ label, value, delta?, hint?, className? }) => JSX.Element` | 指标卡；`delta` 正负分别用 `text-success` / `text-danger` |
| `InlineChart` | `({ code, variant?: 'inline'|'panel'|'bare', className?, onOpenInSidePanel? }) => JSX.Element` | 解析 `chart_spec` JSON；`inline` 根为 `group mt-2` 并带悬停操作栏，`panel` 为全高布局，`bare` 仅输出图表；解析失败显示 `inline-chart-error` 与可折叠源码 |
| `parseChartCode` / `normalizeChartSpec` / `resolveCartesian` / `seriesColor` / `formatNumber` / `niceMax` / `CHART_COLORS` | 函数/常量 | 图表规格归一化与绘图工具 |

## 3. DOM 与 class 契约

- Markdown 根：`.prose.prose-sm.w-full.min-w-0.max-w-none.text-default.[&_.katex-display]:overflow-x-auto.[&_.katex-display]:overflow-y-hidden`，属性 `data-markdown-root`、`data-markdown-breakout`、`data-selectable="true"`，`compact` 时追加 `data-markdown-compact`。
- 标题：`h1..h6`，属性 `data-heading-slug`、`data-heading-legacy-slug`；重复标题 slug 追加 `-1`、`-2`。
- 表格：`div.markdown-breakout.markdown-table-scroll`；溢出时 `tabIndex=0`、`role="group"`、`aria-label="Scrollable table"`。
- 任务列表：`ul.contains-task-list[dir="ltr"]`，`li.task-list-item[data-task-state="checked|unchecked"]`，只读 checkbox 为 `span[role="checkbox"][data-task-checkbox]`。
- 代码块：`div.group.relative.overflow-hidden.rounded-medium.border.border-muted.bg-muted`，内部 `data-testid="code-block-toolbar"`、`data-code-block-language`、`data-testid="code-block-copy-action"`、`data-testid="code-block-line-numbers"`、`code.language-<lang>`。
- 工具栏：`div[data-markdown-toolbar]`，`flex min-h-[37px] w-full items-center gap-1 border-b border-default py-1 pr-2 pl-1` + `bg-default|bg-muted`。
- 评论：`div[data-review-thread][data-review-comment-id]`，每行 `data-comment-row`，回复区 `[data-command-context="comment-composer"]`。
- 内联图表：`div.group.mt-2[data-testid="inline-chart"]`，错误态 `[data-testid="inline-chart-error"]`；操作按钮 `aria-label` 为 `Copy chart` / `Download chart PNG` / `Open chart in side panel`。
- 图表 SVG 颜色：series 调色板 `CHART_COLORS`（`--text-color-accent`、`--text-color-success`、`--text-color-attention`、`--text-color-danger`、`--text-color-muted`）；网格 `--border-color-muted`，轴文字 `--text-color-muted`，节点填充 `--background-color-default`。

所有样式来自 `frontend/src/styles/original/` 已导入的规则（`App-qt0aIhk0.css` 的 `.prose` 与工具类、`katex-B-Q3nfDX.css`），本子系统不新增 CSS 文件、不新增颜色令牌。

## 4. 行为与边界

- 解析器只支持所需 Markdown 子集：ATX 标题、段落、围栏代码（``` / ~~~）、引用、有序/无序/任务列表（含嵌套）、GFM 表格与对齐、分隔线、`$$` 块级公式、行内粗斜/删除线/代码/链接/图片/自动链接/`$…$` 公式。
- 原始 HTML 不渲染，作为文本输出（React 自动转义），杜绝 XSS；`sanitizeUrl` 拒绝危险 scheme。
- 未闭合代码围栏按到文末处理，适配流式输出。
- Mermaid 仅实现 `flowchart` / `graph` 的简版 SVG 流程布局（节点形状、标签、箭头与边标签），其它图种回退 `data-testid="mermaid-source"` 源码块。
- 数学渲染为简单结构（分式、根号、上下标、希腊字母、运算符），不追求 KaTeX 排版完全一致。
- `InlineChart` 支持 `line` / `area` / `bar` / `scatter`（按折线散点显示）/ `pie`；无法解析或空数据时显示原版错误文案与 `Show source code`。
- PNG 导出在浏览器端将 SVG 计算样式内联后经 canvas 生成；复制 PNG 不可用时回退复制图表源码文本。
- 代码块不做语法高亮（原版 Shiki 不在无依赖范围内），保留语言标签与 `language-*` class 供后续高亮接入。

## 5. 验证

```bash
npx tsc --noEmit -p frontend
```

仅关注 `frontend/src/features/markdown/**` 与 `frontend/src/features/charts/**` 的报错；解析器与图表示例可用 `node` 直接加载 `.ts` 文件验证（见调研文档第 3 节）。
