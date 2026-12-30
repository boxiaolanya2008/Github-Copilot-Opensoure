# Subsystem 54 — 会话搜索与 Web 工具卡片（Search / Web Tool Cards）

调研记录：[../research/54-conv-tool-search.md](../research/54-conv-tool-search.md)。

## 职责

在会话时间线中渲染搜索类（`search` / `glob` / `grep` / 文件列举 / 代码搜索）与 Web 类（`web_fetch` / `web_search`）工具调用卡片：折叠/展开、运行中状态、错误/超时状态、结构化结果与原始输出、原版逐字文案。

仅前端；不修改后端命令与共享协议。

## 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `frontend/src/features/conversation/SearchTools.tsx` | `SearchTool`（具名+默认） | 搜索/文件列举卡片：`Searched <pattern>` 行、Pattern/Query/Path/Glob 字段、grep 结果分组与行号高亮、18 行截断、无匹配空态、原始输出切换 |
| `frontend/src/features/conversation/WebTools.tsx` | `WebTool`（具名+默认） | 网页抓取/网页搜索卡片：`Fetching/Fetched <host>`、`Searching/Searched the web for "<query>"`、URL/Query/标题/结构化搜索结果、1200 字符预览截断、错误/超时与空态 |
| `docs/research/54-conv-tool-search.md` | — | 原版依据、工具名映射表、逐字文案、解析规则与差异 |
| `docs/subsystems/54-conv-tool-search.md` | — | 本文件 |

## 契约

```ts
import type { ToolCardProps } from './types'; // 由 w4-conv-types 定义：{ message: ConversationMessage; className?: string }

export function SearchTool({ message, className }: ToolCardProps): JSX.Element;
export function WebTool({ message, className }: ToolCardProps): JSX.Element;
```

- `message.arguments` / `message.result` 兼容对象或 JSON 字符串。
- 状态判定：运行中 `status` 为 `running`/`streaming`；失败 `status` 为 `failed`/`error` 或 `success === false`；取消 `status` 为 `cancelled`/`interrupted`。失败时自动展开并显示错误预览。
- 卡片根节点：`SearchTool` 为 `div[data-testid="search-tool-call"][data-a11y-chat-announcement="code-search"|"tool-call"]`；`WebTool` 为 `div[data-testid="web-tool-call"][data-tool-kind="web-fetch"|"web-search"][data-a11y-chat-announcement="tool-call"]`。二者均不重复渲染外层 `tool-call-row` / `tool-call-list-item`，由工具调用行容器负责。`className` 应用到根节点。

## 工具名映射

| 卡片 | 原版工具名 | 兼容扩展名 | 模式 |
|---|---|---|---|
| `SearchTool` | `search`、`lsp`、`lexical_code_search`、`semantic_code_search`、`glob` | `grep`、`search_files`、`find`、`find_files`、`list_dir`、`list_files`、`ls` | `glob` 及列举类别名进入列举模式（`No matches`、`Raw glob output`、隐藏 `No files found`）；其余进入搜索模式 |
| `WebTool` | `web_fetch`、`web_search` | `fetch_url`、`fetch`、`browse_page`、`open_page`、`search_web` | 抓取 / 搜索 |

## 原版逐字文案

- 搜索行：`Searched`、`pattern missing`；字段 `Pattern` / `Query` / `Path` / `Glob`；空态 `Searching...` / `No error details` / `No matches` / `No results`；原始输出 `Raw glob output` / `Raw search output`；隐藏结果 `No files found` / `No matches found.`；截断 `+N more line(s)`。
- Web 行：`Fetching <host>` / `Fetched <host>` / `Fetching a page` / `Fetched a page`；`Searching the web for "<query>"` / `Searched the web for "<query>"` / `Searching the web` / `Searched the web`；空态 `Running...` / `No error details` / `No content` / `No results`；`query missing`、`url missing`、`Request timed out`（重建补充）。

## 结果解析

搜索：移植原版 `hce`/`gce`/`yce`。按 `/^(.+?):(\d+):/` 收集已知文件，逐行按最长文件前缀匹配 `file:line:text`（命中）或 `file-line-text`（上下文），`--` 重置 hunk，含 `/`/`\` 且无空白的行作为文件分组，最多渲染 18 行并显示 `+N more lines`；无法解析时回退等宽原文。

Web：`web_fetch` 解析 JSON/对象结果中的 `title`/`url`/`content|text|markdown|body`；`web_search` 解析 `results|items|organic_results|webResults|web_results` 数组项（`title`/`url|link|href`/`snippet|description|content|text|summary`）；均回退 `extractOutput` 的字符串/AST 结果，预览超过 1200 字符时截断并提供 `Show more` / `Show less`。

## 与原版差异

- 搜索别名、Web 别名均为兼容扩展；原版注册表只有 §工具名映射 中的"原版工具名"。
- 搜索 Pattern 原版用 shiki regexp 高亮，重建版使用等宽 `<code>`。
- 原始输出在原版为图标按钮 + 对话框，重建版为带 `aria-label` 的文本按钮 + 内联切换。
- 搜索输出无法解析为分组时原版内容渲染器返回空，重建版回退显示原文。
- 原版 Web 工具使用通用详情面板；重建版按任务要求增加页面标题、结构化搜索结果、外链与 `Show more` 截断，并补充 `web-tool-call` testid（原版无专属 testid）。

## 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```
