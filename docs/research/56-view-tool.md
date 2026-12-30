# 56 — 目录/文件查看工具卡片（list_dir / view / read_file）原版调研（R5-03）

本文记录原版 Copilot 桌面端提取产物（`github-app-no-soure/files/github-exe-extracted/assets/`）中
“查看文件 / 列出目录”工具卡片的实际实现依据、DOM、文案与启发式规则，以及重建实现
（`frontend/src/features/conversation/ViewTool.tsx`、`ReadFileTool.tsx`、`toolRegistry.tsx`）的对应关系与差异。
原版文件仅作为只读数据用于取证。

## 1. 原版代码位置与关键符号

| 原版符号 | 文件 | 作用 |
|---|---|---|
| `Qce`（`view-tool-call` 卡片） | `useConversationTaskOpener-Bff7rtj7.js` | 查看类工具卡片（memo），读取 `D2` 解析结果，渲染折叠行头 `MT` 与展开体 `O2`→`k2` |
| `D2(toolCall, sessionId, allowDir)` | `useConversationTaskOpener-Bff7rtj7.js` | 解析参数/结果，得到 `filePath`/`filename`/`displayPath`/`content`/`isDir`/`rangeLabel`/`emptyMessage` 等 |
| `k2(view)` | `useConversationTaskOpener-Bff7rtj7.js` | 展开体：头部 `OT`、截断提示 `x2`、元信息 `JD`，装入通用折叠容器 `_T` |
| `_T` / `OT`（导出名 `g` / `u`） | `StartupPermissionPrompt-B3VSX06M.js` | 通用工具输出容器（`tool-call-output`、`tool-call-meta`、空态、`max-h-44` 截断与 `Show more` 链接）与文件头（文件夹/文件图标 + `filename` + `:range`） |
| `nr` / `tr` / `er` | `StartupPermissionPrompt-B3VSX06M.js` | `nr` = 文件头（可点击打开）；`tr` = 图标（`isDir` 时目录图标，否则文件图标）；`er` = `filename` + `:range` 文本 |
| `mn`（`_T` 的本地名） | `StartupPermissionPrompt-B3VSX06M.js` | `data-testid="tool-call-output"`、`max-h-44`、空态 `emptyMessage`、错误 `text-danger`、`Show more` 截断 |
| `uhe`（作为 `sl` 导入） | `useWebSocketTransport-B_zITPWP.js` | 目录判定启发式：`uhe(content, path)` |
| `Qme`（作为 `Fd` 导入） | `useWebSocketTransport-B_zITPWP.js` | 内容归一化：去掉 ≥80% 行存在的行号前缀 `/^\s*\d+[→|:.] ?/` |
| `phe`（作为 `si` 导入） | `useWebSocketTransport-B_zITPWP.js` | 计数：目录则为文件数（`file`/`files`），否则行数（`line`/`lines`） |
| `Ive`（作为 `wi` 导入） | `useWebSocketTransport-B_zITPWP.js` | 截断上限 `{maxChars:1200, maxLines:18}` |
| `fhe` | `useWebSocketTransport-B_zITPWP.js` | 截断提示解析 `/\n\n\[(Output truncated\.[^\n]*)\]\s*$/` |
| `Yme` | `useWebSocketTransport-B_zITPWP.js` | 标题：`view`/`read` 且带路径时为 `` `View ${basename}` ``，否则 `Reading file` |
| `kfe` | `useWebSocketTransport-B_zITPWP.js` | 别名表：`read`→`view`、`read_file`→`view` |
| `JD` / `qie` | `useConversationTaskOpener-Bff7rtj7.js` | 元信息 `tool-call-meta`：`Started`、`Duration`、`Output`（字节，`Stored output` 可选）、`Sandbox` |
| `x2` | `useConversationTaskOpener-Bff7rtj7.js` | 截断提示 `p[data-testid="view-truncation-notice"][data-selectable="true"]` |
| `Zce` / `Xce` | `useConversationTaskOpener-Bff7rtj7.js` | `isDir = hasContent && !isError && (override ?? sl(content, path))`；`normalizedContent = isDir ? content : Fd(content)`；`useCodeViewer = hasContent && !isError && !isDir` |

### 关于 `list_dir`

