# R56 调研 — 搜索（grep/glob/find）与 Web（fetch/search）工具卡片还原

关联任务：R5-06（`feat/r5-06-search-web`）。源切片：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
本文件记录第五轮按原版 bundle 逐字核对搜索与 Web 工具卡片得到的依据、实现与差异。

## 1. 原版依据

| 源文件 | 符号 / 位置 | 核对结论 |
|---|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | `bce`（`search-tool-call` 外层行） | 外层 `div[data-testid="search-tool-call"]`，`data-a11y-chat-announcement` 为失败 `tool-call`、其余 `code-search`；标题 `Searched` + `pattern ?? query`（缺失 `pattern missing`，`max-w-[250px] truncate`）；失败时图标为危险色，否则 `ZD` 工具图标（搜索/glob 走 `wh` 搜索图标）；`tO()` 初始展开状态 |
| `useConversationTaskOpener-Bff7rtj7.js` | `xce`（展开面板） | 工具名 `toLowerCase() === 'glob'` 进入列举模式；字段顺序与文案：`Pattern`（`pattern`，非 glob 时 regexp 代码高亮）/ `Query`（仅 `query`）/ `Path`（`path` 规范化为非 `.`）/ `Glob`；空态：`Searching...`、`No error details`、glob `No matches`、其它 `No results`；原始输出标题：`Raw glob output` / `Raw search output`；失败文本 `error?.trim() \|\| result?.trim() \|\| 'No error details are available.'`；`renderContentActionsInHeader: true`；页脚 `JD`（tool-call-meta） |
| `useConversationTaskOpener-Bff7rtj7.js` | `c2` / `hce` / `gce` / `yce` / `_ce` / `vce` | 结果解析：`^(.+?):(\d+):` 收集文件名，行解析兼容 `file:line:text`（命中，`text-default`）与 `file-line-text`（上下文，`text-muted`），`--` 分隔 hunk，含 `/` 或 `\` 且无空白的行作为文件分组标题；容器 `max-h-72 overflow-auto px-3 py-2 font-mono text-code-block leading-code-block`；分组 `min-w-0 space-y-2`；文件标题 `truncate pr-20 text-body-small text-muted`；行 `flex gap-3 whitespace-pre`，行号 `shrink-0 select-none text-right tabular-nums text-disabled`；截断上限 `wi.maxLines = 18`（`useWebSocketTransport-B_zITPWP.js` 中 `maxLines: 18`），超出显示 `+{n} more line(s)`（`mt-2 text-body-small text-disabled`） |
| `useConversationTaskOpener-Bff7rtj7.js` | `uce` | `No files found` 与 `No matches found.` 视为无匹配，内容清空走空态 |
| `useConversationTaskOpener-Bff7rtj7.js` | `ZD` / `QD` / `$ie` / `Qie` | 工具行图标：失败为危险色错误图标；`web_search` 映射搜索图标 `wh`；`web_fetch` 在 https 源上取 `${origin}/favicon.ico`，失败回落地球图标 |
| `launch-CI2b2JVZ.js` | `ov`（`id: webFetch`，`web_fetch`） | 参数 `arguments.url`，`new URL(url).host` 作为 host；文案 `Fetching <host>` / `Fetched <host>`，无 host 时 `Fetching a page` / `Fetched a page`；详情首项 `fields` 展示 URL，其后为输出/错误 |
| `launch-CI2b2JVZ.js` | `cv`（`id: webSearch`，`web_search`） | 参数 `arguments.query`；文案 `Searching the web for "<query>"` / `Searched the web for "<query>"`，无 query 时 `Searching the web` / `Searched the web` |
| `launch-CI2b2JVZ.js` | `K_`（`id: search`） | 原版搜索工具名为 `search` / `lsp` / `lexical_code_search` / `semantic_code_search`，取 `arguments.pattern` 或 `arguments.query`；`glob` 由搜索渲染器按工具名区分 |
| `StartupPermissionPrompt-B3VSX06M.js` | `mn`（通用详情面板） | 面板 `mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default`；头部 `flex justify-between gap-3`、`dl.min-w-0.space-y-2`；内容区 `data-testid="tool-call-output"`，空态 `text-body-ui leading-body-ui text-muted`；原始输出按钮 `aria-label={rawTitle}` |

### 关于“N results”文案

原版 bundle 中不存在 `"N results"` 形式的搜索卡片结果计数文案（`grep -l` 全部 `*.js` 无命中）。
原版计数只出现在两处：搜索卡片截断提示 `+N more line(s)`，以及分组摘要 `Searched N queries` / `Fetched N pages`。
因此卡片严格沿用原版逐字 `No results` / `No matches` 与 `+N more lines`，不新增 `N results` 文案。

### 关于原版 Web 卡片结构

原版 `web_fetch` / `web_search` 在 `launch-CI2b2JVZ.js` 只注册了工具描述符（`words` 文案、`detail` 的 `fields` 或输出/错误），
未定义专属的搜索结果列表 DOM；通用详情面板以字段 + 等宽输出（`maxChars: 1200`）呈现。
重建版按任务要求补齐结构化结果展示（标题/URL/摘要、外链、超时文案），同时保持标题文案与原版逐字一致。

## 2. 重建实现

文件：

- `frontend/src/features/conversation/SearchTools.tsx` — `SearchTool`（具名 + 默认导出）
- `frontend/src/features/conversation/WebTools.tsx` — `WebTool`（具名 + 默认导出）

两者仅依赖 `./icons`、`./format`、`./types`（`ToolCardProps`）与 React，不引用外部状态或后端。
面板外壳为本文件内的本地等效实现（并行任务 `ToolCardShell` 合入前未引用它）。

### 搜索卡片（`SearchTool`）

- 容器：`data-testid="search-tool-call"`，`data-a11y-chat-announcement` 失败 `tool-call`、否则 `code-search`。
- 标题行：搜索图标（失败切换为 `ToolIcon` + `text-danger`，尺寸 12，对应原版 `ZD`）、`Searched` 与 `pattern || query || 'pattern missing'`
  （`min-w-0 max-w-[250px] truncate`）、运行中 `…`、状态 chip、时间戳、chevron；展开按钮带 `data-disclosure-row-button`。
- 参数解析：`arguments` 兼容对象或 JSON 字符串（`parseRecord`），读取 `pattern`、`query`、`path`、`glob`；
  `path` 统一 `/`、去掉 `./` 与前导 `/`，值为 `.` 时隐藏 Path 字段。
- 工具名模式：`glob`、`find`、`find_files`、`list_dir`、`list_files`、`ls` 走列举模式（`No matches` / `Raw glob output` / 隐藏 `No files found`）；
  其余（`grep`、`search` 等）走搜索模式。原版仅 `glob` 为列举模式，其余为兼容别名。
- 展开面板：`dl` 字段（`Pattern` / `Query` / `Path` / `Glob`），`pattern` 且非列举模式时使用等宽 `<code>`（原版 regexp shiki 高亮，重建用 `text-default`）；
  头部右侧 `Raw glob output` / `Raw search output` 切换按钮（`aria-label` / `title` / `aria-pressed`）。
- 结果解析：`result` 兼容字符串、`{ output | content | text | result }`、`{ error }` 与嵌套对象；
  逐行移植原版 `hce`/`gce`/`yce`：命中行 `text-default`、上下文行 `text-muted`、`--` 分隔 hunk、文件分组标题 `truncate pr-20 text-body-small text-muted`、
  行号 `tabular-nums text-disabled`、最多 18 行、超出 `+N more line(s)`。
- 无匹配 `No files found` / `No matches found.` 清空内容走空态 `No results` / `No matches`。
- 运行中 `Searching...`；失败自动展开，取 `error || output` 作为错误文本，空态 `No error details`，折叠时显示 `tool-call-error-preview`。
- 无法解析出分组时回退等宽 `<pre>` 原文（兼容非 grep 输出）。

### Web 卡片（`WebTool`）

- 容器：`data-testid="web-tool-call"`，`data-tool-kind="web-fetch" | "web-search"`，`data-a11y-chat-announcement="tool-call"`。
- 标题行：`ToolIcon`（失败 `text-danger`）、原版逐字标题：
  `web_search` → `Searching/Searched the web for "<query>"`（无 query 时 `Searching/Searched the web`）；
  `web_fetch` → `Fetching/Fetched <host>`（无 host 时 `Fetching/Fetched a page`）；运行中 `…`、状态 chip、时间戳、chevron。
- 参数解析：`arguments` 兼容对象或 JSON 字符串；`web_search` 读 `query|q|search_query|text`；`web_fetch` 读 `url|uri|href|link`，
  host 用 `new URL(url).host` 提取。
- `web_search` 展开：`Query` 字段（缺失 `query missing`）；结果兼容 `{ results | items | organic_results | webResults | web_results }` 数组或 JSON 数组字符串，
  逐条展示标题（http/https 时为新窗口外链）、URL、摘要；无结构化结果时展示原文并在 1200 字符处截断 + `Show more` / `Show less`；
  空态 `Running...` / `No error details` / `No results`。
- `web_fetch` 展开：`URL` 字段（http/https 时外链）；结果对象（含嵌套 `result`）若含 `title`/`url`/`content|text|markdown|body|output`，
  展示 `Title` 字段与内容预览；内容超过 1200 字符截断 + `Show more` / `Show less`；空态 `Running...` / `No error details` / `No content`。
- 失败/超时：失败时自动展开并展示错误文本（`result.error` 或 `result` 字符串，空则 `No error details` / `Request timed out`）；
  超时判定：`result.timeout === true`、`result.timedOut === true`、`result.code|status|reason` 含 `timeout`，或错误文本匹配 `timed out|timeout`。

## 3. 与原版的差异

| 项 | 原版 | 重建版 |
|---|---|---|
| `ToolCardShell` | 原版通用 `mn`（`ui/tool-details`） | 并行任务未合入时本地内联等效面板；类名沿用 `rounded-medium border border-muted bg-default`、`tool-call-output`、`px-3 py-2` 等 |
| 状态显示 | 行内图标 + 失败危险色，无状态 chip/时间戳 | 增加 `tool-call-status` chip 与 `formatTimestamp` 时间，与重建版其它卡片一致 |
| Pattern 高亮 | shiki regexp 着色 | 等宽 `<code class="text-default">` |
| 原始输出 | 对话框（`Ht`） | 头部右侧内联切换按钮（`aria-label` 保持原版标题） |
| 搜索别名 | 原版仅 `search`/`glob`/`lsp`/`lexical_code_search`/`semantic_code_search` | 兼容 `grep`/`find`/`find_files`/`list_dir`/`list_files`/`ls`/`search_files` 等 |
| 搜索结果计数 | 原版无 `N results`，仅 `No results` 与 `+N more lines` | 保持原版逐字，不新增计数字样 |
| Web 结构化结果 | 原版为 `fields` + 等宽输出，无结果列表 DOM | 增加标题/URL/摘要列表、外链、1200 字符截断、`Show more`、超时文案 |
| Web 专属 testid | 原版无 | 新增 `web-tool-call` / `data-tool-kind` |

## 4. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

## 5. R6-03 干净卡片收敛

原版复核文件（只读）：`useConversationTaskOpener-Bff7rtj7.js`（`bce`/`xce` 搜索卡、`Az`/`jz` 通用卡、`ZD` 图标、
`mn` 详情面板）、`useWebSocketTransport-B_zITPWP.js`（`Ive={maxChars:1200,maxLines:18}`、`Rve` 夹紧、`pa`/`Ime` MCP/通用标题）、
`launch-CI2b2JVZ.js`（`ov` webFetch、`cv` webSearch 文案）、`Conversation-DTjFx5aJ.js`（时间线壳层，无卡片渲染）、
`StartupPermissionPrompt-B3VSX06M.js`（`un` 折叠行、`mn` 详情面板、`Ht` Raw 按钮）、
`mcpElicitation-DL28TcbS.js`（仅 MCP elicitation 表单，与搜索/Web 卡片无关）。

原版触发行为「图标 + 标题/上下文」，没有状态胶囊、时间戳、chevron，也不因失败自动展开、不在折叠行下方渲染
错误预览段落。本次从 `SearchTool` 与 `WebTool` 中删除重建版新增的 `StatusChip`（`tool-call-status`）、
`formatTimestamp` 时间戳、`ChevronRightIcon`、折叠态 `…`、失败自动展开的 `useEffect` 与 `tool-call-error-preview`
段落。保留：搜索 `Pattern/Query/Path/Glob` 字段（原版 `xce` 有）、`Raw search/glob output` 切换、结果文件/行/片段；
Web 的 URL/标题/内容摘要与搜索结果列表；失败时展开面板内以 `text-danger` 展示错误正文。
编辑按钮/展开面板 `tool-call-output`、`search-tool-call`、`web-tool-call`、`data-tool-kind` 等 testid 不变。
