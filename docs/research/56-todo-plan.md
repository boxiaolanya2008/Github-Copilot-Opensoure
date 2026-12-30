# 56 — 计划 / 待办（plan / todo）卡片原版核对（R6-04）

本文记录 `frontend/src/features/conversation/PlanToolCard.tsx` 与 `TodoList.tsx` 对照原版 bundle 的收敛结果。
原版素材目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读）。

## 1. 原版文件清单与依据

| 文件 | 关键符号 | 用途 |
|---|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | `Kce`（`update_todo` 工具行）、`Gce`/`Hce`/`Wce`/`Uce`（参数进度统计）、`yq`（Tasks 面板）、`Cq`（待办列表）、`wK`（状态图标）、`vq`（状态词）、`Qk`/`un`（状态行与折叠行） | 标题、尾注、图标、进度统计与清单结构 |
| `Conversation-DTjFx5aJ.js` | 时间线 `tool-call-list-item` / `tool-call-list-item-key` | 宿主行容器 |
| `useWebSocketTransport-B_zITPWP.js` | `todowrite → update_todo` 别名、工具类别 `update_todo → plan` | 工具名归一 |
| `ConversationLoadingRow-DKNSjd_p.js` | `plan` 运行中文案 `Updating the plan` | 辅助文案参考 |
| `app-base.part*.css` | `text-body-ui`、`text-muted`、`text-disabled`、`text-icon-muted`、`text-success`、`text-danger`、`text-severe` 等 | 卡片与清单 class token |
| `useConversationTaskOpener-Fs_o9AXK.css` | 会话时间线行样式 | 行布局 |

## 2. 原版逐字文案与逻辑

### 2.1 工具行（`Kce`）

- 标题：运行中 `Updating todo list`，否则 `Updated todo list`。
- 尾部：`total > 0` → `${completed}/${total} done`；否则运行中 `Updating`、非运行 `No checklist items`。
- 失败（`failed`）：不显示尾部摘要，只显示红色错误图标（`Ah`、`size={12}`、`text-danger`）；
  `completed`：成功图标（`text-success`）；其余无图标。
- 原版 `interaction` 为 `static`，没有错误正文、没有额外元数据。

### 2.2 参数进度（`Gce` / `Hce` / `Wce` / `Uce`）

- `Hce`：字符串 `trim` 后尝试 `JSON.parse`；数组直接使用，对象取 `todos`；解析失败按清单文本。
- `Uce`：按行匹配 `/^\s*[-*]\s+\[( |x|X)\]\s*(.*)$/`，匹配行计数，`[x]`/`[X]` 计完成。
- `Wce`：数组项为对象且 `content`/`title`/`text` 至少一项为字符串；`status` 为 `completed`/`done` 或
  `done`/`completed`/`checked === true` 计完成。

### 2.3 清单（`yq` / `Cq` / `wK` / `vq`）

- 标题 `Tasks`；计数 `done/total`（可见 `aria-hidden` + `sr-only` `${done} of ${total} done`）。
- 列表 `ul` 类 `-mx-1 flex flex-col`；`li` 类 `flex items-start gap-2 px-1 py-0.5`，带 `data-todo-status`。
- 图标容器 `flex size-5 shrink-0 items-center justify-center`；标题 `min-w-0 break-words text-body-medium`，
  `pending` 附加 `text-muted`；标题节点 `data-todo-title`，后跟 `sr-only` 状态词。
- 状态词：`pending` → `pending`、`in_progress` → `in progress`、`done` → `done`、`blocked` → `blocked`。
- 图标：`done` 完成图标 `text-success`；`in_progress` 旋转图标 `text-muted`；`blocked` 阻塞图标 `text-severe`；
  `pending` 空心图标 `text-icon-muted`。

## 3. R6-04 重建实现与清理

### 3.1 `PlanToolCard.tsx`

- 展示内容仅限计划步骤与状态：折叠行（图标 + `Updating/Updated todo list` + 进度摘要 + 箭头）与展开面板
  （`Tasks` + `done/total` + `TodoList`）。
- **移除**：错误正文 `extractError()`、折叠错误预览 `plan-tool-card-error-preview`、面板错误 `plan-tool-card-error`；
  失败时按原版仅显示红色 `ErrorIcon` 并隐藏尾部摘要。
- 保留：`plan-tool-card`、`plan-tool-card-toggle`、`plan-tool-card-panel`、`plan-tool-card-empty`、
  `tool-call-list-item`、`data-plan-tool`、`data-tool-status`；导出 `ToolCardProps`、`parsePlanItems`、`countPlanProgress`、`PlanToolCard`。
- 面板空态：运行中 `Updating`，否则 `No checklist items`。

### 3.2 `TodoList.tsx`

- 只渲染步骤标题与状态图标/状态词，结构对齐 `Cq`：`li` 类 `flex items-start gap-2 px-1 py-0.5`、`data-todo-status`。
- **移除**：`data-todo-active` 与 `in_progress` 行背景高亮 `bg-control-transparent-hover`（原版无）。
- 保留状态 `pending | in_progress | completed | cancelled | blocked`（`cancelled` 为重建扩展，使用 `text-muted` + 删除线）。

## 4. 与原版的差异

1. 原版 `Kce` 为不可展开静态行；重建保留折叠面板以展示步骤清单（任务契约与既有 testid）。
2. 原版清单面板位于 composer popover（`yq`），重建渲染在卡片展开区内并复用同一套 `TodoList`。
3. 重建新增 `cancelled` 状态（原版无）与 `in_progress` / `cancelled` 文本样式。
4. 工具名同时接受 `update_plan` / `update_todo` / `update_todos` / `todowrite` / `todo_write` / `plan` / `write_plan`。
5. 条目解析兼容 `todos` / `plan` / `steps` / `items` / `tasks` / `checklist` 字段与 `result` 覆盖。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：0 退出码。
- `npx vitest run tests/conversation-tools.test.ts`：18 passed / 15 skipped。
