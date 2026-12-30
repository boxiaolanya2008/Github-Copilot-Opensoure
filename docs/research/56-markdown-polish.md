# R5-12 对话内 Markdown 代码块 / 排版还原调研

## 原版依据

反编译目录：`github-app-no-soure/files/github-exe-extracted/assets`

| 文件 | 作用 |
|---|---|
| `markdown-BYOwaDjH.js` | Shiki/TextMate Markdown 语法定义（围栏代码语言识别、标题/引用/列表/表格/链接规则） |
| `markdown-progressive-processing-BqPRP6Ud.js` | 流式 Markdown 渐进分块：`j/s/l` 分块、`f/b` 采样缓存、空闲回调；未闭合围栏由 `streamingMarkdownBlocks` 的 `L` 判定为尾部源码 |
| `streamingMarkdownBlocks-CjjtlgRy.js` | 逐块 AST 解析（`mdast` + math/gfm），区分 `complete` / `trailing` 源，提供 `L`（未闭合围栏检测） |
| `code-highlight-CFoHpn_e.js` | 代码高亮组件：`code` 元素 `font-mono whitespace-pre`，尺寸 `text-code-block leading-code-block`（中号），`data-code-line` / `data-code-chunk` / `data-syntax-highlight-pending` |
| `vendor-markdown-CRgw4NM8.js` | unified/remark/rehype 与 Prism 体积包 |
| `composer-extras-D4rKYh1Y.js` | 代码块工具栏 `ho`、复制按钮 `mo`、行内代码常量 `go`、`prose` 容器变体 `ad`、流式分块容器 `lu` |
| `useIssueResourceSubscription-C7Emj6xJ.js` | 代码块组件 `L`（`data-component="code-block"` / `data-testid="code-block"`、工具栏、滚动容器、行号 `N`/`P`、平台自定义滚动条 `ne`、行高亮 `re`） |
| `ReadOnlyTextSelectionContextMenu-DQDX0RyT.js` | 消息 Markdown 渲染：`pre` 分支调用 `hs` → `Yi`（代码块组件），`table: Jl`、`blockquote: Bl`、`li` 任务项、`a`/`img`/`code`/`p` 映射、`ad` prose 容器、`pre` 传入 `showHeader: true, size: 'medium', className: 'my-4', language: h ?? 'plaintext'` |
| `katex-B-Q3nfDX.css` | KaTeX 排版与字体 |
| `app-base.part1.css` | Tailwind typography `.prose` 基础规则、`--text-code-block: .75rem`、`--leading-code-block: 1.6667`、`--text-code-inline: .9285em` |
| `app-base.part8.css`␣6440–7250 | `.prose` 覆盖：链接无默认下划线、标题/段落/列表/行内代码/`pre`/`[data-component=code-block]`/引用/`hr`/图片/表格边框/任务列表/`markdown-breakout`/`markdown-table-scroll`/`markdown-long-token` |

## 原版组件结构与文案

### 代码块（`useIssueResourceSubscription` 的 `L` 组件）

- 根节点：`div.group.relative.overflow-hidden.rounded-medium.border.border-muted.bg-muted`，`data-component="code-block"`，`data-testid="code-block"`，`dir="ltr"`；消息 Markdown 额外传 `className="my-4"`。
- 工具栏（`ho`）：`flex items-center justify-between gap-2 pt-2 pr-2 pl-4`，`data-testid="code-block-toolbar"`。
  - 语言标签：`text-body-small leading-[round(var(--text-body-small)*var(--leading-body-small),1px)] text-muted`，`data-code-block-language`，`data-selectable`；未指定语言时由 `pre` 分支传入 `plaintext`，显示 `Plain text`。
  - 操作区：`pointer-events-none opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:... [@media(hover:none)]:...`，`data-testid="code-block-copy-action"`；内含 `mo` 复制按钮（`size: xsmall`, `variant: invisible`, `aria-label`/`description` 均为 `Copy ${languageLabel} code`，复制后 tooltip 文案变 `Copied` 并 1500ms 后复位）。
- 滚动容器：`overflow-x-auto p-4 pt-2 outline-none`（有 `showHeader` 时 `pt-2`），`data-selectable="true"`，`data-testid="code-block-scroll"`；溢出时 `tabIndex=0`、`role="group"`、`aria-label="${Language} code"`，聚焦时 `outline-2 -outline-offset-2 outline-focus-default`。
- 代码元素：`pre.m-0.font-mono.text-code-block.leading-code-block` → `code.language-${language}.font-mono.whitespace-pre`；`.prose [data-component=code-block] pre` 在 `app-base.part8.css` 中重置为 `font-size: var(--text-code-block); line-height: var(--leading-code-block)`。
- 行号（仅 `showLineNumbers`）：`mr-4 cursor-default text-right text-muted select-none font-mono whitespace-pre`，`data-testid="code-block-line-numbers"`；消息 Markdown 默认不传 `showLineNumbers`，故对话内代码块不显示行号。
- 原版消息 Markdown 没有“Show more / Show less”折叠按钮，也没有在 MarkdownLite 里做 max-height 截断；折叠是本地可选扩展。原版代码块在 macOS 使用平台自定义横向滚动条（`data-testid="code-block-scrollbar-thumb"`），非 macOS 使用原生滚动条。
- 原版 `pre` 分支对空白代码块直接 `return null`；本轮保持一致不渲染空代码块。

