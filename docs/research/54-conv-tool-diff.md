# 54 — Diff / 文件变更工具卡片还原调研（R4-11）

本文记录原版 Copilot 桌面端（提取产物 `github-app-no-soure/files/github-exe-extracted/assets/`）中
`apply_patch` / patch / diff 预览与“文件变更”相关工具卡片的实现依据、逐字文案、DOM/testid，
以及本轮重建（`frontend/src/features/conversation/DiffToolCard.tsx`、`FileChangesTool.tsx`）的映射与差异。
原版文件均视为只读数据，仅用于取证。

## 1. 原版代码位置与关键函数

| 函数 / 符号（原版混淆名） | 文件 | 作用 |
|---|---|---|
| `Bi` = `lme` / `sa` / `nme` / `ame` | `useWebSocketTransport-B_zITPWP.js` | `apply_patch` 补丁解析：支持 `*** Begin Patch` / `*** End Patch`、`*** Add File: `、`*** Delete File: `、`*** Update File: `、`*** Move to: `、`*** End of File`、`@@`；剥离 `<<EOF … EOF` / `<<'EOF'` heredoc 包装；参数可来自字符串或对象 `input` / `patch`；输出 `{kind, path, movePath?, oldContent, newContent, sections?}` |
| `Vve` / `Hve` / `Bve` | `useWebSocketTransport` | 补丁增删行统计：按 `sections`（否则整体 old/new）累加 |
| `$pe(change)` | `useWebSocketTransport` | 单个补丁文件动词：`Create`（add）/ `Delete`（delete）/ `Move`（movePath 与 path 不同）/ `Edit`（update） |
| `cZ`（`apply-patch-tool-call`） | `useConversationTaskOpener-Bff7rtj7.js` | `apply_patch` 工具卡片（React.memo） |
| `oZ(change, workspacePath)` | `useConversationTaskOpener` | 补丁标题：`label`（`$pe`）、`path`、`displayPath`、`title`、`emptyMessage`；move 时为空态 `File renamed without changes` |
| `dZ` / `fZ` / `lZ` | `useConversationTaskOpener` | 单文件 / 多文件补丁展开体：单文件错误 `nZ` 或 `xT` 预览 + `JD` 元信息；多文件容器 `ml-[6.5px] flex flex-col gap-2 border-l border-muted pt-2 pl-4`，每文件可折叠 `MT` 行 + `xT` 预览 |
| `uZ` / `mZ` / `hZ` | `useConversationTaskOpener` | 折叠状态选择器（`!e` 等） |
| `g$` / `_$`（`edit-tool-call`） | `useConversationTaskOpener` | 编辑 / 创建文件卡片：标题 `Create`/`Edit` + `displayPath`，增删统计 `see(oldString, newString)`，展开体 `xT`（`originalContent`/`newContent`）+ 错误 `nZ` + `JD` + `qD` |
| `z$`（`get_changes_overview` / `get_pr_overview`） | `useConversationTaskOpener` | 变更概览行：默认标题 `Read changes`（`get_pr_overview` 为 `Read pull request`）；尾部摘要 `R$` = `` `${n} commit(s), ${n} file(s)` ``；结果解析 `L$` / `I$`（JSON，或文本 `changed_files_total:` / `commit_log:` / `diff_stat:`）；运行中无图标，失败为红色错误图标 |
| `xT` = `rr`（由 `StartupPermissionPrompt-B3VSX06M.js` 导出 `l`） | `useConversationTaskOpener` → `StartupPermissionPrompt` | 工具内嵌文件 diff 预览：`{workspaceId, workspacePath, sessionId, filePath, displayPath, originalContent, newContent, sections, contextLines, isPlanFile, footer, emptyMessage}`；`emptyMessage` 默认 `No diff`；内容用 `DiffViewer-DRsaPty8.js` 的 `wt` 渲染 |
| `wt` / `it` / `K` / `q` / `J` / `Y` / `G` | `DiffViewer-DRsaPty8.js` | 嵌入式行级 diff：`G(e,t)` 判断 `e.length<=1e6 && t.length<=1e6`；超限时 `Y()` 生成 `Diff too large; showing new content only` 并仅展示新内容（`J(newContent)`）；多分段插入 `Separate diff sections`；`q` 生成 `${a} unchanged lines omitted`（仅传入 `contextLines` 时） |
| `nZ` | `useConversationTaskOpener` | 失败错误体：`rounded-medium px-3 py-2` 内 `whitespace-pre-wrap break-all text-body-ui leading-body-ui text-danger` |
| `DiffHunkView` / `DiffCodeRow` 对应 CSS | `DiffSurfaceV4-BGsAOV3i.css` | `.diff-row` 四列网格（old/new/sign/text）、`.diff-row-add` / `.diff-row-del` 背景与左侧 3px 色条、`.diff-row-hunk` 头、`.diff-row-hunk-notice` 居中提示、`.diff-cell-*` 行号与文本 |

