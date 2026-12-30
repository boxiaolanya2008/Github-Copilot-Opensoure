# R54 调研 — 搜索类与 Web 类工具卡片（Search / Web Tools）

源切片目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
本文件记录原版搜索/Web 工具卡片的数据来源、工具名映射、逐字文案、结果解析与重建映射决策。

## 1. 来源切片

| 源文件 | 位置 | 内容与结论 |
|---|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | `bce`（`search-tool-call` 行）、`xce`（展开面板）、`c2`（结果渲染）、`hce`/`gce`/`yce`（grep 结果解析） | 搜索工具行与展开面板、`Searched` 标题、Pattern/Query/Path/Glob 字段、`Searching...`/`No matches`/`No results`/`No error details`、`Raw search output`/`Raw glob output`、无匹配结果隐藏（`No files found` / `No matches found.`）、18 行截断 `+N more lines` |
| `useConversationTaskOpener-Bff7rtj7.js` | 约 823000–825500 | grep 输出逐行解析：`/^(.+?):(\d+):/`、`--` 分隔、`file:line:text`（命中）与 `file-line-text`（上下文）、含 `/` 或 `\` 且无空白的文件行、结果文件分组 |
| `useConversationTaskOpener-Bff7rtj7.js` | `web_fetch` 参数提取（`websiteUrl`）、`web_search` 参数提取 | `web_fetch` 取 `arguments.url`；`web_search` 取 `arguments.query` |
| `launch-CI2b2JVZ.js` | `ov`（`webFetch` 定义）、`cv`（`webSearch` 定义）、`K_`（`search` 定义） | 工具名匹配与状态文案：`Fetching <host>` / `Fetched <host>` / `Fetching a page` / `Fetched a page`；`Searching the web for "<query>"` / `Searched the web for "<query>"` / `Searching the web` / `Searched the web`；`Searching "<pattern>"` / `Searched "<pattern>"` / `Searched "<pattern>", no matches` |
| `useWebSocketTransport-B_zITPWP.js` | `Ive = { maxChars: 1200, maxLines: 18 }`（导出为 `Rrt`） | 输出预览上限：1200 字符、18 行 |
| `StartupPermissionPrompt-B3VSX06M.js` | `mn`（通用详情面板） | 面板外壳 `mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default`、字段 `dl`（`dt` 标签 + `dd` 值，等宽 `font-mono text-code-block`）、内容区 `data-testid="tool-call-output"`、空态 `text-body-ui leading-body-ui text-muted`、原始输出按钮 `aria-label={rawTitle}` |

## 2. 原版工具名（bundle grep 确认）

`launch-CI2b2JVZ.js` 的 `match:{names:[...]}` 注册表：

| 类别 | 原版工具名 | 说明 |
|---|---|---|
| 搜索 | `search`、`lsp`、`lexical_code_search`、`semantic_code_search` | `K_`（`id:\`search\``）；`lsp` 显示 `Looking up symbols`；其余取 `arguments.pattern` 或 `arguments.query` |
| 文件列举 | `glob` | 搜索渲染器 `NI`/`xce` 以 `toolName.toLowerCase() === 'glob'` 区分：字段显示 `Query`、空态 `No matches`、原始标题 `Raw glob output`、结果 `No files found` 隐藏 |
| 网页抓取 | `web_fetch` | `ov`（`id:\`webFetch\``），取 `arguments.url`，`new URL(url).host` 作为 host |
| 网页搜索 | `web_search` | `cv`（`id:\`webSearch\``），取 `arguments.query` |

说明：原版没有 `grep` / `search_files` / `find` / `list_dir` / `list_files` / `ls` 的独立注册项；`list_dir` 等列目录能力在原版归入 `view`/`show_file`（`Listed <path>`）。为满足 R4-09 的兼容映射，重建版在搜索卡片中额外接受这些别名（见 §4 差异）。

## 3. 原版逐字文案

搜索卡片：

- 行标题：`Searched` + pattern/query（缺失时 `pattern missing`）；运行中尾部 `…`
- 字段标签：`Pattern`（有 `pattern` 时）、`Query`（仅有 `query` 时）、`Path`（规范化后不为 `.`）、`Glob`（有 `glob` 参数）
- 展开空态：运行中 `Searching...`、失败 `No error details`、glob `No matches`、其它 `No results`
- 原始输出按钮/标题：`Raw glob output`、`Raw search output`
- 结果隐藏文本：`No files found`、`No matches found.`
- 截断提示：`+${n} more line` / `+${n} more lines`
- 测试属性：`data-testid="search-tool-call"`、`data-a11y-chat-announcement="code-search"`（失败时 `tool-call`）
- 状态聚合文案（同 chunk）：`Searched` + query / `Fetched` + page / `Searched the web` + query

Web 卡片：

