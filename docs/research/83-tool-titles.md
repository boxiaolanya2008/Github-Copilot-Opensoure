# R83 调研 — 工具调用标题与参数摘要（toolTitles）

源切片目录（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`。
本文件记录第八轮 R8-12 的原版依据：工具头部标题（动作 + 参数摘要/描述）、折叠态单行摘要（`$ command`）、
流式 partial 参数解析，以及重建 `toolTitles.ts` 与 `ToolCallRow.tsx` 的对照关系。

## 1. 来源切片

| 源文件 | 关键符号/位置 | 内容与结论 |
|---|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | `Hj(e,t)`（约 209KB） | 通用参数摘要：`query`/`title`/`body` 优先返回裸值；`canvasId` humanize；其余取第一个标量字段 `${key}: ${value}`。`google_workspace`/`image_generation`/`web_search`/`web_fetch`/`open_canvas`/`list_canvas_capabilities`/`invoke_canvas_action`/`send_canvas_command` 有专门分支 |
| `useConversationTaskOpener-Bff7rtj7.js` | `zj(e)`（约 209KB） | 通用名称 humanize：`_`/`-` 替换为空格、trim、首字母大写（`list_dir` → `List dir`） |
| `useConversationTaskOpener-Bff7rtj7.js` | `Rj(e,t)`（约 209KB） | 按键顺序取第一个非空字符串参数 |
| `useConversationTaskOpener-Bff7rtj7.js` | `sO(e,t)` / `iO`（约 58KB–64KB） | Bash 行：`description` trim 后首字母大写，缺失时 `Bash`；`powershell` 工具语言为 `powershell`；折叠态命令预览 `max-w-[250px] truncate font-mono text-code-inline text-disabled`；展开体 `$ ` + 命令 |
| `useConversationTaskOpener-Bff7rtj7.js` | `ZD`（约 52KB） | 图标按规范化工具名分支：`bash/read_bash/...` 终端、`view` 文件、`edit`/`create` 文件、`apply_patch` 补丁、`search` 搜索、`task/read_agent` agent 图标 |
| `useConversationTaskOpener-Bff7rtj7.js` | `Dj`/`Ml`/`Ol`（约 201KB） | 运行中预览标签优先 `progressMessage`，否则 `Ml(toolCall)` 或 `Ol(toolName, arguments)`（标题/摘要来源） |
| `launch-CI2b2JVZ.js` | `Pg(...)` 工具描述符表（约 98KB–120KB） | 原版工具标题词汇：`read`（`view`/`show_file`）→ `Reading/Read <path>`、目录模式 `Listing/Listed <path>`；`shell` → `description` 或 `Running a command`/`Ran a command`；`edit` → `Editing/Edited <file>`、创建 `Creating/Created <file>`；`apply_patch` → `Editing/Edited <file>` 或 `N files`；`search` → `Searched "<pattern>"`（无匹配追加 `, no matches`）；`web_fetch` → `Fetched <host>`；`web_search` → `Searched the web for "<query>"`；`plan`（`update_todo`）→ `Updated plan`；`skill` → `Loaded skill <name>`；`agent` → `Running N agents` |
| `launch-CI2b2JVZ.js` | `Qg`/`$g`/`o_`/`cy`（约 96KB–130KB） | 通用 `facts.label`、`facts.doing`、`facts.said`：运行中用 `doing`，结束后用 `said ?? done ?? label`；`label` 来自 `ci(name,args)` 或 humanize 工具名 |
| `launch-CI2b2JVZ.js` | `Fv`/`Iv`（约 118KB） | 汇总动词：`Edited file(s)`、`Created file(s)`、`Read file(s)`、`Listed folder(s)` |
| `Conversation-DTjFx5aJ.js` | 列表容器 `He`/row 点击委托 | 头行按钮 `data-disclosure-row-button` + `aria-expanded`；标题与摘要位于按钮内 |
| `useWebSocketTransport-B_zITPWP.js` | 工具别名 `kfe`、标题词汇 `Yme`/`Vme`、查看类 `uhe`/`Qme`/`phe` | 未知工具标题由通用 humanize 生成；`list_dir` 不属于内置别名，走通用标题 `List dir` |
| `ConversationLoadingRow-DKNSjd_p.js` | `ot(e,t)`（约 17.5KB） | 思考耗时：`Thought for ${e===null||t===null||t<=e?1:Math.max(1,Math.floor((t-e)/1e3))}s`，与 `format.ts` 的 `formatThoughtDuration`/`formatDurationMs` 一致 |

## 2. 标题/摘要规则（toolTitles.ts）

`parseToolArguments(args, content)` 兼容三类输入：

- 对象：直接使用。
- 完整 JSON 字符串（来自 `message.arguments` 或 `content`）：`JSON.parse`。
- 流式 partial JSON 字符串：`parsePartialArguments` 用 `"key": "value"|true|false|number` 正则回收已到达字段，直到 JSON 完整。

`describeToolCall(toolName, args)` 返回 `{ label, summary, command, path, titleAttr }`：

| 工具（规范化键，`_`/空格等价） | label 模板 | summary（折叠/头行单行摘要） | 原版依据 |
|---|---|---|---|
| `list_dir`/`list_directory`/`list_files`/`ls`/`dir` | `List dir`；有 `description`/`explanation`/`title` 时为 `List dir: <description>` | `path: <path>`（无 path 时回退 `Hj` 摘要）；截图 #20 `List dir: workspace root`、#21 `List dir path: repos` | `Vme`/`zj` 通用 humanize + `Hj` 参数摘要（原版无 `list_dir` 内置项） |
| `git_status`/`git`/`gitstatus` | `Git status`；有描述时 `Git status: <description>`（如 `Git status: check branch and working tree`） | 无描述时 `Hj` 摘要 | `Hj` + 通用 `label: description` 形态 |
| `view`/`read`/`read_file`/`show_file`/`open_file`/`cat`/`inspect` | `View <path>` | 空（无 path 时回退 `View unknown file` 由 `ToolCallRow` 兜底） | `read` 描述符 `words`（`Read <path>`）+ `Hj` |
| `create`/`write`/`write_file`/`create_file` | `Create <path>` | 空 | `edit` 描述符 `Creates` → `Creating/Created <file>` |
| `edit`/`replace`/`edit_file`/`str_replace*`/`patch` | `Edit <path>` | 空 | `edit` 描述符 `Editing/Edited <file>` |
| `delete`/`delete_file`/`remove`/`rm`/`unlink` | `Delete <path>` | 空 | `edit` 动词组 `Delete`（`x_`） |
| `bash`/`shell`/`terminal`/`command`/`run_command`/`execute`/`cmd` | `capitalize(description)`，缺失 `Bash` | `$ <首行命令，截断 60 字符>` | `sO` `displayLabel` + 命令预览 + 展开体 `$ ` |
| `powershell` | `capitalize(description)`，缺失 `PowerShell` | `$ <command>` | `sO` powershell 分支 |
| `grep`/`glob`/`search`/`find`/`code_search` 等 | `Searched "<pattern>"`，无 pattern 为 `Searched`；`lsp` 为 `Looked up symbols` | 若参数含 `path`/`directory`/`glob` 则输出 | `search` 描述符 `words` |
| `web_fetch`/`fetch_url`/`fetch_webpage` | `Fetched <host>`，无 url 为 `Web fetch` | 完整 URL | `webFetch` 描述符 `words` |
| `web_search`/`search_web` | `Searched the web for "<query>"`，无 query 为 `Searched the web` | 空 | `webSearch` 描述符 `words` |
| `update_plan`/`update_todo`/`todo_write`/`write_todos` | `Updated plan` | `N step(s)`（有 `plan`/`todos` 数组时） | `plan` 描述符 `Updated plan` |
| `apply_patch` | 单文件 `Edit <path>`；多文件 `Apply patch`；补丁文本解析 `*** Update/Add/Delete File:` | 多文件 `N files` | `applyPatch` 描述符 `words` / `N files` |
| `mcp__<server>__<tool>` / `mcp_*` / `mcp` | `Mcp: <Server> · <Tool>`（单段则 `Mcp <name>`） | `Hj` 摘要 | 通用 humanize（原版 MCP 工具无内置词汇，走 generic `label`） |
| 其他未知工具 | humanize 工具名（`_`/`-`/`.`/`/` → 空格，首字母大写）；有描述追加 `: <description>` | `Hj` 摘要：`query`/`title`/`body` → `canvasId` → 首个标量 `key: value` | `zj` + `Hj` |

思考耗时 `Thought for Ns` 由 `format.ts` 的 `formatThoughtDuration` / `formatDurationMs` 生成，对应原版 `ot(e,t)`；
本轮未改动其行为，仅核对一致。

## 3. ToolCallRow 接入

- 通用与变体分支均调用 `describeToolCall(toolName, args)`，`args` 由 `parseToolArguments` 解析（对象/JSON/流式 partial）。
- 保留 `renderRegisteredTool` 优先：已注册的专用卡片（`ViewTool`、`WriteFileTool`、`BashTool`、`SearchTool`、`WebTool`、
  `DiffToolCard`、`PlanToolCard`、`McpToolCard` 等）继续自行渲染，不经过 `ToolCallRow` 标题。
- 保留全部既有 testid：`bash-tool-call`、`edit-tool-call`、`search-tool-call`、`view-tool-call`、`generic-tool-call`、
  `tool-call-row`、`tool-call-list-item`、`tool-call-result`、`tool-call-meta` 等；`variantOf` 的 Bash/Edit/Search/View 分组不变。
- Bash 折叠态预览改为 `describeToolCall(...).summary`（`$ command`），与任务要求的参数单行摘要一致；
  通用分支的摘要不再因运行时隐藏，便于 `List dir path: repos` / `Git status: ...` 在流式状态即可见。

## 4. 差异与取舍

| 项目 | 原版 | 重建 |
|---|---|---|
| 标题时态 | `launch` 描述符区分 `running`（`Reading`/`Listing`/`Editing`）与 `done`（`Read`/`Listed`/`Edited`） | `describeToolCall` 输出单一稳定标签（`View`/`Create`/`List dir`/`Searched`），由 `ToolCallRow` 的状态 chip 表达运行/失败态 |
| `list_dir` | 原版无内置描述符，走通用 `Vme` → `List dir` + `Hj` 摘要 `path: .` | 通用标签 `List dir` + `path: <path>`；若带 `description` 则 `List dir: <description>`，覆盖截图 #20/#21 两种形态 |
| `git_status` | 原版前端无专用描述符（`git_status` 属后端 RPC `get_git_status`） | 按 `label: description` 规则输出 `Git status: check branch and working tree` |
| `View` 路径 | 原版 `read` 显示传入路径 | 显示完整 `path`（不再只取 basename），对应截图 `View <path>` |
| 多文件 `apply_patch` | 原版 `N files` + 单文件 `Edit <file>` | 同规则，另从补丁文本 `*** Update/Add/Delete File:` 提取文件名 |
| partial JSON | 原版流式由 `ed(arguments)` 解析，partial 阶段参数可能为空 | 增加 `parsePartialArguments` 回收已到达的字符串/标量字段，流式期间标题也能显示路径/命令 |

## 5. 验收

- `toolTitles.ts` 导出 `describeToolCall`、`parseToolArguments`、`parsePartialArguments`、`readArgumentString`、
  `humanizeToolName`、`summarizeToolArguments`、`ToolTitleInfo`。
- `npx tsc --noEmit -p frontend/tsconfig.json` 通过。
- `npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts tests/r6-tool-cards-clean.test.ts` 通过。