`Conversation-DTjFx5aJ.js` 只负责时间线行容器（`tool-call-list-item` / `tool-call-list-item-key` / `data-a11y-announcement-id`），
不在其内定义 diff 卡片；`diffRenderShared-CM_26_rf.js` 提供行类名映射与 intraline 工具函数。

## 2. 原版 DOM、testid 与逐字文案

### 2.1 `apply_patch`（`apply-patch-tool-call`）

- 根：`div[data-testid="apply-patch-tool-call"][data-a11y-chat-announcement="file-edit"]`；
  仅单文件且 `add` 时播报 `file-create`。
- 单文件分支（解析结果 1 个 change）：
  - 折叠行头 `MT`（按钮带 `data-disclosure-row-button`、`aria-expanded`）：
    - 图标：失败为红色错误图标（`Ah`），否则工具图标 `ZD`；
    - 标题：`${label} ${displayPath}`，`label` 来自 `$pe`（`Create`/`Edit`/`Delete`/`Move`），`title` 为完整路径；
    - 增删统计 `TS`（`insertions` / `deletions`，`size="ui"`），仅非失败非运行且存在统计时显示；
    - 运行中追加 `…`（`span.text-disabled`）。
  - 展开体 `dZ`：失败且 `error` 时 `nZ(n.error)`；否则 `xT`（`originalContent`/`newContent`/`sections`/`emptyMessage`/`footer=JD`）。
- 多文件分支：
  - 折叠行头标题：`${b} ${b===1?'file':'files'} edited`（无解析结果时为 `Apply patch`）；
  - 展开体 `fZ`：`ml-[6.5px] flex flex-col gap-2 border-l border-muted pt-2 pl-4`，内含每文件 `lZ`（可折叠行头 `label + displayPath` + `TS` + `xT` 内容）。
- 解析失败或为空且非失败时原版返回 `null`（不渲染行）。

### 2.2 `edit`（`edit-tool-call`）

- 根：`div[data-testid="edit-tool-call"][data-a11y-chat-announcement="file-create" | "file-edit"]`。
- 标题：`Create ` 或 `Edit ` + `displayPath`（`create`/`write`/`write_file` 视为创建）。
- 展开体：错误 `nZ`；有内容且非失败时 `xT(originalContent=oldString, newContent=newString)`；无 `sections`。
- 增删统计由 `see(oldString, newString)`（行级 diff）得出。

### 2.3 `get_changes_overview` / `get_pr_overview`

- 通过通用状态行 `Qk` 渲染，无展开体：图标（失败红色错误图标；运行中为空；`get_pr_overview` 为 PR 图标；否则变更图标）、
  标题（`Read changes` 或 `Read pull request`）、尾部摘要（`R$`）。
- 摘要来源：结果为 JSON 时取 `commits` / `changed_files` 数组长度；结果为文本时解析
  `changed_files_total: N` 与 `commit_log:` 段落（直到 `diff_stat:`，跳过空行与 `(no commits in range)`）。

### 2.4 内嵌 diff 预览（`xT`）逐字文案