- `web_fetch`：`Fetching <host>` / `Fetched <host>`；无 host 时 `Fetching a page` / `Fetched a page`
- `web_search`：`Searching the web for "<query>"` / `Searched the web for "<query>"`；无 query 时 `Searching the web` / `Searched the web`
- 状态聚合：`Fetched page` / `Fetched pages`、`Searched the web` / `Searched the web N times`

## 4. 重建映射与差异

重建文件：

- `frontend/src/features/conversation/SearchTools.tsx` — `SearchTool({ message, className }: ToolCardProps)`
- `frontend/src/features/conversation/WebTools.tsx` — `WebTool({ message, className }: ToolCardProps)`
- `ToolCardProps` / `ConversationMessage` 来自 `./types`（由 w4-conv-types 定义）。

搜索卡片（`SearchTool`）：

- 工具名映射：`glob`、`find`、`find_files`、`list_dir`、`list_files`、`ls` 视为文件列举模式（`No matches`、`Raw glob output`、`No files found` 隐藏）；其余（`search`、`grep`、`search_files`、`lsp`、`lexical_code_search`、`semantic_code_search`）视为搜索模式。原版仅 `glob` 属于列举模式，其余别名为兼容扩展。
- 参数解析：`arguments` 兼容对象或 JSON 字符串；读取 `pattern`、`query`、`path`、`glob`。`path` 去除首尾盘符/`./` 前导相对片段，值为 `.` 时不展示 Path 字段。
- 结果解析：`result` 兼容字符串、`{ output | content | text | result }`、`{ error }` 与嵌套对象，错误文本优先取 `error`；逐字移植原版 `hce`/`gce`/`yce`：`file:line:text` 命中行高亮（`text-default`），上下文行（`file-line-text`）弱化（`text-muted`），`--` 分隔 hunk，纯文件行作为分组标题，最多展示 18 行并显示 `+N more lines`。
- 无匹配文本 `No files found` / `No matches found.` 从结果中隐藏并落到空态文案。
- 失败自动展开并显示 `tool-call-error-preview`；原始输出按钮以 `aria-label="Raw search output"` / `"Raw glob output"` 切换内联原始文本（原版为对话框，差异：重建版为内联切换）。
- 当结果无法解析出任何文件分组时，回退为等宽 `<pre>` 展示原文（原版内容渲染器返回 `null` 会隐藏内容，差异）。
- 原版 Pattern 以 regexp 代码高亮 `Cs`（shiki）渲染；重建版用 `<code>` 等宽样式，不做语法着色（差异）。

Web 卡片（`WebTool`）：

- 工具名映射：`web_fetch`、`fetch_url`、`fetch`、`browse_page`、`open_page` 为抓取模式；`web_search`、`search_web` 为搜索模式。原版仅 `web_fetch` / `web_search`，其余为兼容别名。
- 行标题逐字使用原版 `words` 文案（见 §3），运行中带 spinner 与 `…`；失败/取消 `Failed`/`Cancelled`，成功 `Completed`。
- 参数解析：`arguments` 兼容对象或 JSON 字符串；`web_fetch` 读 `url`，`web_search` 读 `query`；host 用 `new URL(url).host` 提取（无协议时回退 `Fetching a page` / `Fetched a page`）。
- `web_fetch` 展开：`URL` 字段（http/https 时渲染为可点击外链）；结果若为 JSON/对象且含 `title`/`url`/`content|text|markdown|body`，展示 `Title` 字段与内容预览；内容超过 1200 字符截断并提供 `Show more` / `Show less`；空态 `Running...` / `No error details` / `No content`。
- `web_search` 展开：`Query` 字段（缺失 `query missing`）；结果若为 JSON/对象且含 `results|items|organic_results|webResults` 数组，逐条展示标题（链接）、URL、摘要；否则展示原文预览并应用 1200 字符截断；空态 `Running...` / `No error details` / `No results`。
- 错误/超时：失败或 `success === false` 时展示错误文本；`result.timeout`/`timedOut` 或错误文本匹配 `timeout`/`timed out` 且无错误文本时显示 `Request timed out`。
- 差异（原版无、按任务要求补齐）：原版 Web 工具仅使用通用详情面板（字段 + 等宽输出 + 原始输出对话框），没有页面标题/摘要结构化渲染、没有外链、没有 `Show more` 按钮；重建版增加结构化结果展示与外链，同时保留原文输出回退与逐字标题文案。
- 测试属性：原版没有 Web 专属 testid；重建版使用 `data-testid="web-tool-call"`、`data-tool-kind="web-fetch" | "web-search"`、`data-a11y-chat-announcement="tool-call"`，内部沿用 `tool-call-status` / `tool-call-output` / `tool-call-error` / `tool-call-error-preview`（差异已在子系统文档记录）。

## 5. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

`ToolCardProps` 由并行任务 w4-conv-types 定义；在 types.ts 尚未合入时，本地类型检查需先具备该接口。
