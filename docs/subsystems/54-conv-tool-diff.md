# S54 子系统 — Diff / 文件变更工具卡片（R4-11）

实现目录：`frontend/src/features/conversation/`。调研记录：`docs/research/54-conv-tool-diff.md`。
原版依据：`assets/useConversationTaskOpener-Bff7rtj7.js`（`cZ`/`dZ`/`fZ`/`lZ`、`g$`/`_$`、`z$`、`oZ`、`nZ`）、
`assets/useWebSocketTransport-B_zITPWP.js`（`lme` 补丁解析、`Vve` 统计、`$pe` 动词）、
`assets/StartupPermissionPrompt-B3VSX06M.js`（`rr` 内嵌 diff 预览）、`assets/DiffViewer-DRsaPty8.js`（`wt`/`it`/`K`/`q`/`Y`/`G`）、
`assets/DiffSurfaceV4-BGsAOV3i.css`（`.diff-row-*` 样式）。

## 1. 职责

- 还原对话时间线中补丁 / diff 类工具卡片的折叠与展开渲染：`apply_patch` / `patch` / `edit` / diff 查看工具。
- 解析补丁文本（`*** Begin/End Patch`、`*** Add|Delete|Update File:`、`*** Move to:`、`@@`）、
  统一 diff（`diff --git` / `---`/`+++` / `@@`）以及 `edit` 类 `old_string`/`new_string` 参数；
  同时支持从工具结果中提取补丁 / 统一 diff（字符串、对象字段、嵌套 `result`、JSON 字符串）。
- 渲染 diff 视图：文件头、hunk 头（可点击折叠）、行号、`+`/`-` 着色、增删统计、超大内容提示
  `Diff too large; showing new content only`、多分段 `Separate diff sections`。
- 还原工具返回的变更文件列表卡片：路径、`A`/`M`/`D`/`R` 状态徽标、`+N -M` 统计、可展开 diff/摘要、
  `Open file` 按钮（派发 `conversation:file-open` 事件），以及运行中 / 空态 / 错误态。
- 纯展示组件：仅依赖 `@shared/domain/git`、`../diff`（`DiffHunkView`、`DiffStat`）、`./icons`、`./types`
  的 `ToolCardProps`，不新增依赖。

## 2. 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `DiffToolCard.tsx` | `DiffToolCard`（具名 + 默认）、`DiffHunkBlocks`、`filesFromApplyPatchText`、`filesFromUnifiedDiff`、`filesFromEditArguments`、`readToolResult`、`parseToolArguments`、`looksLikePatch`、`normalizeToolName`、`DIFF_TOO_LARGE_MESSAGE`、类型 `DiffFileModel` / `DiffHunkBlock` / `DiffLineRow` / `DiffFileStatus` / `DiffFileVerb` / `ToolResultParts` | 补丁 / diff 工具卡片与共享解析、diff 行渲染 |
| `FileChangesTool.tsx` | `FileChangesTool`（具名 + 默认） | 变更文件列表工具卡片 |

约定：`ToolCardProps` 由 `w4-conv-types` 在 `frontend/src/features/conversation/types.ts` 定义；
本子系统不修改 `types.ts`、`index.ts`、`ToolCallRow.tsx`。

## 3. 组件契约

```ts
import type { ToolCardProps } from './types'; // { message: ConversationMessage; className?: string }

export function DiffToolCard({ message, className }: ToolCardProps): JSX.Element;
export function FileChangesTool({ message, className }: ToolCardProps): JSX.Element;
```

## 4. 行为说明

### DiffToolCard

- 工具名（小写，`-` 归一为 `_`）：`apply_patch`/`applypatch`/`patch` → root `data-testid="apply-patch-tool-call"`，
  播报 `file-create`（单文件 add）否则 `file-edit`；`edit`/`edit_file`/`str_replace_editor`/`create`/`write` 等 →
  `edit-tool-call`，播报 `file-create`（创建）否则 `file-edit`；其它 diff 工具 → `diff-tool-call`，播报 `tool-call`，标题 `View changes`。
- 标题：单文件补丁 `${verb} ${path}`（`verb` = `Create`/`Edit`/`Delete`/`Move`，重命名显示 `old → new`）；
  多文件 `${N} files edited`；无解析结果时 `Apply patch`（补丁工具）或 `Edit/Create <path>`（编辑工具）。
- 折叠行头：`button[data-disclosure-row-button][aria-expanded]`，含图标（失败红色 `ToolIcon`，否则 `FileIcon`）、标题、
  总增删统计 `DiffStat`（`size="ui"`，非失败非运行且有统计时）、运行中 `…`、右端箭头。
- 展开体：`div[data-testid="tool-call-output"]`；失败显示 `pre[data-testid="tool-call-error"]`（自动展开）；
  单文件显示路径栏 + `DiffHunkBlocks`；多文件显示带左侧竖线的文件列表，每文件独立折叠；
  无文件运行中显示 `Running...`，完成态显示 `No diff`。
