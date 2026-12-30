# 56 — Diff / 文件变更工具卡片还原调研（R5-07）

本文按原版 Copilot 桌面端提取产物（`github-app-no-soure/files/github-exe-extracted/assets/`）逐项核对
`frontend/src/features/conversation/DiffToolCard.tsx` 与 `FileChangesTool.tsx`，记录原版依据、逐字文案、
DOM/testid、CSS class 与重建实现的差异。原版文件均视为只读数据，只用于取证。

## 1. 原版取证位置

| 文件 | 关键符号 / 片段 | 用途 |
|---|---|---|
| `Conversation-DTjFx5aJ.js` | 时间线行 `tool-call-list-item` / `tool-call-list-item-key`；导入 `DiffStat`（`DiffStat-CjerlshW.js`）与 `DiffViewer-DRsaPty8.js` 的 `c/d/r/s/t` | 只负责工具调用行容器；卡片本体不在此文件 |
| `useConversationTaskOpener-Bff7rtj7.js` | `apply-patch-tool-call`（偏移 ≈ 672919） | 补丁卡片：单文件 `apply-patch-tool-call`、`file-create`/`file-edit` 播报、`MT` 折叠行头、`TS` 增删统计、`nZ` 错误体、`xT` 内嵌 diff；单文件 `label` 取 `oZ(e,c)` 的 `$pe` 动词（`Create`/`Edit`/`Delete`/`Move`） |
| 同上 | `edit-tool-call`（偏移 ≈ 729188） | 编辑/创建卡片 `g$` / `_$`，`h$` 读取 `oldString`/`newString`/`hasContent` |
| 同上 | `get_changes_overview` / `get_pr_overview`（偏移 ≈ 739652–739920） | 概览行 `z$`：`Read pull request` / `Read changes`，尾部摘要 `R$` = `${n} commit(s), ${n} file(s)`，仅 `completed` 且非失败时显示摘要；运行中无图标，失败为红色错误图标 `Ah` |
| 同上 | `apply_patch` 多文件标题片段 | 多文件 `${n} files edited`（单数 `file`），无解析结果 `Apply patch` |
| `useWebSocketTransport-B_zITPWP.js` | 补丁解析族 `nme`/`lme`/`sa`/`ame`、统计 `Vve`/`Hve`/`Bve`、动词 `$pe`；别名表 `kfe` 将 `get_pr_overview` 归一为 `get_changes_overview` | `*** Begin Patch`/`*** End Patch`、`*** Add|Delete|Update File:`、`*** Move to:`、`*** End of File`、`@@`；`<<EOF … EOF` heredoc 剥离；`sections` 多分段 |
| `DiffViewer-DRsaPty8.js` | 内嵌 diff `wt`（偏移 ≈ 16133）、行生成 `it` / `K` / `J` / `q` / `Y` / `G`、行共享 `diffRenderShared-CM_26_rf.js` | `G(e,t)`：`e.length<=1e6 && t.length<=1e6`；`Y()`：`Diff too large; showing new content only`；`it` 多分段插入 `Separate diff sections`；`q` 生成 `${n} unchanged lines omitted`；`wt` 行内样式使用 `bg-diffBlob-addLine` / `bg-diffBlob-delLine` / `text-diffBlob-addSign` / `text-diffBlob-delSign` / `text-diffBlob-lineNum` / `bg-diffBlob-additionNum` / `bg-diffBlob-deletionNum` |
| `StartupPermissionPrompt-B3VSX06M.js` | `rr`（导出 `l`） | `xT` 内嵌 diff 包装：`emptyMessage` 默认 `No diff`，透传 `footer` / `isPlanFile` / `contextLines` / `sections` |
| `DiffStat-CjerlshW.js` | `i`（导出 `t`） | 增删统计：`insertions`/`deletions` 为 0 且为 0 返回 `null`；`+N` 用 `text-success`，`-N` 用 `text-danger`；`size` 支持 `small` / `ui` |
| `DiffSurfaceV4-BGsAOV3i.css`（重建后 `styles/original/diff-surface.css`） | `.diff-row`、`.diff-row-add`、`.diff-row-del`、`.diff-row-ctx`、`.diff-row-hunk`、`.diff-row-hunk-notice`、`.diff-cell-old/new/sign/text` | DiffSurface 行级网格与 `+`/`-` 着色、左侧 3px 色条 |
| `DiffSurfaceV4-CsyEUOfd.js` | `diff-surface-v4`、`diff-viewport-proxy`、`diff-no-file-changes` | 工作区完整 diff 视图（对话内嵌卡片不使用） |

