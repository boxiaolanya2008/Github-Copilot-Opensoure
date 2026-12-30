# 子系统 — 搜索与 Web 工具卡片（R5-06）

实现目录：`frontend/src/features/conversation/`。调研记录：`docs/research/56-search-web.md`。
相关旧文档：`docs/research/54-conv-tool-search.md`、`docs/subsystems/54-conv-tool-search.md`。

## 1. 职责

- `SearchTools.tsx`：渲染 `grep` / `glob` / `find` / `search` 等文件搜索工具调用卡片，展示参数、结果文件/行号/命中片段、
  折叠展开、18 行截断与运行/错误态。
- `WebTools.tsx`：渲染 `web_fetch` / `web_search` 等 Web 工具调用卡片，展示 URL/查询、页面标题/摘要/内容截断、外链、
  失败与超时态。
- 仅前端展示层；不修改后端命令、共享协议或工具注册表（别名分派在 `toolRegistry.tsx`）。

## 2. 导出与契约

两个文件均为具名导出 + 默认导出，接收 `ToolCardProps`（`{ message: ConversationMessage; className?: string }`）：

| 文件 | 具名导出 | 默认导出 | testid |
|---|---|---|---|
| `SearchTools.tsx` | `SearchTool` | `SearchTool` | `search-tool-call` |
| `WebTools.tsx` | `WebTool` | `WebTool` | `web-tool-call`（`data-tool-kind="web-fetch" \| "web-search"`） |

内部面板等效于并行任务 `ToolCardShell`（未创建该文件）：折叠头 `data-disclosure-row-button`、状态 `tool-call-status`、
错误预览 `tool-call-error-preview`、展开面板 `tool-call-output`、错误正文 `tool-call-error`；面板使用原版类名
`rounded-medium border border-muted bg-default`、`text-body-ui leading-body-ui`、`font-mono text-code-block leading-code-block`、
`text-muted` / `text-default` / `text-danger` / `text-disabled` / `text-link`。

## 3. 行为

### SearchTool

- 标题 `Searched <pattern|query|pattern missing>`；`data-a11y-chat-announcement="code-search"`，失败为 `tool-call`；失败自动展开。
- 参数：`pattern`、`query`、`path`、`glob`（`arguments` 兼容对象/JSON 字符串）；`path` 规范化为 `/` 分隔并去前导 `./`、`/`。
- 字段：`Pattern`（或 `Query`）、`Path`（非 `.`）、`Glob`；`pattern` 非 glob 时等宽展示。
- 空态：运行 `Searching...`、失败 `No error details`、列举模式 `No matches`、搜索模式 `No results`。
- 结果解析：`file:line:text` 命中（`text-default`）、`file-line-text` 上下文（`text-muted`）、`--` 分 hunk、独立文件行作分组标题；
  最多 18 行，超出显示 `+N more line(s)`；`No files found` / `No matches found.` 视为空。
- 原始输出切换：`Raw search output` / `Raw glob output`（`aria-label`）。
- 结果对象兼容 `{ output | content | text | result }`、`{ error }` 与嵌套；失败取 `error || output`。

### WebTool

- 标题：`web_search` 为 `Searching/Searched the web for "<query>"`（无 query 省略 for 部分）；`web_fetch` 为 `Fetching/Fetched <host>`（无 host 为 `Fetching/Fetched a page`）。
- 参数/结果兼容对象与 JSON 字符串；`web_search` 结果兼容 `results|items|organic_results|webResults|web_results` 数组或 JSON 数组字符串。
- `web_fetch` 结果兼容 `title|name`、`url|finalUrl|final_url`、`content|text|markdown|body|output`，支持嵌套 `result`。
- 外链：仅 `http://` / `https://` 渲染为 `target="_blank" rel="noreferrer noopener"` 的 `text-link` 链接。
- 内容预览超过 1200 字符截断，提供 `Show more` / `Show less`。
- 失败：自动展开、显示错误预览 `tool-call-error-preview`；错误正文 `tool-call-error`；超时显示 `Request timed out`。
- 空态：运行 `Running...`、失败 `No error details`、搜索 `No results`、抓取 `No content`。

## 4. 差异与限制

- 原版无 `N results` 文案，卡片保持 `No results` / `No matches` / `+N more lines`。
- 原版 Web 工具仅通用字段与等宽输出；标题/摘要列表、外链、`Show more`、超时文案为按任务要求补齐。
- 原版 Pattern 用 shiki 着色，重建版为等宽 `<code>`。
- 原始输出在原版为对话框，重建版为面板头部内联切换。
- `ToolCardShell` 合入后可将两卡片的公共外壳收敛到该组件。

## 5. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

## 6. R6-03 干净卡片

- 折叠行只保留图标、标题/查询上下文（原版 `un` 结构），已移除状态胶囊 `tool-call-status`、时间戳、chevron、折叠态 `…`、失败自动展开与折叠态错误预览段落。
- 搜索展开仍显示查询字段（Pattern/Query/Path/Glob）与匹配结果文件/行/片段；Web 展开显示 URL/标题/内容摘要（或搜索结果列表）；失败时在 `tool-call-output` 内以 `text-danger` 展示错误正文。
- 原版依据与复核文件清单见 `docs/research/56-search-web.md` §5。