原版 bundle 中**没有**名为 `list_dir` 的工具或卡片；`grep list_dir` 只命中 `artifact_list_directory`（画布工件命令）。
原版用户可见的目录查看走的是 `view` 工具：`D2` 计算 `isDir` 后，`Qce` 的折叠行头使用目录图标（`ZD` 的 `isDirectory` 分支），
标题仍为 `` `View ${basename}` ``，内容按目录处理。原版 `view` 的 `isDir` 判定由 `uhe(content, path)` 启发式完成：
路径以 `/` 结尾或 basename 为已知目录名（`.github`、`.git`、`.vscode` 等）→ 目录；内容匹配行号前缀 `/^\s*\d+[→|:.]/m`、
basename 为根文档名（`README`、`Makefile` 等）或内容含代码特征（`[{};=<>`]` 或 `#!`/`//`/`# ` 等）→ 非目录；
否则若内容是多行无空白纯名称列表（≥2 行、至少一行含 `[./\\_-]`，或路径不像带扩展名的文件）→ 目录；
最后回退为“路径不存在或路径不像带扩展名的文件”。计数组件 `phe` 对目录按非空行数计 `file`/`files`。

`grep -i "empty directory"` 在全部 `*.js`/`*.css` 中无命中；原版空态统一为
`emptyMessage = running ? "Loading…" : failed ? "No error details" : "No content"`。

## 2. 原版 DOM、testid 与逐字文案

- 根：`div[data-testid="view-tool-call"][data-a11y-chat-announcement="file-read"]`。
- 折叠行头（`MT`）：按钮带 `data-disclosure-row-button` 与 `aria-expanded`；图标失败时错误图标 `Ah`（`text-danger`），
  否则目录图标（`isDir`）或文件图标；文本 `` `View ${basename}` ``（hover tooltip 为完整 `displayPath`）；运行中追加
  `span.text-disabled` 的 `…`。
- 展开体（`_T` = `mn`）：
  - 外层容器：`div.mb-2.w-full.overflow-hidden.rounded-medium.border.border-muted.bg-default`。
  - 头部 `OT`/`nr`：`filename`（`block min-w-0 truncate`），有范围时追加 `span.text-default` 的 `:${range}`；
    可打开文件时整行为 `<button>`，hover/焦点样式用工具类；图标为文件夹图标（`isDir`）或文件图标。
  - 输出区：`div[data-testid="tool-call-output"]`；错误用 `pre.font-mono.text-code-block.leading-code-block.text-danger`；
    正常输出用 `pre.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block.text-default`，
    截断时容器 `max-h-44` 并显示 `Show more`；空态用 `div.text-body-ui.leading-body-ui.text-muted`，文案见上。
  - 截断提示：`p[data-testid="view-truncation-notice"][data-selectable="true"]`，文案取自结果尾部的
    `[Output truncated. …]`。
  - 元信息 `JD`：`tool-call-meta`，条目含 `Started`、`Duration`、`Output`（字节数）等。
- 行号前缀归一化（`Fd`）：若 ≥80% 非空行匹配 `/^\s*\d+[→|:.] ?/`，则全部去除该前缀再展示。
- 文件头行范围（`w2`/`C2`）：`view_range = [start, end]` 时显示 `start-end`；只给 `start` 且有内容行数时显示 `start-${start+lines-1}`；否则仅 `start`。

## 3. 重建实现要点（`ViewTool.tsx`）

- `ViewTool` 统一承载 `view`/`read`/`read_file`/`view_file`/`open_file`/`cat`/`inspect` 与 `list_dir`/`list_files`/`list_directory`/`ls`/`list`/`dir`/`tree`。
- 标题：`View ${basename}`；路径为 `.` 时 basename 为 `.` → `View .`（与原版 `dme/ bl` 对 `.` 的结果一致）。
- 参数：`arguments` 为对象或 JSON 字符串；仅当 `arguments` 为 `undefined` 时回退解析 `content`。路径键依次为
  `file_path`/`filePath`/`path`/`file`/`filename`/`directory`/`dir`/`target`；`view_range` 计算同上。
