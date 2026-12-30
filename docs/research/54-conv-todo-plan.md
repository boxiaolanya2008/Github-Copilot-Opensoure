# 54 — 计划 / 待办（plan / todo）工具卡片原版调研

## 原版依据

| 主题 | 原版 chunk | 关键符号 / 字符串 |
|---|---|---|
| 工具名归一 | `useWebSocketTransport-B_zITPWP.js` | `todowrite → update_todo`；工具类别映射 `update_todo → plan` |
| 工具行渲染 | `useConversationTaskOpener-Bff7rtj7.js` | `Kce`（注册表 `nle.update_todo`） |
| 进度解析 | 同上 | `Hce` / `Gce` / `Wce` / `Uce` / `Vce` |
| 清单列表与状态图标 | 同上 | `yq`、`Cq`、`wK`、`vq` |
| 计划工具摘要统计 | `launch-CI2b2JVZ.js` | `id:\`plan\`, match:{names:[\`update_todo\`]}, words:{running:\`Updating plan\`, done:\`Updated plan\`}, summary: \`Updated plan\` |
| 运行中状态文案 | `ConversationLoadingRow-DKNSjd_p.js` | `case\`plan\`: return \`Updating the plan\`` |
| 计划面板（非工具卡片） | `WorkspaceView-Chy-k-E3.js` | `Plan`、`No plan yet`、`Tasks will appear here once a plan is created.`、`Edit plan source` |
| 计划提交动作 | `WorkspaceView-Chy-k-E3.js` | `va({type:\`update_plan\`, session_id, content})` |

### 工具行（Kce）逐字文案与逻辑

- 标题：运行中 `Updating todo list`，否则 `Updated todo list`。
- 尾部：`total > 0` 时为 `${completed}/${total} done`；否则运行中 `Updating`，非运行 `No checklist items`。
- 失败（`failed`）时不显示尾部摘要；`completed` 显示成功图标（`text-success`），`failed` 显示错误图标（`text-danger`），其余无图标。
- 原版 `interaction` 为 `static`，无展开面板。

### 参数解析（Hce / Gce / Wce / Uce）

- `Hce`：字符串先 `trim`，空串返回空；`JSON.parse` 成功时数组直接返回、对象取 `todos`、解析结果为字符串时返回该字符串；解析失败返回原字符串（文本形态）。数组直接返回；对象取 `todos`。
- `Uce`：文本按 `\n` 分行，用 `Vce = /^\s*[-*]\s+\[( |x|X)\]\s*(.*)$/` 匹配清单项；匹配行计总数，`[x]`/`[X]` 计完成。
- `Wce`：数组项须为对象且 `content` / `title` / `text` 之一为字符串；`status` 小写为 `completed` 或 `done`，或 `done === true` / `completed === true` / `checked === true` 计完成。

### 任务清单面板（yq / Cq / wK / vq）

- 标题 `Tasks`；计数 `done/total`，`aria-hidden` 可见文本与 `sr-only` 文本 `${done} of ${total} done`；触发按钮 `aria-label` 为 `${done}/${total} todos done`。
- 列表 `ul` 类：`-mx-1 flex flex-col`。
- 列表项 `li`：`flex items-start gap-2 px-1 py-0.5`，带 `data-todo-status`。
- 状态图标容器：`flex size-5 shrink-0 items-center justify-center`；文字容器：`min-w-0 break-words text-body-medium`，`pending` 加 `text-muted`；标题节点带 `data-todo-title`；后跟 `sr-only` 状态词。
- 状态 → 图标/颜色：
  - `done`：完成图标，`text-success`。
  - `in_progress`：旋转图标（`size:small`，srText `In progress`），`text-muted`。
  - `blocked`：阻塞图标，`text-severe`。
  - `pending`：默认空心图标，`pendingClassName` 默认 `text-muted`（yq 传 `text-icon-muted`）。
- `vq` 状态词：`pending → pending`、`in_progress → in progress`、`done → done`、`blocked → blocked`。

## 重建实现

- `frontend/src/features/conversation/TodoList.tsx`：导出 `PlanTodoItem`、`PlanTodoStatus`、`normalizeTodoStatus`、`TodoList`。状态集合 `pending | in_progress | completed | cancelled | blocked`，渲染时 `completed` 使用原版 `done` 文案与图标；新增 `cancelled`（原版无，使用带横线的圆圈图标，`text-muted` + 删除线）。
- `frontend/src/features/conversation/PlanToolCard.tsx`：导出 `ToolCardProps`、`parsePlanItems`、`PlanToolCard`。标题、尾部摘要、空态、错误预览、运行中状态沿用 Kce 逐字文案；解析兼容 JSON 字符串、数组、对象多字段名（`todos` / `plan` / `steps` / `items` / `tasks` / `checklist`），字段项取 `title` / `content` / `text` / `step` / `description`，状态兼容 `status` 字符串与 `done` / `completed` / `checked` 布尔；`result` 若解析出条目则覆盖展示更新后的计划；文本形态支持原版 `Vce` 清单正则。

## 与原版差异

1. 原版工具行 `Kce` 是静态摘要行，不展开；重建卡片支持折叠/展开以展示步骤列表（契约要求）。
2. 原版清单面板在 composer 的 popover 中（`yq`/`Cq`），不在工具行内；重建把同一套 `TodoList` 渲染进卡片展开区，并使用 `Tasks` 标题与 `N of M` 无障碍文案。
3. 增加 `cancelled` 状态、`line-through` 与 `in_progress` 行高亮（`bg-control-transparent-hover` + `data-todo-active`），原版无对应样式。
4. 原版失败时仅显示错误图标并隐藏摘要；重建额外显示错误文本（`result` 的 `error` / `message` / `detail` 或字符串，缺省 `No error details`，取自 ToolCallRow）。
5. 工具名同时接受 `update_plan` / `update_todo` / `update_todos` / `todowrite` / `todo_write` / `plan` / `write_plan`。
