# R26 调研：Markdown 渲染与图表（markdown / charts）

来源目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。目标：从压缩产物中抽取原版 Markdown 渲染器、代码块、工具栏、评论线程、Mermaid 与内联图表的 DOM 结构、class 名、英文文案与 CSS 依赖，在主目录 `frontend/src/features/markdown/**` 与 `frontend/src/features/charts/**` 中用无外部依赖的 React + SVG 还原。

## 1. 来源切片

| chunk | 大小 | 归属与用途 |
|---|---:|---|
| `vendor-markdown-CRgw4NM8.js` | 331 KB | unified / remark / rehype / hast 运行时与 React 渲染桥，被 `ReadOnlyTextSelectionContextMenu` 等 chunk 引用 |
| `ReadOnlyTextSelectionContextMenu-DQDX0RyT.js` | 172 KB | 原版 Markdown 渲染器主体：`prose` 容器、`components` 映射（heading / p / a / code / pre / table / blockquote / li / img / hr）、标题 slug（`data-heading-slug`）、流式分块渲染、提示框 blockquote、代码块判断、`chart` / `mermaid` 语言分支 |
| `useIssueResourceSubscription-C7Emj6xJ.js` | 17 KB | 代码块组件实现：`code-block` / `code-block-toolbar` / `code-block-copy-action` / `code-block-line-numbers` / `code-block-scroll`，复制按钮与滚动条 |
| `composer-extras-D4rKYh1Y.js`（代码块头部与复制按钮片段） | 411 KB | 代码块头部 `code-block-toolbar`、语言标签 `data-code-block-language`、复制按钮 `aria-label`、行内代码 class 字符串、`Copied` 提示 |
| `markdown-toolbar-Tv4Yxegi.js` | 5 KB | 编辑态工具栏：`data-markdown-toolbar`、模式切换（`Editor mode`、`Rich text editing`、`Raw`）、`Copy markdown contents`、`Share as secret gist` |
| `markdown-toolbar-plugin-DqnpqR-c.js` | 15 KB | 工具栏格式命令与图标按钮 |
| `MarkdownCommentSurfaceContext-6HLTq9hN.js` | 193 B | 评论表面 Context：`null` 与 `undefined` 两个 context |
| `comments-plugin-BICgVdyo.js` / `comments-plugin.css`（原 `comments-plugin-yirAY_9P.css`） | 88 KB / 585 B | 评论插件与编辑器评论层样式（`[data-rc-consumer=canvas-markdown-editor]`） |
| `MarkdownFileEditor-BYt-9y52.js` | 271 KB | Markdown 文件编辑器内的评论线程：`data-review-thread`、`data-review-comment-id`、`data-comment-row`、`Mark as resolved`、`Re-open`、`Reply to this thread...`、`Comment options`、`Delete`、`View replies` / `Hide replies`、`data-markdown-comment-*` |
| `VegaLiteChart-Bflbzdnr.js` | 2.9 KB | 原版 Vega-Lite 渲染器：`<div data-chart-renderer="vega-lite" aria-hidden="true">`，禁止内联图表加载外部资源 |
| `InlineChartImpl-DJO7_589.js` | 945 KB | 内联图表（```` ```chart ```` 代码块）：`data-testid="inline-chart"`、`inline-chart-error`、`Show source code`、`Copy chart`、`Download chart PNG`、`Open chart in side panel`、`Couldn't draw this chart.`、`Drawing chart…`；图表形式校验与主题色解析 |
| `inlineChartArtifact-CWO9iCv9.js` | 1.1 KB | 图表文件名 slug 与 FNV-1a 哈希：`charts/<slug>-<hash>.chart.json` |
| `MermaidRendererImpl-Cq37bNvP.js` | 50 KB | Mermaid 渲染器：worker 渲染、`Mermaid renderer` 切换（`Pele` / `Beautiful` / `Legacy`）、`Render aborted` |
| `beautiful-mermaid-v2-D6piK3Vr.js` / `mermaid.core-CYOFor9d.js` / `flowchart-PF23AjV-.js` | — | 原版 Mermaid 流程图与主题调色板实现 |
| `lazyMarkdownLibraries-dLba9Kmk.js` / `katex-*.js` / `rehype-katex-*.js` | — | Markdown/KaTeX 延迟加载清单；`katex.css`（原 `katex-B-Q3nfDX.css`）与 KaTeX 字体已复制到 `frontend/src/styles/original/` 与 `frontend/public/` |
| `streamingMarkdownBlocks-CjjtlgRy.js` / `splitProgressiveMarkdown-CwmYPWCI.js` / `markdown-progressive-processing-BqPRP6Ud.js` | 11 / 24 KB | 流式 Markdown 分块解析、渐进渲染与 `data-markdown-block-laid-out` |
| `remark-strip-html-comments-D2ELRhwp.js` | 163 KB | 移除 HTML 注释的 remark 插件 |
| `shikiTheme-Cf4OJCvz.js` / `code-highlight-CFoHpn_e.js` | — | 代码高亮主题与逐行 token 渲染 |