- 结果解析：字符串（含 JSON 字符串递归）→ 文本；对象依次检查 `error`、`content`/`output`/`text`/`contents`、
  目录数组字段 `entries`/`files`/`items`/`children`/`listing`/`dirs`/`directories`/`results`、嵌套 `result`；
  数组结果按目录项数组处理。目录项支持字符串（末尾 `/` 或 `\` 判定为目录）与对象
  （`name`/`path`/`filename`/`title`/`entry`/`file`/`relative_path`/`relativePath` + `type`/`kind`/`isDirectory`/`isDir`/`directory`）。
- 目录判定：显式 `isDirectory`/`isDir`/`directory` 布尔字段（结果或参数）优先；列表类工具名直接判定为目录；
  结果含目录数组字段且无正文字段判定为目录；含正文字段判定为文件；否则沿用原版 `uhe` 启发式（行号前缀、根文档名、
  代码特征、多行纯名称列表、带扩展名文件路径）——均移植自 `useWebSocketTransport-B_zITPWP.js`。
- 目录渲染：`div[data-testid="directory-listing"]`，每行文件夹/文件图标 + 名称（目录名追加 `/`），保持原版
  内容行顺序（原版不排序，直接按结果顺序展示）；空目录空态 `(empty directory)`；条目超过 `MAX_LINES=18` 时
  折叠并显示 `Show more` / `Show less`。
- 文件渲染：行号前缀归一化、截断提示 `view-truncation-notice`、`MAX_LINES=18` / `MAX_CHARS=1200` 截断与
  `Show more` / `Show less`、`pre.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block`，
  错误 `text-danger`，空态按原版 `Loading…` / `No error details` / `No content`。
- 头部：文件名 + 可选 `:range`，带目录/文件图标；有路径时可点击派发 `conversation:file-open`（`detail: { path, messageId }`），
  与 R4 读取卡片行为一致。
- 元信息：`Started`（完整时间）、`Duration`（秒）、`Files N`（目录）/`Lines N`（文件）、`Output`（字节，`B`/`KB`/`MB`）。
- 路由：`toolRegistry.tsx` 只将 `view`/`read`/`read_file`/`view_file`/`open_file`/`cat`/`inspect` 指向 `ViewTool`，
  与 `useWebSocketTransport-B_zITPWP.js` 的 `kfe` 别名表（`read`→`view`、`read_file`→`view`）一致；
  `list_dir`/`list_files`/`ls`/`list` 不再映射到 `ViewTool`，不再渲染 `view-tool-call` 的 `View .` 卡片，
  而是由 `ToolCallRow` 的通用 `generic-tool-call` 分支渲染（`humanizeToolName` → 首字母大写、`_`/`-` 变空格 → `List dir`），
  对应原版 `Yme` 的 `default: return pa(a,t).label`（`Vme`）。`ReadFileTool.tsx` 仍重新导出 `ViewTool` 并保留
  `READ_FILE_TOOLS` 常量（含列表类工具名）以兼容旧导入；`ViewTool.tsx` 的 `LISTING_TOOLS`/目录分支保留给直接使用
  `ViewTool`/`ReadFileTool` 的调用方与旧测试。
- `ToolCallRow.tsx` 兜底 `VIEW_TOOLS` 同步移除 `list_dir`/`list_files`/`ls`/`list`（保留 `view`/`read`/`read_file`/`open_file`/`cat`/`inspect`），
  否则注册表不再命名的 `list_dir` 仍会在 `ToolCallRow` 内走 `view` 分支显示 `View .`（R5-24 经 board 与
  `w5-tool-card-shell`/指挥官确认后做的单行最小改动）。

## 4. 与原版的差异与取舍

1. **`list_dir` 工具名（R5-24 已修正）**：原版无此工具，`grep list_dir` 全 bundle 仅命中一处无关字符串；原版 `Yme` 对未知工具
   走通用标签 `Vme`，`list_dir` → `List dir`，由通用 `generic-tool-call` 卡片渲染。R5-03 曾把 `list_dir` 别名到 `ViewTool`，
   导致 R5-19 视觉 QA 复现的第二张 `View .` 卡片与重复头部；R5-24 已从 `toolRegistry.tsx` 与 `ToolCallRow.tsx` 的别名/兜底集合中
   移除列表类工具名，恢复原版通用卡片。`ViewTool` 的目录分支仅服务 `view`/`read` 及直接调用方。
2. **空目录文案**：任务要求 `(empty directory)`，而原版 bundle 无此字符串（原版空态为 `No content`）。
   重建对目录统一使用 `(empty directory)`，文件仍用原版 `No content`；已在此记录证据差异。
3. **目录条目交互**：原版展开体把目录内容作为纯文本/代码视图输出（`_T` 默认渲染），无逐项图标与点击打开；
   重建按任务要求在目录模式下渲染图标列表（`directory-listing`），并按 `MAX_LINES` 折叠。
   源数据为字符串列表时无法可靠区分目录/文件（仅末尾 `/` 判目录），对象数组时按 `type`/`isDirectory` 区分。
4. **代码查看器**：原版文件内容走 `eC`（`DiffViewer`）带行号/虚拟滚动的代码查看器；重建用等宽 `<pre>` 保留内容、
   截断与 `Show more`，不引入虚拟滚动与语法高亮。
5. **`ToolCardShell`**：任务约定若 `w5-tool-card-shell` 已提供 `./ToolCardShell` 则 import；本轮工作树中该文件尚不存在，
   因此采用与 `BashTool`/`ReadFileTool` R4 版等价的本地折叠行头结构（`data-disclosure-row-button` + 相同 `TRIGGER_CLASS`），
   未创建 `ToolCardShell.tsx`。合并后若外壳组件落地，可替换行头与展开容器而不改解析逻辑。
6. **元信息**：原版 `qie` 仅列 `Started`/`Duration`/`Output`/`Sandbox` 等；重建保留 R4 文件卡片的 `Lines`/`Files` 计数项，
   且未渲染 `Sandbox`（`ConversationMessage` 无对应字段）。
7. **图片读取**：原版 `view-tool-call-image` 图片分支与截断提示中的图片预览不在本轮范围。
8. **`toolRegistry.tsx` 附带修正**：`McpElicitationDialog` 的 props 类型不匹配导致类型检查失败，因 `toolRegistry.tsx`
   属本任务 files_owned，增加 `ElicitationCard` 类型断言使 `tsc --noEmit` 通过；未改动 `McpElicitationDialog.tsx` 与其它路由。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json` → 退出码 0。