- 默认空态：`No diff`（`rr` 的 `emptyMessage` 默认值）。
- 超大内容：`Diff too large; showing new content only`（当 `originalContent` 或 `newContent` 长度 > 1,000,000）。
- 多分段分隔：`Separate diff sections`。
- 未改动行折叠（仅 `contextLines` 提供时）：`${count} unchanged lines omitted`。
- `developerSettingsStore-BMahbADq.js` 中同族文案（供参考）：`No patch received`、`No text hunks in patch`、
  `File renamed without changes`、`File copied without changes`、`File deleted`、`Binary file - no diff available`、
  `Diff not available (file too large)`、`No textual changes`。
- 原版未在会话卡片中出现 `File changes` 字面量；`View changes` 仅出现在 `PullRequestDetailView-Bat20_JB.js` 与
  `WorkspaceView-Chy-k-E3.js` 的操作按钮；`No files changed` 出现在 PR 详情 / Workspace 空态与 `DiffSurface`。
  `useWebSocketTransport` 中 `get_changes_overview` 的提示语为 `Read changes`。

## 3. 本轮重建实现

### 3.1 DiffToolCard

- 导出：`DiffToolCard({ message, className }: ToolCardProps)`；同时导出可复用的解析/渲染辅助
  （`filesFromApplyPatchText`、`filesFromUnifiedDiff`、`filesFromEditArguments`、`readToolResult`、
  `parseToolArguments`、`looksLikePatch`、`normalizeToolName`、`DiffHunkBlocks`、`DIFF_TOO_LARGE_MESSAGE`）。
- 工具名：`apply_patch` / `patch` → `apply-patch-tool-call`；`edit` / `str_replace_editor` / `create` / `write` 等 →
  `edit-tool-call`；其余 diff 工具（`view_diff` / `diff` / `git_diff` / `show_diff` / `file_diff`）→ `diff-tool-call`，标题 `View changes`。
- 解析顺序：
  1. 参数中的补丁文本（对象 `patch`/`input`/`diff`/`unified_diff`，或字符串 `arguments`，或原始 `content`）：
     先按 `*** Add|Update|Delete File:` 解析；否则按统一 diff 解析；
  2. `edit` 类参数的 `old_string`/`new_string`（创建取 `content`/`file_text`）合成 diff；
  3. 结果（字符串、对象 `diff`/`patch`/`unified_diff`/`output`/`content`/`text`、嵌套 `result` 或 JSON 字符串）中的补丁 / 统一 diff。
- 渲染：复用 `features/diff` 的 `DiffHunkView` + `DiffCodeRow`（原版行类名 `.diff-row-*`）与 `DiffStat`：
  - 单文件：路径栏（`old → new`、`DiffStat`）+ hunk 列表；点击 hunk 头折叠/展开；行号与 `+`/`-` 着色由 `DiffCodeRow` 提供。
  - 多文件：标题 `${N} files edited`，展开后每文件为可折叠 `verb + path` 行，展开显示 hunk 列表。
  - 超大内容：`hunks` 为一条提示头 `Diff too large; showing new content only` + 新内容行（上限 2000 行）。
  - 补丁多分段之间插入 `Separate diff sections`。
- 状态：失败自动展开并显示错误（`pre[data-testid="tool-call-error"]`，缺失时 `No error details`）；运行中标题后 `…`，
  无内容展开体显示 `Running...`；空内容显示 `No diff`。
- 与 `EditFileTool`（R4-07）的分工：R4-07 负责 `edit-tool-call` 的轻量文本 diff；本组件在注册表映射到
  `apply_patch` / `patch` / diff 工具，并保留 `edit` 兼容解析。

### 3.2 FileChangesTool

- 导出：`FileChangesTool({ message, className }: ToolCardProps)`。
- 工具名（注册表映射）：`file_changes`、`list_changes`、`list_file_changes`、`get_changed_files`、`changed_files`、`changes`、
  `get_changes_overview`、`get_pr_overview`。
- 标题沿用原版 `z$`：`get_pr_overview` → `Read pull request`，其余 → `Read changes`；尾部摘要沿用 `R$` 顺序与单复数：
  `${n} commit(s), ${n} file(s)`；折叠时悬停提示 `View changes`（原版按钮文案）。
