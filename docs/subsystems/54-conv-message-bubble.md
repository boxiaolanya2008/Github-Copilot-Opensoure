# 54 — 消息气泡（用户 / 助手呈现与悬停操作行）

对应任务：R4-04。实现文件：`frontend/src/features/conversation/MessageBubble.tsx`；
调研记录：`docs/research/54-conv-message-bubble.md`。

## 1. 职责

`MessageBubble` 渲染会话时间线中的单条消息行（`role: user | assistant | system`），对外导出
`MessageBubble`、`MessageBubbleProps`（默认导出同名组件），调用方为
`ConversationTimeline.tsx`，props 保持兼容：`role`、`content`、`messageId?`、`createdAt?`、
`streaming?`、`status?`、`className?`。

## 2. 用户消息

- 行：`group/message my-2 flex w-full justify-end`，
  `data-testid="conversation-message-row"`、`data-role="user"`、`data-status`、`data-entities="row"`。
- 气泡：`data-testid="user-message-bubble"`、`data-user-message-bubble`、`data-markdown-compact`、
  `data-selectable="true"`；class 为
  `w-fit max-w-full text-body-medium font-normal rounded-large px-3 py-2.5`，
  默认变体 `ml-auto bg-muted text-default [--inline-code-background:var(--background-color-neutral-muted)]`，
  等待中（`status` 为 `pending`/`optimistic`）变体
  `ml-auto border-overlay border-overlay-dashed bg-default text-default opacity-75`。
- 正文由 `MarkdownLite` 渲染（内层 `[data-markdown-root]`），长文本 `wrap-anywhere` 换行，不做折叠。
- 操作行：`data-testid="user-message-actions"` 悬停/聚焦淡入（`group-hover/message`、
  `group-focus-within/message`、150ms）；左侧绝对定位区显示 `Pending` 或时间戳；
  复制按钮 `aria-label="Copy user message"`、`title` 为 `Copy`/`Copied`。

## 3. 助手消息

- 行：`group/message flex w-full justify-start`，`data-role="assistant"`，
  `data-status` 为 `status ?? (streaming ? 'streaming' : 'complete')`。
- 正文容器：`py-2`（失败状态追加 `text-danger`），带
  `data-assistant-message-id`、`data-entities="text"`、`data-markdown-compact`、
  `data-markdown-breakout`、`data-selectable="true"`、`data-a11y-chat-announcement="conversation"`，
  非流式且有 `messageId` 时 `data-a11y-announcement-id={messageId}`。
- 状态：
  - `streaming && content.length === 0`：渲染 `p.text-body-ui.leading-body-ui.text-muted[data-testid="assistant-message-pending"]`，文案 `Working`。
  - `status` 为 `interrupted`/`cancelled`、非流式且有正文：在正文后渲染
    `p.text-body-small.text-muted[data-a11y-chat-announcement="conversation"]`，文案 `Incomplete response`，
    `data-a11y-announcement-id="${messageId}::incomplete"`。
- 操作行：有正文或 `createdAt` 时渲染，外层 `-mt-1 flex items-center gap-2`，
  内层 `flex min-w-0 items-center gap-1`，工具条 `data-testid="assistant-message-actions"`
  含 `has-[[aria-expanded=true]]` / `has-[[aria-pressed=true]]` 保持可见规则；
  复制按钮 `aria-label="Copy assistant message"`、`title` 为 `Copy response`/`Copied`；
  时间戳包裹在 `span.ml-1.flex.min-w-0.items-center.pl-1`，class
  `max-w-72 shrink truncate rounded-tiny! text-body-small text-muted`。
- 复制反馈：复制成功切换为内联对勾图标并保持 1500ms，与 `Copied` 提示一致。

## 4. 系统消息

保留原有简化分支：`data-role="system"`，正文 `text-body-ui leading-body-ui text-muted` + 可选时间戳。
时间线与 `ModelChangeRow` 继续承担模型变更/错误/系统通知的专用渲染。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json` 通过。
- 未改动 `MarkdownLite.tsx`、`types.ts`、`icons.tsx`、`format.ts` 与调用方 `ConversationTimeline.tsx`。

## 6. 已知限制

见 `docs/research/54-conv-message-bubble.md` §4–§5：未还原附件 chips、书签/更多操作菜单（fork、gist、费用）、
排队消息编辑/移除、相对时间 tooltip，以及富 markdown（KaTeX/mermaid/代码高亮）。
