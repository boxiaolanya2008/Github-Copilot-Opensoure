# R54 调研：对话内 Markdown 渲染（MarkdownLite / R4-13）

来源目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据；本机路径为
`D:\31702\github-copilot-opensoure\github-app-no-soure\files\github-exe-extracted\assets\`）。目标：对照原版对话气泡内的
Markdown 渲染行为，重写 `frontend/src/features/conversation/MarkdownLite.tsx`，不新增 npm 依赖、不引入
`dangerouslySetInnerHTML`。

## 1. 来源切片

| chunk | 大小 | 归属与用途 |
|---|---:|---|
| `ReadOnlyTextSelectionContextMenu-DQDX0RyT.js` | 172 KB | 原版 Markdown 渲染器主文件（文件名来自首个导出，实际包含 react-markdown 渲染组件）：根节点 `Tf`（`data-markdown-root`）、组件映射 `Ql`（`a`/`code`/`pre`/`img`/`table`/`blockquote`/`li`/`p`/`mark`）、表格 `Jl`、引用告警 `Bl`/`zl`/`Ll`、任务列表 `Yl`/`Zl`、根 class `ad`（`prose w-full min-w-0 max-w-none` + `prose-sm/base/lg`）、默认 `pf`（`hardBreaks: true`、`renderMedia` 等） |
| `useIssueResourceSubscription-C7Emj6xJ.js` | 17 KB | 原版代码块组件 `L`：`data-component="code-block"`、`data-testid="code-block"`、工具栏、复制按钮 `aria-label`、横向滚动 `data-testid="code-block-scroll"`、可选行号 `data-testid="code-block-line-numbers"`、`useHorizontalOverflowTabIndex` 溢出可聚焦 |
| `composer-extras-D4rKYh1Y.js`（`ho` / `mo` 导出） | ~1.6 MB | 代码块工具栏 `ho`（`data-testid="code-block-toolbar"`、`data-code-block-language`）与复制按钮 `mo`（`aria-label`、悬停提示 `Copy … code` → `Copied`、`uo=1500ms` 复位、失败提示 `Couldn't copy` / `Try selecting it and copying manually.`）；行内代码 class `go`（`not-prose rounded-compact bg-[var(--inline-code-background,var(--background-color-muted))] px-1 py-0.5 text-code-inline text-default`） |
| `code-highlight-CFoHpn_e.js` | 9 KB | 代码高亮渲染 `C`：`font-mono whitespace-pre`、`text-body-small/medium` 与 `text-code-block leading-code-block` 尺寸、`data-code-line`/`data-code-chunk`、`<mark>` 搜索高亮、URL linkify（对话代码块默认 `highlight` 走 Shiki） |
| `markdown-progressive-processing-BqPRP6Ud.js` | 6 KB | 流式渐进渲染：完整块分批挂载、未闭合围栏修复、尾部源码缓冲（`source`/`complete`/`trailing`） |
| `streamingMarkdownBlocks-CjjtlgRy.js` | 11 KB | 流式 Markdown 块切分：剥离 HTML 注释、禁用 `emailAutolink`/`strikethrough` 之外的扩展、块级结构修复 |
| `vendor-markdown-CRgw4NM8.js` | 331 KB | 打包的 react-markdown/remark/micromark/mdast 依赖（原版 Markdown 语法来源：CommonMark + GFM 表格/任务列表/删除线/自动链接） |
| `markdown-BYOwaDjH.js` | 59 KB | 仅 TextMate Markdown 语法定义（编辑器高亮），不是对话渲染器 |
| `composerMarkdownEscapes-jtlU8eLA.js` | 88 B | 转义辅助 `\\([*_`~])`，供输入框使用，不属于对话渲染路径 |
| `MarkdownCommentSurfaceContext-6HLTq9hN.js` | 193 B | 评论表面 Context，与对话气泡渲染无关 |

> 说明：`useIssueResourceSubscription-C7Emj6xJ.js` 的代码块组件被对话 Markdown 渲染器 `pre` 分支以 `hs` 引用
> （`showHeader: true, size: 'medium', className: 'my-4'`）；`ReadOnlyTextSelectionContextMenu-DQDX0RyT.js` 即对话/只读文本
> 共用的 Markdown 渲染组件。

## 2. 原版抽取结论

### 2.1 根容器与排版（`Tf` / `ad` / `mf`）

- 根 `div`：class 由 `ad` 生成：`prose w-full min-w-0 max-w-none` + 尺寸 `prose-sm|prose-base|prose-lg`（默认 `small` → `prose-sm`）+ 色调 `text-default|text-muted`；
  附加 `data-markdown-root`、`data-markdown-compact`（compact 时）、`data-markdown-progressive-content-visibility`、`data-markdown-progressive-pending`。
  对话中由 `MessageBubble` 传入 `MARKDOWN_ROOT_CLASS`（`min-w-0 wrap-anywhere !text-body-medium !leading-[1.5] [&>*]:my-0 ...`），
  因此本实现保留 `prose` + 调用方 `className` 拼接方式。
- 默认渲染参数 `pf`：`compact: false`、`hardBreaks: true`（段落内单换行渲染为 `<br>`）、`renderRawHtml: false`（不渲染原始 HTML）、
  `stripHtmlComments`、`autolinkGitHubReferences: true`、`renderMedia` 等。
- 段落 `p` 默认标签；若包含可交互的本地文件/链接片段时降级为 `div.mb-3.last:mb-0`（本实现不处理应用内文件引用，保留 `<p>`）。

### 2.2 标题 / 强调 / 删除线 / 行内代码 / 链接 / 图片

- 标题 `h1..h6` 由 react-markdown 直接输出，样式由 `.prose` 提供。
- 强调 `strong` / `em`、删除线 `del` 由 GFM 插件解析；行内代码使用 class
  `not-prose rounded-compact bg-[var(--inline-code-background,var(--background-color-muted))] px-1 py-0.5 text-code-inline text-default`。
- 链接组件 `a`：
  - 危险协议由 react-markdown 默认 `urlTransform` 过滤；应用内链接（会话、GitHub 引用、文件）由 `renderLinks` 接管为按钮/菜单。
  - 普通链接 class 含 `text-accent hover:underline !cursor-pointer select-text`；对话外链通过 `Ot(...)` 包装，阻止未处理导航。
  - 本实现：保留安全校验（拒绝 `javascript:` / `vbscript:` / `file:` / `data:` 链接），外链 `target="_blank" rel="noopener noreferrer"`，
    标题/alt 透传。
- 图片组件 `img`：原版经媒体代理/附件解析（`renderMedia`）输出 `max-h-96 transition-opacity` 图片；图片容器限高 `max-h-96`。
  本实现允许 `https?` 与 `data:image/(png|jpeg|gif|webp|avif)`，加 `loading="lazy"`、`max-h-96 max-w-full rounded-medium`。
- 安全渲染：全程 React 文本节点，不使用 `dangerouslySetInnerHTML`；原始 HTML 按文本转义输出。

### 2.3 列表与任务列表（`li` / `Yl` / `Zl`）

- 有序/无序列表输出 `ol` / `ul`；任务列表项 `li` 带 `task-list-item` class，`data-task-state="checked|unchecked"`，
  `data-task-index`；对话中 `taskList` 可交互时渲染 checkbox，只读时为
  `span[role="checkbox"][aria-checked][aria-disabled="true"][data-task-checkbox]`，`aria-label` 为 `Task N` 或 `aria-labelledby` 指向内容。
- 嵌套列表沿用 react-markdown 嵌套结构；任务列表容器带 `contains-task-list`（原版由 `Yu` 插件补 `task-list-item` 属性并记录 checkbox 偏移）。
- 本实现：`ListItemNode.checked` 还原只读 task list（`span[role="checkbox"]` + `data-task-state` + `Task N`），列表支持嵌套与 `start`。

### 2.4 引用与 GFM 告警（`Bl` / `zl` / `Ll`）

- 普通引用输出 `<blockquote>`（由 `.prose` 样式接管）。
- 引用首段为 `[!NOTE]` / `[!TIP]` / `[!IMPORTANT]` / `[!WARNING]` / `[!CAUTION]` 时转换为告警块：
  - 容器：`border-l-[3px] <borderClass> pl-4 py-1 my-3 text-default`，`IMPORTANT` 额外 `borderColor: var(--text-color-done)`；
  - 标题行：`flex items-center gap-2 font-medium <colorClass> !mb-1`，带图标（本实现省略图标，仅文案）；
  - 正文包裹：`[&>p:last-child]:!mb-0`。
  - 颜色映射：`NOTE` → `border-accent-emphasis`/`text-accent`；`TIP` → `border-success-emphasis`/`text-success`；
    `IMPORTANT` → `text-done` + 自定义边框色；`WARNING` → `border-attention-emphasis`/`text-attention`；
    `CAUTION` → `border-danger-emphasis`/`text-danger`。
- 本实现完整还原告警识别与颜色/结构，仅不画图标。

### 2.5 表格（`Jl`）

- 外层 `div.markdown-breakout.markdown-table-scroll`，`outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default`；
  溢出时 `tabIndex=0`、`role="group"`、`aria-label="Scrollable table"`；内部原生 `table/thead/tbody/tr/th/td`，
  对齐由 GFM 解析（`textAlign`）。本实现逐项还原（ResizeObserver 检测溢出）。

### 2.6 代码块（`L` / `ho` / `mo`）

- 根：`div.group.relative.overflow-hidden.rounded-medium.border.border-muted.bg-muted` + 调用方 class（对话 `my-4`），
  `data-component="code-block"`、`data-testid="code-block"`、`dir="ltr"`。
- 工具栏 `ho`：`div.flex.items-center.justify-between.gap-2.pt-2.pr-2.pl-4[data-testid="code-block-toolbar"]`
  - 语言标签：`div.text-body-small.leading-[round(var(--text-body-small)*var(--leading-body-small),1px)].text-muted[data-code-block-language][data-selectable="true"]`，
    文案由 `formatLanguage` 映射（`plaintext` → `Plain text`、`ts` → `TypeScript` 等）。
  - 操作区：`pointer-events-none opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto ... [@media(hover:none)]:pointer-events-auto`
    + `data-testid="code-block-copy-action"`。
- 复制按钮 `mo`：
  - `aria-label`：`Copy ${displayLanguage} code`，无语言时 `Copy code`；
  - 悬停提示：`description` 为复制文案，复制成功后变 `Copied`；图标切换为勾选；`1500ms`（`uo`）后复位；
  - 复制失败提示：`Couldn't copy` / `Try selecting it and copying manually.`，播报 `Copied to clipboard`；
  - 本实现还原 `aria-label`、`title`（`Copied` / `Copy … code`）、图标切换与 1500ms 复位，未接入全局 tooltip/toast。
