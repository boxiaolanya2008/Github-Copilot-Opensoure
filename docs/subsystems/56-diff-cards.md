# S56 子系统 — Diff / 文件变更工具卡片（R5-07）

实现文件：`frontend/src/features/conversation/DiffToolCard.tsx`、`frontend/src/features/conversation/FileChangesTool.tsx`。
调研记录：`docs/research/56-diff-cards.md`（原版取证与逐项差异）；上一轮记录：`docs/research/54-conv-tool-diff.md`、
`docs/subsystems/54-conv-tool-diff.md`。
原版依据：`assets/useConversationTaskOpener-Bff7rtj7.js`（`apply-patch-tool-call`、`edit-tool-call`、`z$` 概览行）、
`assets/useWebSocketTransport-B_zITPWP.js`（补丁解析 `nme`/`lme`/`sa`/`ame`、统计 `Vve`/`Hve`/`Bve`、动词 `$pe`）、
`assets/DiffViewer-DRsaPty8.js`（内嵌 diff `wt`/`it`/`K`/`J`/`q`/`Y`/`G`）、`assets/StartupPermissionPrompt-B3VSX06M.js`（`rr`）、
`assets/DiffStat-CjerlshW.js`、`assets/DiffSurfaceV4-BGsAOV3i.css`（重建为 `frontend/src/styles/original/diff-surface.css`）。

## 1. 职责

- `DiffToolCard`：还原对话时间线中 `apply_patch` / `patch` / diff 类工具卡片的折叠与展开渲染，解析统一 diff、
  `apply_patch` 补丁文本、`edit` 风格参数以及工具结果中的 patch/diff，输出文件头、hunk 头（可折叠）、行号、
  `+`/`-` 着色（`.diff-row-add` / `.diff-row-del` / `.diff-row-ctx`）、增删统计、超大提示与多分段提示。
- `FileChangesTool`：还原 `get_changes_overview` / `get_pr_overview` 概览行，并扩展为变更文件列表卡片：
  路径、`A`/`M`/`D`/`R` 徽标、`+N -M` 统计、点击展开 diff、空态/错误/运行中、打开文件。
- 纯展示组件。依赖 `@shared/domain/git`、`../diff`（`DiffHunkView`、`DiffCodeRow`、`DiffStat`）、`./icons`、`./types`。
  不新增依赖，不修改 `types.ts` / `index.ts` / `toolRegistry.tsx`。

## 2. 导出

| 文件 | 导出 |
|---|---|
| `DiffToolCard.tsx` | `DiffToolCard`（具名 + 默认）、`DiffHunkBlocks`、`filesFromApplyPatchText`、`filesFromUnifiedDiff`、`filesFromEditArguments`、`readToolResult`、`parseToolArguments`、`looksLikePatch`、`normalizeToolName`、`DIFF_TOO_LARGE_MESSAGE`；类型 `DiffFileModel` / `DiffHunkBlock` / `DiffLineRow` / `DiffFileStatus` / `DiffFileVerb` / `ToolResultParts` |
| `FileChangesTool.tsx` | `FileChangesTool`（具名 + 默认） |

```ts
import type { ToolCardProps } from './types'; // { message: ConversationMessage; className?: string }

export function DiffToolCard({ message, className }: ToolCardProps): JSX.Element;
export function FileChangesTool({ message, className }: ToolCardProps): JSX.Element;
```

## 3. 行为契约

### DiffToolCard

- 工具名（`normalizeToolName`：trim、小写、`-` → `_`）：
  - `apply_patch` / `applypatch` / `patch` → `data-testid="apply-patch-tool-call"`，单文件 `add` 播报 `file-create`，否则 `file-edit`；
  - `edit` / `edit_file` / `editfile` / `str_replace_editor` / `str_replace` / `replace` / `replace_in_file` / `create` / `write` / `write_file` / `create_file` → `edit-tool-call`；注册表当前将 `edit`/`write`/`create` 分别路由到 `EditFileTool`/`WriteFileTool`，该分支仅作直接调用兼容；
  - 其它 diff 工具 → `diff-tool-call`，标题 `View changes`。
- 解析顺序（`resolveDiff`）：参数补丁文本 → `old_string`/`new_string` 合成 → 结果中的 patch/diff（字符串、对象字段、JSON 字符串、嵌套 `result`）。
- 标题：单文件 `${verb} ${displayPath}`（`Create`/`Edit`/`Delete`/`Move`，重命名 `old → new`）；多文件 `${N} files edited`；
  补丁无解析结果 `Apply patch`；编辑类无内容 `Edit/Create <path>`。
- 折叠行头：`button[data-disclosure-row-button][aria-expanded]`；图标（失败 `ToolIcon` 红色，否则 `FileIcon`）、标题、
  总 `DiffStat size="ui"`（非失败非运行且有统计）、运行中 `…`、右端箭头。
