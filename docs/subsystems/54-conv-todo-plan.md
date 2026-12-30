# 54 — 会话计划 / 待办工具卡片

## 组件

| 文件 | 导出 | 说明 |
|---|---|---|
| `frontend/src/features/conversation/TodoList.tsx` | `TodoList`、`PlanTodoItem`、`PlanTodoStatus`、`normalizeTodoStatus`、`todoTitleOf` | 待办清单列表，还原原版 `Cq` / `wK` / `vq` 的列表结构、状态词与图标配色 |
| `frontend/src/features/conversation/PlanToolCard.tsx` | `PlanToolCard`、`ToolCardProps`、`parsePlanItems` | 计划/待办工具卡片（`update_todo` / `update_plan`） |

## 契约

- `PlanToolCard({ message, className }: ToolCardProps)`，`message: ConversationMessage`。
- `TodoList({ items, className }: { items: PlanTodoItem[]; className?: string })`。
- `PlanTodoItem`：`{ id?, title?, content?, status?: PlanTodoStatus | string, done?, checked?, completed? }`。
- `PlanTodoStatus`：`'pending' | 'in_progress' | 'completed' | 'cancelled' | 'blocked'`。

## 行为

- 解析：`message.arguments` 优先，缺省回退 `message.content`；支持 JSON 字符串、数组、对象字段 `todos` / `plan` / `steps` / `items` / `tasks` / `checklist`；条目文本取 `title` / `content` / `text` / `step` / `description`；文本形态支持 markdown 清单行 `- [ ]` / `- [x]`。
- `message.result` 若解析出条目则作为更新后的计划覆盖参数条目。
- 标题：运行中 `Updating todo list`，否则 `Updated todo list`。
- 进度摘要：有条目时 `${completed}/${total} done`，运行中无条目 `Updating`，否则 `No checklist items`；失败时隐藏摘要并显示错误文本。
- 展开区：`Tasks` 标题 + `x/y`（`sr-only` 为 `x of y done`）+ `TodoList`；空态显示 `No checklist items`；默认有条目时展开，可点击头部折叠。
- 样式只使用原版 CSS utility 类，无新增依赖。

## 接入说明

本次范围内未修改 `ConversationTimeline.tsx`；接入时在工具消息分支中按工具名（`update_todo` / `update_plan` 等）选择 `PlanToolCard` 而非 `ToolCallRow`。

## 验收

- `npx tsc --noEmit -p frontend/tsconfig.json` 通过。

## 相关文档

- [调研](../research/54-conv-todo-plan.md)
- [会话详情领域](09-conversation.md)
