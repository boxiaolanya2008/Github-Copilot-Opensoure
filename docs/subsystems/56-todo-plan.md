# S56 子系统 — 计划 / 待办（plan / todo）卡片（R6-04）

实现文件：`frontend/src/features/conversation/PlanToolCard.tsx`、`frontend/src/features/conversation/TodoList.tsx`。
调研记录：`docs/research/56-todo-plan.md`；前序记录：`docs/research/54-conv-todo-plan.md`。
原版依据：`useConversationTaskOpener-Bff7rtj7.js`（`Kce`、`Gce`/`Hce`/`Wce`/`Uce`、`yq`、`Cq`、`wK`、`vq`）、
`useWebSocketTransport-B_zITPWP.js`（`todowrite → update_todo`）、`app-base.part*.css`、`conversation-task-opener.css`。

## 1. 职责

- `PlanToolCard`：会话时间线中 `update_plan` / `update_todo` 等工具调用行，展示标题、进度摘要、状态图标与可展开的计划步骤。
- `TodoList`：计划步骤列表，只展示步骤标题与状态（图标 + 读屏状态词）。
- 纯展示组件，不修改 `types.ts` / `index.ts` / `toolRegistry.tsx`。

## 2. 导出

```ts
export function PlanToolCard({ message, className }: { message: ConversationMessage; className?: string }): JSX.Element;
export function parsePlanItems(source: unknown): PlanTodoItem[];
export function countPlanProgress(source: unknown): { total: number; completed: number };
export type PlanTodoStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled' | 'blocked';
export function normalizeTodoStatus(status: string | undefined): 'pending' | 'in_progress' | 'completed' | 'cancelled' | 'blocked';
export function todoTitleOf(item: PlanTodoItem): string;
export function TodoList({ items, className }: { items: PlanTodoItem[]; className?: string }): JSX.Element;
```

## 3. 行为契约

- 标题：运行中 `Updating todo list`，否则 `Updated todo list`。
- 尾注：失败时不显示；否则 `total > 0` → `${completed}/${total} done`，否则运行中 `Updating`、其余 `No checklist items`。
- 图标：失败 `ErrorIcon text-danger`；`status === 'completed'` 时 `SuccessIcon text-success`；其余无图标。
- 展开面板 `plan-tool-card-panel`：有步骤时显示 `Tasks` + `done/total` + `TodoList`；否则 `plan-tool-card-empty`
  （`Updating` / `No checklist items`）。
- 只显示步骤与状态：不再渲染错误正文或错误预览。
- `TodoList`：`ul[data-testid="todo-list"]`；每项 `li[data-todo-status]` 类 `flex items-start gap-2 px-1 py-0.5`；
  图标容器 `flex size-5 shrink-0 items-center justify-center`；标题 `data-todo-title`，后跟 `sr-only` 状态词
  （`pending` / `in progress` / `done` / `cancelled` / `blocked`）。

## 4. 容器与无障碍

- 根：`plan-tool-card`（`data-tool-name`、`data-tool-status`、`data-plan-tool`）；内部 `tool-call-list-item`。
- 折叠按钮 `plan-tool-card-toggle`：`data-disclosure-row-button`、`aria-expanded`，类与 `Qk`/`un` 一致。
- 面板按钮的默认展开逻辑：有步骤且用户未手动切换时自动展开。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：通过。
- `npx vitest run tests/conversation-tools.test.ts`：18 passed / 15 skipped。
