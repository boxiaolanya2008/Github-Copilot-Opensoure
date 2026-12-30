# S79 子系统 — View 文件卡片（R8-08）

实现文件：`frontend/src/features/conversation/ViewTool.tsx`、`frontend/src/features/conversation/ReadFileTool.tsx`
调研记录：`docs/research/79-view-card.md`
依赖：`frontend/src/features/conversation/useClipboard.ts`、`frontend/src/features/conversation/format.ts`、
`frontend/src/features/viewers/highlight.ts`、`frontend/src/features/viewers/viewers.css`、`@shared/domain/files`

## 1. 职责

- 渲染 `view` / `read` / `read_file` 等文件读取工具调用卡片：头行、文件路径头、行号+语法高亮代码区、
  复制按钮、18 行 / 1200 字符截断、Show more / Show less、底部元信息（Started / Duration / Output）。
- 同时支持目录列表结果（`list_dir` / `ls` 等）：目录图标、文件夹/文件条目、与文件相同的截断与元信息。

## 2. 数据契约

- 输入 `ToolCardProps`：`message.toolName`、`message.arguments`（含 `file_path`/`path`/`view_range`）、
  `message.result`（字符串或 `{content, ...}` 对象）、`message.status`、`message.startedAt`/`createdAt`、
  `message.durationMs`、`message.success`。
- 导出：`VIEW_TOOLS`、`LISTING_TOOLS`、`parseListingEntries`、`FolderIcon`、`CodeFileIcon`、`ViewTool`（默认导出）、
  `ReadFileTool.tsx` 再导出 `READ_FILE_TOOLS`、`ViewTool as ReadFileTool`。
- 对外事件：点击路径头派发 `conversation:file-open`（`detail: { path, messageId }`）。

## 3. 渲染规则

- 头行：`view-tool-call` 根节点带 `data-status`（running / failed / completed）；`data-disclosure-row-button`
  按钮内容为图标 + `View <basename>`（`title` 为完整路径）+ 运行中 `…` + chevron；文件图标为 `<>`（`text-attention`）。
- 卡片头：等宽字体完整路径 + `:range`（`view_range` 生成 `start-end` / `start-(start+n-1)` / `start`），
  `title` 为全路径，点击打开文件；右侧 `view-copy-button` 复制完整内容（文件为标准化全文，目录为条目列表），
  复制后显示勾选 1.5s。
- 代码区：起始行号 = `view_range[0] ?? 1`；行号列宽度按最大行号位数 `ch` 计算且 `tabular-nums`，与 `font-mono`
  代码列对齐；每行经 `tokenizeLines` 拆 token，`<span className="tok-{type}">` 使用原版 `--syntax-color-*` 颜色；
  无路径或纯文本回退为普通文本；空行渲染 `\u00a0`。
- 截断：先按 `\n` 截 18 行，再截 1200 字符，任一命中显示 `Show more`；展开文案 `Show less`；
  高亮与行内容使用同一 `displayedText`，截断后不会显示超出范围的 token。
- 可视高度：代码区 `max-h-80 overflow-auto`，长文件滚动查看。
- 底部元信息：`dl[data-testid="tool-call-meta"]` 仅含 `Started`（完整时间戳）、`Duration`（≥1s）、`Output`
  （UTF-8 字节，`B`/`KB`/`MB`）；布局对齐原版 `UD`（`flex flex-wrap gap-x-4 gap-y-1 border-t border-muted`，
  `dt` muted + `dd` default）。
- 错误/空态：失败自动展开；错误文本走 `tool-call-error`；空态 `Loading…` / `No error details` /
  `(empty directory)` / `No content`。

## 4. 边界情况

| 场景 | 行为 |
|---|---|
| `view_range` 只有起始行 | 范围显示 `start`，行号从 `start` 开始 |
| 内容带 `1→` 等行号前缀 | 80% 以上非空行带前缀时剥离前缀，再按 `view_range[0] ?? 1` 编号 |
| 内容含 `[Output truncated. ...]` | 提取为 `view-truncation-notice` 展示，正文仅渲染截断前内容 |
| 目录列表超过 18 项 | 仅显示前 18 个条目 + `Show more`，展开显示全部 |
| 文件内容无语言/未知扩展名 | `detectFileLanguage` 返回 `plaintext`，按默认色渲染 |
| 工具仍在运行 | 头行显示 `…`，空态 `Loading…` |
| 失败且无结果 | 自动展开，显示 `No error details` |
| 无 `startedAt`/`createdAt` | 不显示 `Started` 条目 |
| `durationMs` 缺失或 ≤0 | 不显示 `Duration` 条目 |

## 5. 已知差异与后续

- `ToolCodeView` 尚未合入，高亮在本文件内本地实现（未创建该模块）；合入后改为导入。
- `ToolCardShell` 暂无 footer 插槽，底部元信息本地渲染；新增 footer API 后可迁入。
- 高亮器为轻量词法实现，非原版 shiki 逐 token 主题。