## 2. 原版 Markdown 渲染结论

### 2.1 容器与 prose 变体（`ReadOnlyTextSelectionContextMenu-DQDX0RyT.js`）

- `ad(...)` 组合出 Markdown 根 class：
  - base：`prose w-full min-w-0 max-w-none [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden`
  - `size`：`small → prose-sm`、`medium → prose-base`、`large → prose-lg`（默认 `small`）
  - `tone`：`default → text-default`、`muted → text-muted`
- 会话消息外层（`Conversation-DTjFx5aJ.js`）：`<div className={ii} data-markdown-compact="" data-markdown-breakout="" data-selectable="true" data-a11y-chat-announcement="conversation">`；`data-markdown-compact` 在 CSS 中把 h1–h6 压成 1.25/1.125/1/1/0.875/0.875rem。
- 标题属性：渲染后标题节点带 `data-heading-slug` / `data-heading-trimmed-slug` / `data-heading-legacy-slug`，锚点查找选择器 `[data-heading-slug], [data-heading-legacy-slug]`；重名 slug 追加 `-1`、`-2`…。
- 列表：任务列表 `<ul class="contains-task-list" dir="ltr">`，`<li class="task-list-item" data-task-state="checked|unchecked">`；只读任务项使用 `<span role="checkbox" aria-checked aria-disabled="true" data-task-checkbox>`；普通列表 `dir="auto"`。
- 表格：`<div tabIndex={溢出?0:undefined} role={溢出?'group':undefined} aria-label={溢出?'Scrollable table':undefined} className="markdown-breakout markdown-table-scroll outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"><table>…</table></div>`；溢出时左侧溢出判断来自 `useHorizontalOverflowTabIndex`。
- 提示框 blockquote（`[!NOTE]` 等）使用 `border-l-[3px] … pl-4 py-1 my-3 text-default` 结构；普通 blockquote 直接输出 `<blockquote>`。
- 行内代码 fallback：`<code className="${className} bg-muted text-default">`；文件路径引用时显示为可点击 `<code>` 并有 `Open file` / `Open in browser` / `Copy path` 菜单。
- 链接：`<a data-selectable="true" className="… !cursor-pointer rounded-small text-left text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default">`。
- 原始 HTML 不做信任渲染时走 `renderRawHtml` 分支或被转义为文本（remark 输出经 `id` 属性处理器过滤）；`src` 为 `data:` 且节点是 `<img>` 时由 `Ui(e)` 决定是否放行（其余移除 `src`），`href` 经 `ue(e)` 判断是否外链。
- `pre` 组件分支顺序：`renderMedia && Mc(lang) ('chart')` → `ql`（`InlineChart` 懒加载）；`renderMedia && Nc(lang) ('mermaid'|'mmd')` → `Kl`（Mermaid 懒加载）；其余非空输出 `hs`：`code`、`language: lang ?? 'plaintext'`、`showHeader: true`、`size: 'medium'`、`className: 'my-4'`。

### 2.2 代码块（`useIssueResourceSubscription-C7Emj6xJ.js` + `composer-extras-D4rKYh1Y.js`）

- 外层：`group relative overflow-hidden rounded-medium border border-muted bg-muted ${className}`。
- 头部（`fn as C`）：`<div className="flex items-center justify-between gap-2 pt-2 pr-2 pl-4" data-testid="code-block-toolbar">`，语言标签：
  `<div className="text-body-small leading-[round(var(--text-body-small)*var(--leading-body-small),1px)] text-muted" data-code-block-language data-selectable="true">{languageLabel}</div>`。