- 滚动容器：`overflow-x-auto p-4`（有 header 时 `pt-2`）、`data-selectable="true"`、`data-testid="code-block-scroll"`；
  横向溢出时 `tabIndex=0`、`role="group"`、`aria-label="${displayLanguage} code"` 并显示焦点轮廓；原版还带自定义滚动条滑块 `ne`。
- 行内代码块：`pre.m-0` → `code.language-<lang>`，`font-mono whitespace-pre`，尺寸 `text-code-block leading-code-block`（`medium`）；
  原版可选 `showLineNumbers` 生成 `data-testid="code-block-line-numbers"` 行号列（对话中默认未传），本实现保留 `showLineNumbers` 可选 prop。
- 原版对话代码块**没有**最大高度/折叠开关；`max-h-96` 只出现在 Markdown 图片（`Fl`/`Pl` 媒体组件）。本实现默认不折叠，
  额外提供可选 `collapsibleCode`（超过 24 行时 `max-h-96` + `Show more` / `Show less`），调用方不传时与原版一致。
- 原版代码高亮使用 Shiki（`code-highlight-CFoHpn_e.js` + `shikiTheme`），本实现无构建期高亮依赖，输出纯文本代码。

### 2.7 流式渲染与未闭合块

- 原版流式链路：`streamingMarkdownBlocks` 切分完整块与尾部源码，`markdown-progressive-processing` 仅渲染完整块并分批挂载，
  未闭合围栏由 `blocksRepairFences` 修复后再解析；对话行在 `streaming` 状态下追加脉动光标；`Conversation` 根字号/行高由 `MessageBubble` 覆盖。
