# S54 对话内 Markdown 渲染（R4-13）

- 调研文档：[research/54-conv-markdown.md](../research/54-conv-markdown.md)
- 代码目录：`frontend/src/features/conversation/`
- 实现文件：`frontend/src/features/conversation/MarkdownLite.tsx`
- 调用方：`MessageBubble.tsx`（用户/助手气泡）、`ThoughtRow.tsx`（推理正文）

## 1. 职责

- 将对话消息中的 Markdown 文本渲染为原版风格的 React DOM，服务用户消息、助手消息与推理内容。
- 覆盖：段落、ATX 标题、粗体/斜体/删除线、行内代码、安全链接（外链 `target`/`rel`）、嵌套列表与任务列表、
  引用与 GFM 告警、分隔线、GFM 表格（可横向滚动）、图片（`max-h-96` 限高）、代码围栏（语言标签、可选行号、
  `Copy … code` 按钮与 `Copied` 状态、溢出横向滚动）、流式未闭合围栏与段落、文末脉动光标。
- 不新增 npm 依赖、不新增 CSS 文件；复用 `frontend/src/features/markdown/` 的 `parseMarkdown`、
  `formatLanguage`、`writeClipboard`、`MathExpression`，样式复用 `frontend/src/styles/original/**` 已有工具类。

## 2. 导出契约

| 导出 | 类型 | 说明 |
|---|---|---|
| `MarkdownLite` | `({ text, className?, streaming?, showLineNumbers?, collapsibleCode? }) => JSX.Element` | 对话内 Markdown 渲染器；`className` 追加在根 `prose` 之后；`streaming=true` 时末尾渲染脉动光标 |
| `MarkdownLiteProps` | 接口 | `text: string`；`className?: string`；`streaming?: boolean`；`showLineNumbers?: boolean`（默认 `false`，代码块行号）；`collapsibleCode?: boolean`（默认 `false`，超过 24 行时折叠为 `max-h-96` 并提供 `Show more` / `Show less`） |
| `default` | `MarkdownLite` | 默认导出，与命名导出一致（兼容旧调用） |

`frontend/src/features/conversation/index.ts` 仍导出 `MarkdownLite` 与 `MarkdownLiteProps`；`MessageBubble` 与
`ThoughtRow` 的现有调用无需改动。

## 3. DOM 与 class 契约

- 根：`div.prose[data-markdown-root]`（有 `className` 时为 `prose ${className}`）。
- 段落/标题：`p` 与 `h1..h6`；列表 `ul` / `ol`（`start` 保留）、`li`；引用 `blockquote`；分隔线 `hr`。
- 任务列表：`ul.contains-task-list`，`li.task-list-item[data-task-state="checked|unchecked"]`，
  只读框 `span[role="checkbox"][aria-checked][aria-disabled="true"][aria-label="Task N"][data-task-checkbox]`。
- 链接：`a.text-accent.underline.hover:underline.!cursor-pointer.select-text`；外链追加 `target="_blank"` 与
  `rel="noopener noreferrer"`；非法/危险 scheme 降级为纯文本 `<span>`。
- 行内代码：`code.not-prose.rounded-compact.bg-[var(--inline-code-background,var(--background-color-muted))].px-1.py-0.5.text-code-inline.text-default`。
- 图片：`img.inline.max-h-96.max-w-full.rounded-medium.transition-opacity[loading="lazy"]`；仅允许 `http(s)` 与
  `data:image/(png|jpeg|gif|webp|avif)`，非法 `src` 降级为 `alt` 文本。
- 表格：`div.markdown-breakout.markdown-table-scroll.outline-none.focus-visible:outline-2.focus-visible:-outline-offset-2.focus-visible:outline-focus-default`；
  溢出时 `tabIndex=0`、`role="group"`、`aria-label="Scrollable table"`；内部原生 `table/thead/tbody/tr/th/td` 带对齐 `style`。
- 引用告警：`div.my-3.py-1.pl-4.border-l-[3px].<borderClass>`（`IMPORTANT` 额外内联 `borderColor: var(--text-color-done)`），
  标题行 `p.!mb-1.flex.items-center.gap-2.font-medium.<colorClass>` 文案 `NOTE|TIP|IMPORTANT|WARNING|CAUTION`，
  正文 `div.[&>p:last-child]:!mb-0`。
- 代码块：`div.group.relative.my-4.overflow-hidden.rounded-medium.border.border-muted.bg-muted[data-component="code-block"][data-testid="code-block"][dir="ltr"]`；
  - 工具栏 `div[data-testid="code-block-toolbar"].flex.items-center.justify-between.gap-2.pt-2.pr-2.pl-4`；
  - 语言标签 `div[data-code-block-language][data-selectable="true"].text-body-small.leading-[round(var(--text-body-small)*var(--leading-body-small),1px)].text-muted`；
  - 操作区 `div[data-testid="code-block-copy-action"]`，悬停/聚焦显现（`group-hover` / `group-focus-within`），
    复制按钮 `button[aria-label="Copy <Language> code" | "Copy code"]`，`title` 在复制后为 `Copied`，图标切换，1500ms 复位；
  - 滚动区 `div[data-testid="code-block-scroll"][data-selectable="true"].overflow-x-auto.p-4.pt-2`，横向溢出时
    `tabIndex=0`、`role="group"`、`aria-label="<Language> code"` 并显示焦点轮廓；
  - 行号列（可选）`div[data-testid="code-block-line-numbers"]`；代码 `pre.m-0.font-mono.text-code-block.leading-code-block > code[language-<lang>]`；
  - 折叠（可选 `collapsibleCode`）：超过 24 行未展开时滚动区带 `max-h-96 overflow-y-hidden`，底部按钮 `Show more` / `Show less`。

## 4. 行为与边界

- 解析复用 `parseMarkdown`（GFM：表格/对齐、任务列表、删除线、嵌套列表、围栏 ``` / ~~~、自动链接、`$…$`/`$$…$$`）；
  段落内单换行渲染为 `<br>`（对应原版 `hardBreaks: true`）。
- 流式：未闭合围栏按到文末的代码块渲染；未闭合行内标记回退为文本；`useMemo` 仅在 `text` 变化时解析；
  `streaming` 时文末渲染 `span[data-streaming-cursor].animate-pulse`。
- 安全：不使用 `dangerouslySetInnerHTML`，原始 HTML 由 React 转义为文本；危险 `href`/`src` scheme 被拒绝。
- 与原版差异（详见调研文档 §3）：无 Shiki 语法高亮、KaTeX 为简版 `.katex`、Mermaid/chart 围栏按普通代码块、
  无应用内会话/GitHub 引用/文件路径富链接、无媒体代理、无进度化挂载/搜索 `<mark>`/行号选择/自定义滚动条/复制失败 toast。
- 代码块默认不折叠（与原版对话一致）；`collapsibleCode` 为可选增强。

## 5. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

结果：通过，无报错。