- 头部右侧操作区：`pointer-events-none opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100` + `flex items-center gap-1`（有 headerActions 时），属性 `data-testid="code-block-copy-action"`。
- 复制按钮：`aria-label` 为 `Copy code` 或 `Copy ${格式化的语言} code`，tooltip 在复制后显示 `Copied`；成功后 1500ms 复位。
- 内容区：`<div tabIndex role="group" aria-label={语言 code} className="overflow-x-auto p-4 outline-none … pt-2(有头部时)">`；含行号时外层 `flex w-fit min-w-full`，行号列 `data-testid="code-block-line-numbers"`；`<pre className="m-0 font-mono text-code-block leading-code-block"><code className="language-${language}">`。
- 语言显示名映射（`useWebSocketTransport-B_zITPWP.js`，`gtt`）：空值返回 `Code`；已知表 `ts→TypeScript`、`tsx→TSX`、`js→JavaScript`、`jsx→JSX`、`py→Python`、`sh→Bash`、`shell→Shell`、`plaintext→Plain text`、`md→Markdown`、`mdx→MDX`、`yml→YAML`、`rs→Rust`、`csharp/cs→C#`、`cpp→C++`、`dockerfile→Dockerfile`、`powershell/ps1→PowerShell` 等；未知语言按 `[-_.]` 分词，长度 ≤3 的段全大写、其余首字母大写后空格连接。

### 2.3 工具栏（`markdown-toolbar-Tv4Yxegi.js`）

- 根节点：`<div className="flex min-h-[37px] w-full items-center gap-1 border-b border-default py-1 pr-2 pl-1 ${surface==='default'?'bg-default':'bg-muted'}${overflow?'overflow-hidden':''}" data-markdown-toolbar>`。
- 左侧模式切换：`aria-label="Editor mode"`，选项 `Rich text editing`（value `live`）与 `Raw`（value `raw`），仅图标。
- 右侧操作区：`ml-auto flex min-w-0 items-center justify-end gap-0.5`；格式区 `-m-0.5 min-w-0 overflow-hidden p-0.5 [&_[aria-pressed='true']]:bg-button-invisible-active [&_[aria-pressed='true']]:text-button-invisible-active`。
- 复制按钮 `aria-label="Copy markdown contents"`、description `Copy contents`；失败 toast：`title: "Couldn't copy"`、`description: "Try selecting it and copying manually."`。
- 分享按钮：`aria-label` 为 `Share ${kind} as secret gist`，成功后文案 `Shared!`。
- 折叠（`collapseFormattingToOverflow`）时溢出菜单包含 `Copy markdown contents`。

### 2.4 评论线程（`MarkdownFileEditor-BYt-9y52.js`）

- 线程根：`<div data-review-thread data-review-comment-id={id}>`；单条评论行 `data-comment-row`；浮动评论容器 `data-markdown-comment-popup`、`role="dialog"`；选中锚点 `data-markdown-comment-id` / `data-markdown-comment-marker`。
- 文案（逐字）：`Comment`、`Thread`、`Comment options`、`Delete`、`Mark as resolved`、`Re-open`、`View replies`、`Hide replies`、`Reply`、`Reply to this thread...`、`Reply body`、`Cancel`、`Resolved`、`Unresolved`。
- 回复区：`shrink-0 border-t border-muted bg-muted px-4 py-3 rounded-b-large`，`data-command-context="comment-composer"`，输入框 `aria-label="Reply body"`，placeholder `Reply to this thread...`。
- 操作按钮为 `size="small" variant="invisible"` 文本按钮；提交失败 toast `Couldn't send your reply. Your draft is kept. Try again.`。

### 2.5 内联图表（`InlineChartImpl-DJO7_589.js`）