- 数据来源：
  1. 结果对象 / 数组（`files` / `changed_files` / `changes` / `entries` / `items`，或直接数组）；
  2. 结果文本：`apply_patch` 补丁、统一 diff（`diff --git` / `---`+`+++` / `@@`）、JSON 文本、
     `changed_files_total:` / `commit_log:` / `diff_stat:` 概览文本、`git status --porcelain=v1` 输出、`git diff --stat` 行；
  3. 参数兜底：补丁文本、`files`/`paths`/`changed_files` 数组、单路径 + 可选 `status`/`additions`/`deletions`。
- 列表项：路径（重命名显示 `old → new`）、`A`/`M`/`D`/`R` 状态徽标（`data-testid="file-changes-status"`）、`DiffStat`（`+N -M`）、
  可展开行（有 diff 时渲染 hunk 列表，否则显示 `+N -M` 摘要或 `No diff`）。
- 状态：运行中无文件时显示 `Checking changes`；空态 `No files changed`；失败显示错误 `pre[data-testid="tool-call-error"]`
  （缺失时 `No error details`）并自动展开；折叠时错误预览 `tool-call-error-preview`。
- 打开文件：行尾 `Open file` 按钮（`data-testid="file-changes-open-file"`）派发自定义事件
  `conversation:file-open`，`detail = { path, messageId }`（与 R4-07 文件工具卡片约定一致），组件不直接调用工作区接口。

## 4. 工具名映射汇总

| 组件 | root `data-testid` | 工具名（小写，`-` 归一为 `_`） |
|---|---|---|
| `DiffToolCard` | `apply-patch-tool-call` | `apply_patch`, `applypatch`, `patch` |
| `DiffToolCard` | `edit-tool-call` | `edit`, `edit_file`, `editfile`, `str_replace_editor`, `str_replace`, `replace`, `replace_in_file`, `create`, `write`, `write_file`, `create_file` |
| `DiffToolCard` | `diff-tool-call` | `view_diff`, `diff`, `git_diff`, `show_diff`, `file_diff` 等其它 diff 工具 |
| `FileChangesTool` | `file-changes-tool-call` | `file_changes`, `list_changes`, `list_file_changes`, `get_changed_files`, `changed_files`, `changes`, `get_changes_overview`, `get_pr_overview` |

## 5. 与原版的差异

1. 使用 `DiffHunkView` / `DiffCodeRow` 的轻量行渲染替代 `DiffSurfaceV4` 的虚拟化全功能查看器；无 intraline 高亮、
   无横向滚动条同步、无选中/评论/Reviewed 等功能；diff 区域限制 `max-h-96` 并内部滚动。
2. 未实现原版 `xT` 的 `contextLines` 未改动行折叠（`${a} unchanged lines omitted`）；补丁本身按 hunk 呈现。
3. 超大 diff 仅按原版文案提示并展示新内容（最多 2000 行；原版为虚拟化全量），纯统一 diff 无新内容时只显示提示头。
4. 未渲染原版内嵌 diff 底部 `JD` 元信息（`Started`/`Duration`/`Output`）与 `qD` 自动批准徽标（`ConversationMessage`
   无对应字段）；未显示 raw output 脚注。
5. `apply_patch` 空补丁原版返回 `null`，本轮保留卡片并显示 `Apply patch` + `No diff`，便于流式/失败态稳定占位。
6. `FileChangesTool` 在原版中只有 `get_changes_overview` 的紧凑状态行（无文件列表）；本轮按需求扩展为完整变更文件列表 +
   可展开 diff 的卡片，并保留原版标题/摘要/文案。原版 bundle 中不存在 `File changes` 字面量，因此未采用该文案。
7. 原版 `Delete File:` 单文件补丁的空态为 `No diff`（`oZ` 仅 move 传入 `File renamed without changes`）；
   本轮与之一致，未额外使用 `File deleted`。
8. 状态徽标使用 `A`/`M`/`D`/`R` 字母（需求指定），原版 `DiffFileHeader` 用图形 glyph；配色沿用原版
   `text-success` / `text-danger` / `text-muted` 语义色。
9. 路径显示：无工作区上下文（`workspacePath`）可做相对化，直接展示工具参数/结果中的路径；`title` 提供完整路径/重命名映射。