- `npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts` → 2 files passed，33 passed / 17 skipped（R5-24 复验，2026-12-30）。
- 原版证据范围：`useConversationTaskOpener-Bff7rtj7.js`（`Qce`/`D2`/`k2`/`Zce`/`Xce`/`w2`/`x2`/`JD`/`qie`）、
  `useWebSocketTransport-B_zITPWP.js`（`uhe`/`Qme`/`phe`/`Ive`/`fhe`/`Yme`/`kfe`）、
  `StartupPermissionPrompt-B3VSX06M.js`（`nr`/`tr`/`er`/`mn`/`Ht`）。

## 6. R6-02 查看类卡片整理（2026-12-30）

用户截图 #12/#13 抱怨查看类/通用卡片出现原始 JSON 参数、`arguments` 键值对与对象字段原样展示。本次对照原版
`useConversationTaskOpener-Bff7rtj7.js`（`Qce`/`D2`/`k2`/`Zce`/`w2`/`x2`/`O2`）、`StartupPermissionPrompt-B3VSX06M.js`
（`mn`/`nr`/`tr`/`er`/`Ht`）、`useWebSocketTransport-B_zITPWP.js`（`uhe`/`Qme`/`phe`/`Ive`/`fhe`/`Yme`/`kfe`）、
`Conversation-DTjFx5aJ.js`（工具行容器/`data-disclosure-row-button` 委托）、`sessionDisclosure-CTf4nkfc.js`（仅侧栏嵌套会话
disclosure，不参与工具卡片）与 `frontend/src/styles/original/app-base.part*.css`（`rounded-medium`/`border-muted`/`bg-default`/
`max-h-44` token）后做了以下收敛：

| 项目 | 原版依据 | R6-02 实现 |
|---|---|---|
| 文件内容行号 | `k2` 的 `useCodeViewer` 走 `eC` 代码查看器（`fileStartLine` = `view_range[0]`，`maxLines: 18`，`truncationStyle: 'link'`） | `ViewTool` 文件模式改为带行号渲染：每行左侧 `data-line-number` 槽（起始行 `view_range[0] ?? 1`，`select-none`），行文本保留 `whitespace-pre-wrap break-all`；仍保留 18 行/1200 字符截断、`view-truncation-notice`、`Show more`/`Show less` |
| 结果对象兜底 | `D2`/`Xee` 只取结果文本/截断提示；`_T` 无内容时走 `emptyMessage` | 删除 `ViewTool` 中 `JSON.stringify(record, null, 2)` 兜底；无 `content`/`output`/`text`/`contents`/`entries`/`result`/`error` 时输出为空，走 `No content` 等空态 |
| `list_dir` 通用卡片 | 原版无 `list_dir` 注册项，未知工具走通用 `Az` 卡片（标题 `Vme` → `List dir`），展开体 `_T` 只渲染输出/空态，不重复头部 | `ViewTool` 导出 `parseListingEntries(toolName, result, content, failed)` 与 `FolderIcon`；`ToolCallRow` 通用分支对 `LISTING_TOOLS` 解析结果目录项，渲染 `directory-listing`（文件夹/文件图标 + 名称，目录追加 `/`），超过 18 项折叠 `Raw output/Show less`，空目录 `(empty directory)`；不渲染 `Arguments` JSON，不再有 `Output` 字段名与重复头部 |
| 参数展示 | `Az` 头行只用 `Hj` 生成单条 `key: value` 折叠摘要；detail 的 `Arguments` JSON 行属于原版展开体但在本任务明确移除 | `ToolCallRow` 删除 `tool-call-arguments` 参数块与 `Output` 标题；通用头行摘要按 `Hj` 规则取 `query`/`title`/`body` 或首个标量参数字段（`key: value`，`max-w-[250px] truncate text-disabled`） |

验证（R6-02）：`npx tsc --noEmit -p frontend/tsconfig.json` 退出码 0；
`npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts` → 2 files passed，33 passed / 17 skipped。