- 展开体 `div[data-testid="tool-call-output"]`：失败时 `pre[data-testid="tool-call-error"]`（自动展开，兜底 `No error details`）；
  单文件 `diff-tool-file`（路径栏 + `DiffHunkBlocks`）；多文件 `diff-tool-files`（左侧竖线列表，每文件独立折叠）；
  无文件运行中 `Running...`；完成态 `No diff`。
- `DiffHunkBlocks`：`diff-tool-surface`（`max-h-96 overflow-auto`）；hunk 头 `DiffHunkView`，内容行 `DiffCodeRow`；
  空 hunk 显示 `emptyMessage`（默认 `No diff`，move 无改动 `File renamed without changes`）。
- 超大 diff：旧/新内容或补丁 > 1,000,000 字符 → 提示头 `Diff too large; showing new content only` + 新内容最多 2000 行。
- 多分段补丁：段间插入 `Separate diff sections` 提示头，增删统计累加。

### FileChangesTool

- 标题：`get_pr_overview` → `Read pull request`，其余 → `Read changes`；尾部摘要 `${n} commit(s), ${n} file(s)`（先 commit 后 file）。
- 数据来源：结果对象/数组 → 结果文本（补丁 / 统一 diff / JSON / 概览文本 / porcelain / `git diff --stat`）→ 参数兜底。
- 列表：`file-changes-list`，每项 `file-changes-file[data-file-path][data-status]`；徽标 `file-changes-status`
  （`A`/`M`/`D`/`R`）、等宽路径、`DiffStat`、可展开行；展开体 `file-changes-diff`：有 hunk 渲染 `DiffHunkBlocks`，
  否则摘要 `file-changes-summary`（`+N -M` 或 `No diff`）；行尾 `Open file`（`file-changes-open-file`）派发
  `window` 的 `CustomEvent('conversation:file-open', { detail: { path, messageId } })`。
- 状态：`running`/`streaming` 显示 `…`，无文件展开 `Checking changes`；空态 `No files changed`；失败自动展开错误，
  折叠时 `tool-call-error-preview`；根节点 `data-tool-status` = `running` / `failed` / `completed`。

## 4. 逐字文案对照

| 位置 | 文案 / testid | 原版出处 |
|---|---|---|
| 补丁根 / 编辑根 / 概览根 | `apply-patch-tool-call` / `edit-tool-call` / `file-changes-tool-call` | `cZ` / `g$` / `z$`（后两者按重建命名扩展） |
| 补丁动词 | `Create` / `Edit` / `Delete` / `Move` | `$pe` |
| 多文件标题 | `${N} files edited` | `cZ` |
| 补丁空标题 | `Apply patch` | `cZ` |
| move 空态 | `File renamed without changes` | `oZ` |
| 内嵌 diff 空态 | `No diff` | `rr` |
| 超大 diff | `Diff too large; showing new content only` | `wt` / `Y()` |
| 多分段 | `Separate diff sections` | `it` |
| 概览标题 | `Read changes` / `Read pull request` | `z$` |
| 概览摘要 | `${n} commit(s), ${n} file(s)` | `R$` |
| 悬停提示 | `View changes` | PR 详情 / 工作区按钮 |
| 空态 / 运行中 / 错误兜底 | `No files changed` / `Checking changes` / `No error details` | `DiffSurface` / 会话工具卡片 |
| 文件列表 / 徽标 / 打开 | `file-changes-list` / `file-changes-file` / `file-changes-status` / `Open file` | 本轮需求扩展 |

## 5. 依赖与已知限制

- 复用 `features/diff` 的 `DiffHunkView` / `DiffCodeRow` / `DiffStat` 与 `@shared/domain/git` 的 diff 解析；
  未直接使用 `DiffSurface`（它依赖整份 `DiffDocumentFile[]` 行清单、评论与 Reviewed 状态，不适合工具卡片的片段 diff）。
- `ToolCardShell` 尚未合并到本分支；按契约未创建该文件，两个卡片使用本地 `TRIGGER_CLASS` 常量（样式与其余工具卡片一致），
  合并后可替换为该组件，DOM/testid 不变。
- `toolRegistry.tsx` 尚未登记 `get_changes_overview` / `get_pr_overview` 别名（不在本轮 `files_owned`），
  需由注册表维护方补充；组件内部标题/摘要逻辑已就绪。
- 其余与原版的差异（intraline 高亮、横向滚动同步、`contextLines` 未改动行折叠、`JD` 元信息等）见
  `docs/research/56-diff-cards.md` §4。

## 6. 验证

- `npx vitest run tests/conversation-tools.test.ts`：18 passed / 15 skipped。
- `npx tsc --noEmit -p frontend/tsconfig.json`：本组件两文件无诊断；全项目仅余 `toolRegistry.tsx:122-136`
  `McpElicitationDialog` props 不匹配的既有并行错误，待其修复合并后应为 0 退出码。
