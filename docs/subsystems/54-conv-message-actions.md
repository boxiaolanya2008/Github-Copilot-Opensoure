# S54 子系统 — 消息操作行与剪贴板（MessageActions）

实现目录：`frontend/src/features/conversation/`
调研记录：`docs/research/54-conv-message-actions.md`

## 1. 职责

- 还原原版消息操作行（助手与用户）的复制、重试、编辑、反馈与更多菜单，保持原版 `aria-label` / tooltip 文案、悬停与键盘聚焦淡入、流式进行中隐藏规则。
- 提供可复用的 `useClipboard` hook，复制成功后维持 1500ms `Copied` 状态，`navigator.clipboard` 不可用或被拒绝时回退到 `document.execCommand('copy')`。
- 不修改 `MessageBubble.tsx`，不依赖其它 worker 的新文件。

## 2. 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `useClipboard.ts` | `useClipboard` | 返回 `{ copy, copied, error }`；1500ms 后复位；组件卸载清理定时器 |
| `MessageActions.tsx` | `MessageActions`, `MessageActionsProps`, `MessageFeedbackValue`（另默认导出 `MessageActions`） | 消息操作行组件与 portal 更多菜单/反馈 popover |

页面接入由 `MessageBubble.tsx` 的 owner 决定；当前 `MessageBubble.tsx` 未改动。

## 3. 组件契约

```ts
export type MessageFeedbackValue = 'positive' | 'negative';

export interface MessageActionsProps {
  messageId: string;
  content: string;
  role: ConversationRole;            // 仅 'user' | 'assistant' 渲染
  streaming?: boolean;               // true 时返回 null
  onRetry?: () => void;              // assistant：显示 Retry 按钮
  onEdit?: () => void;               // 显示 Edit 按钮（aria-label "Edit message"）
  className?: string;                // 追加到根节点
  assistantName?: string;            // 反馈文案中的名称，默认 "Copilot"
  onFeedback?: (value: MessageFeedbackValue, reason?: string) => void;
  onShareAsGist?: () => void;        // 提供后显示更多菜单与 "Share as secret gist"
  onFork?: () => void;               // 提供后显示更多菜单与分叉项
  forkLabel?: string;                // 分叉项文案，默认 "Fork session from response"
}
```

### useClipboard

```ts
export function useClipboard(): {
  copy: (text: string) => Promise<boolean>;
  copied: boolean;
  error: string | null;
};
```

- `copy(text)`：优先 `navigator.clipboard.writeText`；不可用或 Promise reject 时回退隐藏 `textarea` + `document.execCommand('copy')`，完成后恢复原有选区。
- 成功：`copied=true` 并返回 `true`，1500ms 后复位；连续调用会重置定时器。
- 失败：`copied=false`、`error="Couldn't copy. Try selecting it and copying manually."`、返回 `false`。
- 卸载时清理定时器。

### MessageActions 行为

- 根节点：`data-testid="message-actions"`、`data-message-id`、`data-role`；class 为原版操作容器：
  `mt-1 flex items-center gap-1 transition-opacity duration-150 pointer-events-none opacity-0 group-hover/message:… group-focus-within/message:… has-[[aria-expanded=true]]:… has-[[aria-pressed=true]]:…`，用户消息追加 `justify-end`。
- 流式（`streaming`）或角色不是 user/assistant 时返回 `null`。
- 复制按钮：
  - 助手：`aria-label="Copy assistant message"`，`title="Copy response"`；`content` 为空/纯空白时不渲染。
  - 用户：`aria-label="Copy user message"`，`title="Copy"`；内容为空时禁用。
  - 复制成功后图标切换为对勾，`aria-label` 与 `title` 变为 `Copied`。
- 重试按钮：仅助手且传入 `onRetry`；`aria-label="Retry"`，`title="Retry with a different model"`，点击调用 `onRetry`。
- 编辑按钮：传入 `onEdit` 时渲染；`aria-label="Edit message"`，`title="Edit"`，带 `data-edit-message-button=""`。
- 反馈（仅助手）：赞 `aria-label="Copilot worked well"`、踩 `aria-label="Copilot didn't work well"`，`aria-pressed` 反映状态，提交后 `aria-disabled`；点击踩打开 portal 弹层：
  - 标题 `Help us improve Copilot`
  - textarea `aria-label` / placeholder `What could Copilot have done better? (optional)`
  - `Skip` 与 `Send feedback` 按钮
  - 提交/跳过/点赞后公告 `Thanks for the feedback.` 并调用 `onFeedback`
- 更多菜单：仅当提供 `onShareAsGist` 或 `onFork` 时渲染触发按钮（`aria-label="More response actions"`、`title="More options"`、`aria-haspopup="menu"`、`aria-expanded`）；菜单通过 `createPortal(..., document.body)` 渲染为 `fixed z-context-menu min-w-52 rounded-large surface-floating bg-clip-padding px-1 py-2`，根据触发器位置向上/下翻转并水平夹取到视口内，Escape/外部点击/滚动/缩放关闭。
- 复制错误以 `role="alert"` 的 sr-only 文本暴露。

## 4. 验收与验证

- 命令：`npx tsc --noEmit -p frontend/tsconfig.json`（本次已通过）。
- 依赖的 CSS 工具类（`group-hover/message`、`group-focus-within/message`、`has-[[aria-expanded=true]]`、`has-[[aria-pressed=true]]`、`surface-floating`、`z-context-menu`、`bg-button-invisible-active`、`min-w-52` 等）均存在于 `frontend/src/styles/original/**` 的已编译规则中。
- 未接入页面/未新增测试：`MessageBubble.tsx` 与 `tests/**` 不在本任务 files_owned 内。