说明：需求中提到的 `diff-surface.css` / `diff-viewer.css` 为 R5-02 重命名后的可读文件名；本轮未改动它们。
`Conversation-DTjFx5aJ.js` 中未出现 `File changes`、`View changes` 或 `apply_patch` 卡片字面量；
`View changes` 只出现在 `PullRequestDetailView-Bat20_JB.js` 与 `WorkspaceView-Chy-k-E3.js` 的操作按钮，
`No files changed` 出现在 PR 详情 / 工作区空态与 `DiffSurface`。

## 2. 原版逐字文案与 DOM / testid

### 2.1 `apply_patch`（`apply-patch-tool-call`）

- 根：`div[data-testid="apply-patch-tool-call"]`，只有单文件且 `kind === 'add'` 时 `data-a11y-chat-announcement="file-create"`，否则 `file-edit`。
- 标题：单文件 `` `${label} ${displayPath}` ``，`label` = `Create` / `Delete` / `Edit` / `Move`；多文件 `` `${n} files edited` `` / `1 file edited`；无解析结果 `Apply patch`。
- 折叠行头 `MT`：`data-disclosure-row-button`、`aria-expanded`；失败为红色错误图标；运行中追加 `…`；非失败非运行且存在统计时显示 `DiffStat`（`size="ui"`）。
- 展开体：失败且 `error` 时 `nZ` 错误体（`rounded-medium px-3 py-2` + `whitespace-pre-wrap break-all text-body-ui leading-body-ui text-danger`）；否则 `xT` 内嵌 diff。
- 多文件容器：`ml-[6.5px] flex flex-col gap-2 border-l border-muted pt-2 pl-4`，每项折叠行头（`FileIcon` + `verb path` + `DiffStat`）独立展开。
- move 且无改动：`oZ` 传入 `emptyMessage = 'File renamed without changes'`。

### 2.2 `edit` / `create`（`edit-tool-call`）

- 根：`div[data-testid="edit-tool-call"]`，创建播报 `file-create`，其余 `file-edit`；标题 `Create/Edit <path>`。
- 展开体：错误 `nZ`；有内容且非失败时 `xT(originalContent=oldString, newContent=newString)`。

### 2.3 `get_changes_overview` / `get_pr_overview`

- 标题：`get_pr_overview` → `Read pull request`，其余 → `Read changes`。
- 图标：失败红色错误图标；运行中不渲染图标；其余为 PR / 变更图标。
- 尾部摘要 `R$`：依次 `N commit` / `N commits`、`N file` / `N files`，逗号空格连接。
- 数据解析 `L$` / `I$`：结果 JSON 的 `commits` / `changed_files` 数组长度；文本 `changed_files_total:`、`commit_log:`（直到 `diff_stat:`，跳过 `(no commits in range)`）。

### 2.4 内嵌 diff（`xT` → `DiffViewer.wt`）

- 默认空态：`No diff`。
- 超大内容（旧/新任一 > 1,000,000 字符）：提示 `Diff too large; showing new content only`，只展示新内容行。
- 多分段（`sections` > 1）：段间插入 `Separate diff sections`。
- 提供 `contextLines` 时未展示的连续上下文折叠为 `${n} unchanged lines omitted`。
- 行号：旧/新两列；`+`/`-` 行号与符号着色（`addSign` / `delSign`），背景 `bg-diffBlob-addLine` / `bg-diffBlob-delLine`，附加 3px 强调条。

## 3. 本轮重建实现映射

### 3.1 `DiffToolCard.tsx`