- `DiffHunkBlocks`：hunk 头行可点击折叠/展开（`DiffHunkView`）；行节点由 `DiffCodeRow` 渲染（old/new 行号、sign、
  文本，`.diff-row-add`/`.diff-row-del`/`.diff-row-ctx` 着色）；空 hunk 显示 `emptyMessage`（默认 `No diff`，move 为
  `File renamed without changes`）；内容区 `max-h-96 overflow-auto`。
- 超大内容：`oldContent`/`newContent` 或补丁长度 > 1,000,000 字符时（同原版 `G`），显示提示头
  `Diff too large; showing new content only`，并附新内容行（最多 2000 行）。
- 补丁多分段：各段间插入 `Separate diff sections` 提示头；统计为各段之和。
- 参数解析：`message.arguments` 支持对象或 JSON 字符串；字符串非 JSON 且形如补丁时直接作为补丁文本；
  `message.content` 仅在无对象参数且形如补丁时回退。

### FileChangesTool

- 工具名：`get_pr_overview` 标题 `Read pull request`，其余（`file_changes`、`list_changes`、`list_file_changes`、
  `get_changed_files`、`changed_files`、`changes`、`get_changes_overview`）标题 `Read changes`。
- 摘要尾部：先 commit 后 file，`${n} commit(s), ${n} file(s)`（原版 `R$`）；同时显示总 `+N -M`。
- 结果解析顺序：结果对象/数组中的文件集合 → 结果文本（补丁 / 统一 diff / JSON / 概览文本 / porcelain 状态 / diff --stat）
  → 参数兜底（补丁 / 文件数组 / 单路径）。
- 列表：`div[data-testid="file-changes-list"]`，每项 `div[data-testid="file-changes-file"][data-file-path][data-status]`，
  内含可展开行（`A`/`M`/`D`/`R` 徽标 `file-changes-status`、路径、`DiffStat`、箭头）、`Open file` 按钮
  （`file-changes-open-file`，派发 `CustomEvent('conversation:file-open', { detail: { path, messageId } })`）。
  展开后 `file-changes-diff`：有 hunk 时 `DiffHunkBlocks`，否则 `+N -M` 摘要（`file-changes-summary`，无统计时 `No diff`）。
- 状态：`status === 'running' | 'streaming'` → 标题后 `…`，无文件时展开显示 `Checking changes`；
  `status === 'failed' | 'error'` 或 `success === false` → 自动展开并显示错误（缺失时 `No error details`），
  折叠时错误预览 `tool-call-error-preview`；无文件完成态显示 `No files changed`（`file-changes-empty`）。
  根节点输出 `data-tool-status`（`running` / `failed` / `completed`）。

## 5. 文案 / testid 对照（原版为准）

| 位置 | 文案 / testid | 原版出处 |
|---|---|---|
| 补丁卡片根 | `apply-patch-tool-call` | `cZ` |
| 编辑卡片根 | `edit-tool-call` | `g$` |
| 补丁单文件动词 | `Create` / `Edit` / `Delete` / `Move` | `$pe` |
| 多文件标题 | `${N} files edited` | `cZ` |
| 补丁空标题 | `Apply patch` | `cZ` |
| 补丁 move 空态 | `File renamed without changes` | `oZ` → `developerSettingsStore` |
| 内嵌 diff 空态 | `No diff` | `rr` 默认 `emptyMessage` |
| 超大 diff | `Diff too large; showing new content only` | `DiffViewer` `Y()` |
| 多分段分隔 | `Separate diff sections` | `DiffViewer` `it` |
| 概览标题 | `Read changes` / `Read pull request` | `z$` |
| 概览摘要 | `${n} commit(s), ${n} file(s)` | `R$` |
| 悬停操作提示 | `View changes` | `PullRequestDetailView` / `WorkspaceView` 按钮 |
| 空态 | `No files changed` | PR 详情 / Workspace / `DiffSurface` |
| 运行中 | `Checking changes` | `useConversationTaskOpener` 文案池 |
| 错误兜底 | `No error details` | 会话工具卡片通用文案 |
| 文件列表根 / 项 | `file-changes-tool-call` / `file-changes-file` / `file-changes-status` | 本轮扩展（原版无列表卡片） |
| 打开文件 | `Open file` + `conversation:file-open` 事件 | `DiffFileHeader` 按钮文案；事件沿用 R4-07 约定 |

## 6. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`（依赖 `w4-conv-types` 在 `./types` 导出 `ToolCardProps`；
  该声明尚未合并到本分支时临时补上声明实测退出码 0，随后还原 `types.ts`）。
- 手工核对原版逐字文案：`apply-patch-tool-call`、`Apply patch`、`files edited`、`File renamed without changes`、
  `No diff`、`Diff too large; showing new content only`、`Separate diff sections`、`Read changes`、`Read pull request`、
  `View changes`、`No files changed`、`Open file`。