- 根（inline）：`<div className="group mt-2" data-testid="inline-chart">`；toolbar 包裹层 `flex justify-start pointer-events-none opacity-0 transition-opacity duration-150 group-hover:… group-focus-within:… [@media(hover:none)]:…`。
- panel 变体：根 `flex h-full min-h-0 flex-col`；头部 `flex shrink-0 items-center justify-end border-b border-muted px-2 py-1.5`；内容 `min-h-0 flex-1 overflow-auto pt-3`。
- 错误态：`data-testid="inline-chart-error"`，类 `flex flex-col gap-2 pt-2`（panel 为 `p-3`）；文案：
  - `Couldn't draw this chart. ` + `Ask Copilot to draw it again.`（有备选图表类型时为 `Try another chart type, or go back to the original.`）
  - `<details className="rounded-medium border border-muted"><summary className="cursor-pointer px-3 py-2 text-caption text-muted hover:text-default">Show source code</summary><pre className="overflow-auto border-t border-muted bg-muted p-3 text-caption" data-selectable="true"><code>…</code></pre></details>`
- 操作按钮（icon button，`size="small" variant="invisible"`）：`aria-label="Copy chart"`（description：`Copied` 或 `Copy chart as PNG`）、`aria-label="Download chart PNG"`（description `Download chart as PNG`）、`aria-label="Open chart in side panel"`（description `Open in side panel`）。
- 加载占位：`data-testid="inline-chart-placeholder"`，文案 `Drawing chart…`；`data-inline-chart-pending` 标记待绘制。
- 不支持项：`Map charts aren't supported yet.`、`It would load content from outside the app.`。
- 渲染 DOM（`VegaLiteChart-Bflbzdnr.js`）：`<div data-chart-renderer="vega-lite" aria-hidden="true">`；内联图表禁止外部 loader（`load/sanitize/http/file` 全部抛 `Inline charts cannot load external resources.`）。
- 图表规格（`InlineChartImpl` / `inlineChartArtifact`）：JSON 对象，核心字段 `chart_spec`：
  - `title`、`chartType`（含 `line` / `area` / `bar` / `scatter` / `pie` 等）、`data.values`（行对象数组）、`encodings`（`x` / `y` / `color` 等 channel → `{ field }` 或字段名字符串）、`baseSize`、`canvasSize`、`theme_spec`。
  - 文件名：`charts/<title slug 小写字母数字连字符，截 48 字符>-<FNV-1a 8 位十六进制>.chart.json`。
- 图表尺寸相关 class：`aspect-(--chart-aspect)`、`w-[min(100%,var(--chart-width))]`、`[&>svg]:block`、`[&>svg]:size-full`、`mx-auto`。

### 2.6 Mermaid（`MermaidRendererImpl-Cq37bNvP.js`）

- 渲染模式切换：`flex flex-wrap items-center justify-between gap-2 border-b border-muted px-2 py-1.5`，左侧 `text-caption text-muted` 文案 `Mermaid renderer`，右侧分段 `aria-label="Mermaid renderer"`，选项 `Pele` / `Beautiful` / `Legacy`。
- 渲染在 Web Worker 中执行（`beautifulMermaid.worker`），失败回退主线程；中止错误为 `Render aborted`。
- 语言判断：`mermaid` 或 `mmd` 触发 Mermaid 分支；`chart` 触发内联图表分支。
- 原版主题调色板见 `mermaidThemePalette-Bf_NnRne.js`，全屏查看器见 `mermaid-fullscreen-viewer-*.js`。

### 2.7 流式渲染（`streamingMarkdownBlocks-*` / `splitProgressiveMarkdown-*`）

- 已完成块逐个渲染，末尾未完成块延迟到下一帧/稳定后渲染；渲染完成块标记 `data-markdown-block-laid-out`。
- 未激活块使用 `<div aria-hidden="true" inert data-markdown-progressive-inactive>`；待渲染占位 `data-markdown-progressive-pending` 且 `hidden`。
- 慢路径内容可见性令牌：`[&>[data-markdown-block-laid-out]]:[content-visibility:auto]`。

### 2.8 相关 CSS（`frontend/src/styles/original/`，均已导入 `index.css`）