| 需求项 | 实现 |
|---|---|
| 统一 diff 解析 | `filesFromUnifiedDiff()` 复用 `@shared/domain/git` 的 `parseUnifiedDiff`；接受 `diff --git` / `---`+`+++` / `@@`，统计增删、重命名 `oldPath`/`newPath` |
| 补丁解析 | `filesFromApplyPatchText()` 解析 `*** Begin Patch` / `Add|Delete|Update File:` / `Move to:` / `End of File` / `@@` 与 heredoc 包裹 |
| 参数与结果来源 | `resolveDiff()` 顺序：参数对象 `patch`/`input`/`diff`/`unified_diff` 与字符串 `arguments` → `old_string`/`new_string` 合成 → 结果字符串/对象 `diff`/`patch`/`unified_diff`/`output`/`content`/`text`（含 JSON 字符串与嵌套 `result`） |
| 文件头 | 单文件路径栏（`FileIcon` + `old → new` 或路径 + `DiffStat`）；多文件每文件折叠行 `verb + path + DiffStat` |
| hunk 头与折叠 | `DiffHunkBlocks` 使用 `DiffHunkView`：`@@ … @@` 为 `.diff-row-hunk`，首尾/多段分隔/超大提示为 `.diff-row-hunk-notice`；点击 hunk 头折叠/展开 |
| `+`/`-` 着色与行号 | `DiffCodeRow` 输出 `div.diff-row.diff-row-code.diff-row-add|del|ctx`，四列 `.diff-cell-old` / `.diff-cell-new` / `.diff-cell-sign` / `.diff-cell-text`（`styles/original/diff-surface.css`）；容器带 `data-wrap="on"`，启用原版 CSS 的长行折行规则，避免窄卡片裁切 |
| 增删统计 | 行头 `DiffStat size="ui"`；单文件路径栏 `DiffStat size="small"`；`DiffStat` 沿用原版 `text-success` / `text-danger` |
| 超大 diff | `MAX_DIFF_CHARS = 1_000_000`，`DIFF_TOO_LARGE_MESSAGE = 'Diff too large; showing new content only'`，新内容最多 2000 行 |
| 多分段 | 分段之间插入 `Separate diff sections` 提示头，统计累加 |
| 空态 / 错误 / 运行中 | `No diff`；`tool-call-error`（兜底 `No error details`）并自动展开；`Running...`；补丁空解析保留 `Apply patch` + `No diff` 占位 |
| 标题与 testid | `apply_patch`/`patch` → `apply-patch-tool-call` 播报 `file-create`/`file-edit`；`edit` 族 → `edit-tool-call`；其它 diff 工具 → `diff-tool-call`，标题 `View changes` |
| 样式复用 | 复用 `features/diff` 的 `DiffHunkView`、`DiffCodeRow`、`DiffStat`；未引入新依赖 |

### 3.2 `FileChangesTool.tsx`

| 需求项 | 实现 |
|---|---|
| 标题 / 摘要 | `get_pr_overview` → `Read pull request`，其余 → `Read changes`；摘要 `${n} commit(s), ${n} file(s)`（先 commit 后 file，单复数正确）；总 `DiffStat` |
| 变更列表来源 | 结果对象/数组 `files`/`changed_files`/`changedFiles`/`changes`/`entries`/`items` → 结果文本（补丁、统一 diff、JSON、`changed_files_total:` 概览、`git status --porcelain`、`git diff --stat`）→ 参数兜底 |
| 列表项 | `div[data-testid="file-changes-file"][data-file-path][data-status]`；`A`/`M`/`D`/`R` 徽标 `file-changes-status`（`text-success` / `text-attention-emphasis` / `text-danger` / `text-muted`）；等宽路径（重命名 `old → new`）；`DiffStat`；箭头 |
| 点击展开 | 行按钮 `data-disclosure-row-button`、`aria-expanded`；展开体 `file-changes-diff`，有 hunk 时 `DiffHunkBlocks`，否则 `+N -M` 摘要（`file-changes-summary`，无统计 `No diff`） |
| 打开文件 | 行尾 `Open file` 按钮（`file-changes-open-file`），派发 `CustomEvent('conversation:file-open', { detail: { path, messageId } })` |
| 运行中 / 空态 / 错误 | 运行中 `…`、无文件展开 `Checking changes`（`file-changes-running`）；空态 `No files changed`（`file-changes-empty`）；失败自动展开 `tool-call-error`（兜底 `No error details`），折叠预览 `tool-call-error-preview` |
| 根节点 | `data-testid="file-changes-tool-call"`、`data-a11y-chat-announcement="tool-call"`、`data-tool-status="running|failed|completed"` |

