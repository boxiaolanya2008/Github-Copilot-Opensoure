# 56 对话内 Markdown 排版与代码块

- 调研文档：[research/56-markdown-polish.md](../research/56-markdown-polish.md)
- 代码：`frontend/src/features/conversation/MarkdownLite.tsx`
- 解析与代码块基础件：`frontend/src/features/markdown/parser.ts`、`frontend/src/features/markdown/CodeBlock.tsx`、`frontend/src/features/markdown/math.tsx`
- 样式：`frontend/src/styles/original/app-base.part8.css` 的 `.prose` 规则、`app-base.part1.css` 的 `--text-code-block` / `--leading-code-block` / `--text-code-inline`

## 职责

对话消息（助手 / 用户 / ReasoningBlock）的 Markdown 渲染：代码围栏与工具栏、语言标签、Copy/Copied 状态、行号、横向滚动、表格边框与滚动包装、任务列表、提示块（alert blockquote）、引用、列表、链接、图片、标题、分隔线与公式。不新增依赖，不使用 `dangerouslySetInnerHTML`。

## 导出

| 导出 | 类型 | 说明 |
|---|---|---|
| `MarkdownLite` | `({ text, className?, streaming?, showLineNumbers?, collapsibleCode? }) => JSX.Element` | 默认导出与具名导出；根节点 `div.prose.prose-sm.w-full.min-w-0.max-w-none.text-default[data-markdown-root]` |
| `MarkdownLiteProps` | interface | 保持既有 props 兼容 |

## DOM 与 class 契约

### 代码块

- 根：`div.group.relative.my-4.overflow-hidden.rounded-medium.border.border-muted.bg-muted[data-component="code-block"][data-testid="code-block"][dir="ltr"]`
- 工具栏：`[data-testid="code-block-toolbar"]`，`flex items-center justify-between gap-2 pt-2 pr-2 pl-4`
- 语言标签：`[data-code-block-language][data-selectable="true"]`，`text-body-small leading-[round(var(--text-body-small)*var(--leading-body-small),1px)] text-muted`；缺省语言为 `plaintext`，显示 `Plain text`
- 操作区：`[data-testid="code-block-copy-action"]`，悬停/聚焦/无 hover 设备可见；按钮 `aria-label="Copy ${Language} code"`，`title` 在复制后为 `Copied`，`data-copied="true"`，1500ms 复位
- 滚动容器：`[data-testid="code-block-scroll"][data-selectable="true"]`，`overflow-x-auto p-4 pt-2 outline-none`；溢出时 `tabIndex=0`、`role="group"`、`aria-label="${Language} code"` 与 focus-visible 轮廓
- 代码：`pre.m-0.font-mono.text-code-block.leading-code-block` → `code.language-${language}`
- 行号（`showLineNumbers`）：`[data-testid="code-block-line-numbers"]`，`mr-4 shrink-0 cursor-default text-right text-muted select-none font-mono whitespace-pre`；内容容器 `relative isolate`
- 折叠（仅 `collapsibleCode` 且行数 > 24）：`max-h-96 overflow-y-hidden` + `Show more` / `Show less`

### 提示块与其它块

- 提示块：`div.my-3.border-l-[3px].py-1.pl-4.text-default` + 类型边框色；标题 `p.!mb-1.flex.items-center.gap-2.font-medium.{color}`，含 16px 图标与首字母大写文案（Note / Tip / Important / Warning / Caution）；正文 `[&>p:last-child]:!mb-0`
- 引用：`blockquote`（样式来自 `.prose blockquote`）
- 表格：`div.markdown-breakout.markdown-table-scroll.outline-none` + 溢出时 `tabIndex=0`、`role="group"`、`aria-label="Scrollable table"`
- 列表：`ul.contains-task-list` / `li.task-list-item[data-task-state]` / `span[role=checkbox][data-task-checkbox]`
- 链接：`text-accent hover:underline !cursor-pointer select-text`；外链 `target="_blank" rel="noopener noreferrer"`
- 行内代码：`not-prose rounded-compact bg-[var(--inline-code-background,var(--background-color-muted))] px-1 py-0.5 text-code-inline text-default`
- 流式：文末 `span[data-streaming-cursor]`；未闭合围栏由 `parser.ts` 持续输出为代码块

## 安全

- `sanitizeHref` 拒绝 `javascript:` / `vbscript:` / `file:` / `data:`。
- `sanitizeImageSrc` 仅允许图片 MIME 的 `data:` 与普通 http(s)/相对路径。

## 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`
