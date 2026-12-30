# S56 子系统 — Diff / 文件变更工具卡片（R6-04）

实现文件：`frontend/src/features/conversation/DiffToolCard.tsx`、`frontend/src/features/conversation/FileChangesTool.tsx`。
调研记录：`docs/research/56-diff-cards.md`；前序记录：`docs/research/54-conv-tool-diff.md`。
原版依据：`useConversationTaskOpener-Bff7rtj7.js`（`apply-patch-tool-call`、`edit-tool-call`、`z$`）、
`useWebSocketTransport-B_zITPWP.js`（补丁解析与统计）、`DiffViewer-DRsaPty8.js`（内嵌 diff `wt`）、
`diffRenderShared-CM_26_rf.js`、`StartupPermissionPrompt-B3VSX06M.js`（`rr`）、`Styles/original/diff-surface.css` /
`diff-viewer.css` / `app-base.part*.css`。

## 1. 职责

- `DiffToolCard`：对话时间线中的 `apply_patch` / `patch` / diff 类工具卡片，只展示 diff 本体
  （文件头、hunk 头、行号、`+`/`-` 行、增删统计、超大/多分段提示、错误与空态）。
- `FileChangesTool`：`get_changes_overview` / `get_pr_overview` 的静态概览行，只展示标题与变更统计
  （`N commits, M files`），不展开文件列表，不渲染原始 JSON。
- 纯展示组件，不修改 `types.ts` / `index.ts` / `toolRegistry.tsx`。

## 2. 导出

| 文件 | 导出 |
|---|---|
| `DiffToolCard.tsx` | `DiffToolCard`（具名 + 默认）、`DiffHunkBlocks`、`filesFromApplyPatchText`、`filesFromUnifiedDiff`、`filesFromEditArguments`、`readToolResult`、`isJsonText`、`parseToolArguments`、`looksLikePatch`、`normalizeToolName`、`DIFF_TOO_LARGE_MESSAGE`；类型 `DiffFileModel` / `DiffHunkBlock` / `DiffLineRow` / `DiffFileStatus` / `DiffFileVerb` / `ToolResultParts` |
| `FileChangesTool.tsx` | `FileChangesTool`（具名 + 默认） |

```ts
import type { ToolCardProps } from './types'; // { message: ConversationMessage; className?: string }

export function DiffToolCard({ message, className }: ToolCardProps): JSX.Element;
export function FileChangesTool({ message, className }: ToolCardProps): JSX.Element;
```

## 3. 行为契约

### DiffToolCard

- 工具名（`normalizeToolName`：trim、小写、`-` → `_`）：
  - `apply_patch` / `applypatch` / `patch` → `apply-patch-tool-call`，单文件 `add` 播报 `file-create`，否则 `file-edit`；
  - `edit` 族 → `edit-tool-call`；其它 → `diff-tool-call`，标题 `View changes`。
- 标题：单文件 `${verb} ${displayPath}`；多文件 `${N} files edited`；补丁无结果 `Apply patch`。
- 折叠行头：`button[data-disclosure-row-button][aria-expanded]`；失败红色 `ToolIcon`，否则 `FileIcon`；总 `DiffStat size="ui"`
  仅在非失败非运行且有统计时显示；运行中 `…`；右端箭头。
- 展开体 `div[data-testid="tool-call-output"]`：失败时 `pre[data-testid="tool-call-error"]`（自动展开，兜底 `No error details`）；
  单文件 `diff-tool-file`；多文件 `diff-tool-files`（每文件独立折叠）；无文件运行中 `Running...`；完成态 `No diff`。
- 原始 JSON 不会进入界面：`readToolResult` 不对对象/数组做 `JSON.stringify`；错误文本过滤 `{…}` / `[…]` 文本。
- `DiffHunkBlocks`：`diff-tool-surface`；空 hunk 显示 `emptyMessage`（默认 `No diff`，move 无改动 `File renamed without changes`）。
- 超大 diff（> 1,000,000 字符）：`Diff too large; showing new content only` + 新内容最多 2000 行；多分段插入 `Separate diff sections`。

### FileChangesTool

- 根 `data-testid="file-changes-tool-call"`、`data-a11y-chat-announcement="tool-call"`、`data-tool-name`、`data-tool-status`。
- 静态行：图标（失败红色 `ToolIcon`；运行中无图标；其余 `FileIcon text-muted`）、标题（`get_pr_overview` → `Read pull request`，
  其余 → `Read changes`）、尾部摘要（`${n} commit(s), ${n} file(s)`，仅非运行非失败且计数 > 0 时显示，`text-disabled`）。
- 计数来源：结果对象/数组 → 结果文本（JSON、`changed_files_total:`、`commit_log:`、`diff_stat:`、补丁/diff）→ 参数兜底。
- 不展示文件列表、不展开、不显示错误正文、不显示任何原始 JSON。

## 4. 逐字文案对照

| 位置 | 文案 / testid | 原版出处 |
|---|---|---|
| 补丁根 / 编辑根 / 变更根 | `apply-patch-tool-call` / `edit-tool-call` / `file-changes-tool-call` | `cZ` / `g$` / `z$`（根 testid 为重建契约） |
| 补丁动词 | `Create` / `Edit` / `Delete` / `Move` | `$pe` |
| 多文件标题 / 空标题 | `${N} files edited` / `Apply patch` | `cZ` |
| move 空态 / 内嵌空态 | `File renamed without changes` / `No diff` | `oZ` / `rr` |
| 超大 diff / 多分段 | `Diff too large; showing new content only` / `Separate diff sections` | `wt` / `it` |
| 概览标题 | `Read changes` / `Read pull request` | `z$` |
| 概览摘要 | `${n} commit(s), ${n} file(s)` | `R$` |
| 错误兜底 | `No error details` | 通用工具卡片 |

## 5. 依赖与限制

- 复用 `features/diff` 的 `DiffHunkView` / `DiffCodeRow` / `DiffStat` 与 `@shared/domain/git` 的 diff 解析。
- 其余与原版差异见 `docs/research/56-diff-cards.md` §4（intraline 高亮、横向滚动同步、`contextLines` 折叠、`JD` 元信息等）。

## 6. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：通过。
- `npx vitest run tests/conversation-tools.test.ts`：18 passed / 15 skipped。