### 3.3 与 `ToolCardShell` 的关系

本分支尚无 `frontend/src/features/conversation/ToolCardShell.tsx`（并行任务未合并）。按契约未创建该文件，
两个卡片各自使用本地 `TRIGGER_CLASS`（`flex w-full cursor-pointer items-center gap-2 text-left text-body-ui
leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1
focus-visible:outline-focus-default`），与其余工具卡片（`EditFileTool` / `ReadFileTool` 等）的折叠行头一致；
`ToolCardShell` 合并后可直接替换该本地常量，不改变 DOM/testid 结构。

## 4. 与原版的差异

1. 内嵌 diff 行使用 DiffSurfaceV4 的 `.diff-row-*` 原版 class（四列网格）并以 `data-wrap="on"` 折行，而原版 `wt`
   在工具卡片内使用 `bg-diffBlob-*` 行内 class 并带横向滚动条；两者都是原版样式，当前方案与工作区 diff 视图共用
   `DiffHunkView` / `DiffCodeRow`，但未实现原版 `wt` 的 intraline 高亮、横向滚动条同步与虚拟化。
2. `DiffHunkBlocks` 限制 `max-h-96 overflow-auto`，超大内容最多渲染新内容 2000 行（原版 `wt` 为虚拟化全量）。
3. 未实现原版 `xT` 的 `contextLines` 折叠提示 `${n} unchanged lines omitted`；hunk 边界由统一 diff / `buildHunks(…, 3)` 决定。
4. 未渲染原版内嵌 diff 的 `JD` 元信息（`Started`/`Duration`/`Output`）与 `qD` 自动批准徽标，`ConversationMessage` 无对应字段。
5. 原版 `apply_patch` 解析为空时返回 `null`；本实现保留卡片并显示 `Apply patch` + `No diff`，保证流式/失败态稳定。
6. 原版 `get_changes_overview` 只是紧凑状态行（无文件列表）；本实现按需求扩展为可展开的变更文件列表卡片，
   保留原版标题/摘要/文案。原版 bundle 无 `File changes` 字面量，因此未使用该文案。
7. 文件状态徽标用字母 `A`/`M`/`D`/`R`（需求指定），原版文件头使用图形 glyph；配色沿用原版语义色。
8. `FileChangesTool` 已支持 `get_changes_overview` / `get_pr_overview` 标题分支，但 `toolRegistry.tsx` 当前只映射
   `file_changes` / `list_changes` / `list_file_changes` / `get_changed_files` / `changed_files` / `changes`；
   该文件不在本轮 `files_owned` 内，未修改，需要注册表维护方补充两个别名。
9. 路径直接展示工具参数/结果中的原始路径，未做工作区相对化（无 `workspacePath` 上下文）。

## 5. 验证

- `npx vitest run tests/conversation-tools.test.ts`：通过（18 passed / 15 skipped），覆盖两组件导出与注册表基础检查。
- `npx tsc --noEmit -p frontend/tsconfig.json`：全项目当前存在与本轮无关的既有错误
  `frontend/src/features/conversation/toolRegistry.tsx:122-136`（`McpElicitationDialog` 的 `open`/`request` props 与
  `ToolCardProps` 不兼容）；输出中 `DiffToolCard.tsx` 与 `FileChangesTool.tsx` 无任何诊断。待该并行修复合并后应为 0 退出码。
- 主要复用：`frontend/src/features/diff/{DiffHunkView,DiffStat,index}.tsx` 与 `@shared/domain/git` 的
  `parseUnifiedDiff` / `computeLineDiff` / `buildHunks`；无新增依赖。