- `app-base.part1..8.css`（原 `App-qt0aIhk0.css`）：`.prose` / `.prose-sm|base|lg` 全部排版规则、`--tw-prose-*` 变量、`[data-markdown-compact] h1..h6`、`.markdown-breakout`、`.markdown-table-scroll`、`[data-wide-content-expanded] … [data-markdown-breakout]` 网格、`[data-markdown-change]` 增删标记（`del`/`ins`/`details`/`li`）、`[data-markdown-details-*]`、`.text-code-block`、`.leading-code-block`、`.overflow-x-auto`、`.rounded-medium`、`.bg-muted`、`.border-muted`、`hover:bg-button-invisible-hover` 等工具类。
- `katex.css`（原 `katex-B-Q3nfDX.css`）：KaTeX 排版（`.katex`、`.katex-display`、`.mfrac` 等）；字体文件在 `frontend/public/assets/KaTeX_*`。
- `markdown-file-editor.css`（原 `MarkdownFileEditor-BzVRpXFy.css`）、`comments-plugin.css`（原 `comments-plugin-yirAY_9P.css`）：编辑器与评论插件样式。
- `composer-extras.css`：`[data-markdown-media-scope]` 媒体预览样式。

## 3. 还原实现映射

主目录 `frontend/src/features/markdown/` 与 `frontend/src/features/charts/` 不引入 unified / KaTeX / Vega / Mermaid 依赖，全部以手写解析器 + React 元素 + SVG 还原；类名、DOM 层级与英文文案沿用上表原版字符串。

| 原版能力 | 还原位置 | 说明 |
|---|---|---|
| Markdown 块/行内解析 | `markdown/parser.ts` | 标题、段落、围栏代码、引用、有序/无序/任务列表、GFM 表格、分隔线、`$$` 数学块、链接/图片/自动链接、粗斜/删除线/行内代码/转义；HTML 只作为文本输出 |
| Markdown 渲染容器与元素 | `markdown/MarkdownView.tsx` | `prose prose-sm w-full min-w-0 max-w-none text-default`，`data-markdown-root`、`data-markdown-breakout`、`data-selectable`，标题 slug、任务列表、表格溢出包装、streaming 光标 |
| 代码块 | `markdown/CodeBlock.tsx` | `code-block-toolbar` / `data-code-block-language` / `code-block-copy-action` / 复制按钮 / 行号 / `language-*`，语言显示名表与 `formatLanguage` |
| 工具栏 | `markdown/MarkdownToolbar.tsx` | `data-markdown-toolbar`，`Editor mode` 切换、`Copy markdown contents`、trailing actions |
| 评论线程 | `markdown/CommentThread.tsx` | `data-review-thread`、`data-review-comment-id`、`data-comment-row`、`comment-composer`、`Reply to this thread...`、`Mark as resolved` / `Re-open` / `Delete` |
| 数学公式 | `markdown/math.tsx` | `$…$` / `$$…$$` 简单渲染：`\frac`、`\sqrt`、上下标、希腊字母与常用运算符；根节点 `.katex` / `.katex-display` |
| Mermaid 流程图 | `markdown/MermaidDiagram.tsx` | 解析 `flowchart/graph TD|LR|…` 的节点形状与边（实线/虚线/粗线/标签），分层布局输出 SVG；非流程图回退源码展示 |
| 内联图表 | `charts/InlineChart.tsx` | 解析 `chart_spec` JSON（`chartType`、`title`、`data.values`、`encodings`），按类型调用手绘 Line/Bar/Pie，错误态与源码折叠、复制/下载 PNG、侧栏打开回调 |
| 折线/柱状/迷你图/指标卡 | `charts/LineChart.tsx`、`BarChart.tsx`、`Sparkline.tsx`、`StatTile.tsx` | 纯 SVG，颜色取原版 CSS 变量 `--text-color-*` / `--border-color-*` / `--background-color-*` 或 `currentColor` |
| 图表规格解析 | `charts/chartSpec.ts` | 兼容 `chart_spec` / `spec` / 顶层字段；推断 x/y/color channel；默认调色板 `CHART_COLORS` |

## 4. 安全与边界

- 所有 Markdown 文本由 React 文本节点输出，不使用 `dangerouslySetInnerHTML`；原始 HTML 标签按字面文本显示。
- 链接与图片 URL 经 `sanitizeUrl` 过滤：拒绝 `javascript:` / `vbscript:` / `file:`；`data:` 仅允许位图图片 MIME（`png` / `jpeg` / `gif` / `webp` / `avif`），不含 SVG。
- 外链统一 `target="_blank" rel="noopener noreferrer"`。
- Mermaid / 数学 / 图表全部以 React 元素与 SVG 属性渲染，标签文本不拼接 HTML。
- 复制失败时静默失败或回调 `onCopyError`；剪贴板/图像导出异常均有兜底路径。