- 本实现复用的无依赖解析器 `parseMarkdown`：
  - 未闭合围栏按到文末的代码块渲染（流式时逐字增长）；
  - 未闭合行内标记（`**`、`` ` ``、`[` 等）回退为普通文本，不丢字、不报错；
  - `useMemo` 仅在 `text` 变化时重新解析；
  - `streaming` 时在末尾渲染 `span[data-streaming-cursor].animate-pulse`。

## 3. 还原决策与未还原项

已还原：段落、ATX 标题、粗体/斜体/删除线、行内代码、安全链接（外链 `target`/`rel`）、嵌套有序/无序/任务列表、
引用与 GFM 告警、分隔线、GFM 表格与对齐/可滚动表格、图片（限高与安全协议）、代码围栏（语言标签、可选行号、
`Copy … code` 按钮、`Copied` 态、`data-component="code-block"`、横向滚动溢出聚焦）、流式未闭合围栏与段落、文末脉动光标。

未还原（与原版差异，均不引入新依赖）：

1. **代码语法高亮（Shiki）**：原版 `code-highlight-CFoHpn_e.js` + `shikiTheme` 输出 token span；本实现纯文本。
2. **KaTeX 完整排版**：原版按需加载 `katex` + `rehype-katex`；本实现复用 `features/markdown/math.tsx` 的简版 `.katex` 渲染。
3. **Mermaid / chart 围栏**：原版 `pre` 分支在 `renderMedia` 下渲染 Mermaid/Chart 图；本实现按普通代码块渲染（差异标注）。
4. **应用内富链接**：原版把会话链接、GitHub PR/Issue 引用、`@` 提及、文件路径行内代码渲染为可点击按钮/悬浮菜单；
   本实现仅保留标准链接与安全降级。
5. **媒体代理与附件图片**：原版远端图片经 `proxyRemoteImages` / 附件存储解析，视频/`<picture>`/`<source>` 有专门分支；本实现直接渲染安全 `src`。
6. **进度化挂载/离线块跳过、搜索高亮 `<mark>`、行号选择交互、自定义滚动条滑块、复制失败 toast/tooltip**：未还原。
7. **原始 HTML 注释剥离**：原版 `stripHtmlComments` 会移除完整 HTML 注释；本实现按文本转义显示（不执行 HTML）。

## 4. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

本轮执行结果：通过（无报错）。