### 提示块（`Bl` / `zl` / `Ll`）

- 类型：`NOTE` → `Note`，`TIP` → `Tip`，`IMPORTANT` → `Important`，`WARNING` → `Warning`，`CAUTION` → `Caution`（首字母大写，不是全大写）。
- 容器：`border-l-[3px] ${borderClass} pl-4 py-1 my-3 text-default`；颜色：`text-accent` / `text-success` / `text-done`（边框 `var(--text-color-done)`）/ `text-attention` / `text-danger`。
- 标题行：`p.flex.items-center.gap-2.font-medium.${colorClass}.!mb-1`，左侧 16px 图标；正文容器 `[&>p:last-child]:!mb-0`。
- 普通引用：`<blockquote>`，样式由 `.prose blockquote` 提供（`border-left: 4px solid var(--border-color-default); color: var(--text-color-muted); padding-left: 1rem; margin-bottom: .75rem`）。

### 表格 / 列表 / 链接 / 图片 / 行内代码

- 表格：外层 `div.markdown-breakout.markdown-table-scroll.outline-none.focus-visible:outline-2.focus-visible:-outline-offset-2.focus-visible:outline-focus-default`，溢出时 `tabIndex=0`、`role="group"`、`aria-label="Scrollable table"`；单元格边框由 `.prose th, .prose td`（`border-right` / `border-bottom`，`padding: .5rem`）提供。
- 任务列表：`ul.contains-task-list` + `li.task-list-item[data-task-state=checked|unchecked]` + `span[role=checkbox][aria-checked][aria-disabled][data-task-checkbox]`；复选框图形由 `.prose [data-task-state]:not([data-task-interactive]):before/:after` 绘制。
- 链接：`text-accent hover:underline !cursor-pointer select-text`；`.prose a` 默认 `text-decoration: none`，`text-underline-offset: 2px`。
- 图片：`loading="lazy"`，`.prose img { max-width: 100%; margin-bottom: 1rem }`。
- 行内代码：`not-prose rounded-compact bg-[var(--inline-code-background,var(--background-color-muted))] px-1 py-0.5 text-code-inline text-default`。
- prose 根：`prose w-full min-w-0 max-w-none [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden` + `prose-sm|prose-base|prose-lg`（默认 small）+ `text-default|text-muted`（默认 default）。
- 标题/段落/分隔线/列表样式全部由 `app-base.part8.css` 的 `.prose` 规则提供，无需额外 class。

## 本地实现（`frontend/src/features/conversation/MarkdownLite.tsx`）对齐

1. 代码块语言缺省改为 `plaintext`，标签显示 `Plain text`、`code.language-plaintext`、`aria-label="Copy Plain text code"`，与原版 `pre` 分支一致。
2. 复制按钮补充 `data-copied` 状态（1500ms 复位），保留 `aria-label` 与 `title`（`Copied`）。
3. 行号模式内容容器增加 `relative isolate`，行号列保持 `mr-4 cursor-default text-right text-muted select-none font-mono whitespace-pre`。
4. 提示块改为原版标题大小写（Note/Tip/Important/Warning/Caution）、16px 图标、`text-default` 容器、`border-l-[3px] pl-4 py-1 my-3`。
5. 链接去掉默认下划线（保留 `hover:underline`），与 `.prose a` 一致。
6. MarkdownLite 根容器补齐 `prose-sm w-full min-w-0 max-w-none text-default [&_.katex-display]:...` 原版变体。
7. 流式未闭合围栏：`parser.ts` 的 `parseMarkdown` 已把未闭合围栏的剩余行持续作为 `code` 块输出，语言标签与代码块外壳在流式过程中保持稳定，不出现半截文本跳变；流式光标 `data-streaming-cursor` 保留。
8. 安全：链接/图片 URL 经 `sanitizeHref` / `sanitizeImageSrc`（拒绝 `javascript:`/`vbscript:`/`file:` 与非图片 `data:`），不使用 `dangerouslySetInnerHTML`。
9. 保持 `MarkdownLiteProps`（`text/className/streaming/showLineNumbers/collapsibleCode`）不变，未新增依赖。

## 与原版的差异（有意保留）

- 原版基于 `unified/remark/rehype` + Shiki 高亮（`vendor-markdown` 331KB）；本地使用无依赖的 `parser.ts` 与纯文本代码块，未接入语法着色。
- 原版 macOS 自定义横向滚动条 `code-block-scrollbar-thumb` 未实现，Windows/Linux 原生滚动条行为一致。
- 原版代码块在会话内可执行 shell 时显示 “Run in terminal” 标题操作（`hs` 中的 `headerActions`）；本地无终端集成入口，暂不显示。
- 原版 `showLineNumbers` 支持键盘/指针拖选行并弹出“在面板打开/复制行链接”菜单（`N` 组件）；本地仅显示静态行号（默认关闭，不影响对话内 Markdown）。
- 本地保留 `collapsibleCode` 折叠扩展（默认关闭）。
- 原版 `markdown-long-token`、脚注（`.footnotes`）、内联图表与 Mermaid 分支属于 S26 其他组件，不在本轮 MarkdownLite 范围。

## 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：`MarkdownLite.tsx` 无类型错误（其余错误位于 `toolRegistry.tsx`，与本任务文件无关）。
