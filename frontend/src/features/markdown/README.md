# features/markdown

无外部依赖的原版风格 Markdown 渲染：`MarkdownView`、`MarkdownToolbar`、`CodeBlock`、`CommentThread`、`MermaidDiagram` 与简版数学公式渲染。

- 入口：`index.tsx`
- 解析器：`parser.ts`（块级/行内 AST）
- 主渲染：`MarkdownView.tsx`（`prose` 容器、标题 slug、任务列表、表格滚动包装、streaming 光标）
- 代码块：`CodeBlock.tsx`（`code-block-toolbar`、语言标签、复制按钮、可选行号）
- 工具栏：`MarkdownToolbar.tsx`（`data-markdown-toolbar`、`Editor mode`、`Copy markdown contents`）
- 评论线程：`CommentThread.tsx`（`data-review-thread`、回复框、`Mark as resolved` / `Re-open` / `Delete`）
- Mermaid：`MermaidDiagram.tsx`（`flowchart`/`graph` 简版 SVG 分层布局）
- 公式：`math.tsx`

样式全部复用 `frontend/src/styles/original/` 的原版 CSS 类与变量，不新增 CSS。子系统文档见 `docs/subsystems/26-markdown-charts.md`。
