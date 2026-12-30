# 68 — Thinking / Reasoning 子系统

## 1. 范围

- 前端渲染：`frontend/src/features/conversation/ThoughtRow.tsx`（`ReasoningActivityRow` / `ThoughtRow`）、`ReasoningBlock.tsx`。
- 前端事件归一化：`frontend/src/features/conversation/conversationApi.ts`（导出 reducer，供 `features/conversation` 公共 API 与测试使用）与 `frontend/src/features/chats/chatEvents.ts`（会话页实际运行路径，经 `frontend/src/stores/sessionStore.ts` 调用）。
- 后端产生：`backend/src/engine/llmClient.ts`（读取流式推理）、`backend/src/engine/index.ts`（持久化 `kind: 'thought'` 消息并广播事件）、`backend/src/engine/sessionEvents.ts`（`reasoning_delta` / `reasoning` / `message_completed` 信封）。
- 调研记录：[docs/research/68-thinking.md](../research/68-thinking.md)

## 2. 事件契约

后端广播 `{ type: 'session_event', session_id, event }`，`event` 形如：

```json
{
  "id": "<uuid>",
  "type": "reasoning_delta",
  "source_type": "assistant.reasoning_delta",
  "kind": "delta",
  "timestamp": "<ISO>",
  "ephemeral": true,
  "data": { "reasoningId": "rsn_...", "messageId": "msg_...", "deltaContent": "...", "turnId": "..." }
}
```

完成时：

```json
{
  "type": "reasoning",
  "source_type": "assistant.reasoning",
  "kind": "message",
  "data": { "reasoningId": "rsn_...", "messageId": "msg_...", "content": "...", "reasoningText": "...", "durationMs": 1234 }
}
```

`message_completed` 可附带 `reasoningText`、`reasoningId`、`durationMs` 用于回补。

前端接受的事件名：`reasoning_delta` / `assistant.reasoning_delta` / `reasoning.delta` 与 `reasoning` / `assistant.reasoning`，增量字段 `deltaContent | deltaText | delta | content | reasoningText`，完成字段 `content | reasoningText | deltaContent`，耗时字段 `durationMs | duration_ms`。

## 3. 数据模型

`ConversationMessage`（`frontend/src/features/conversation/types.ts`）中思考消息：

- `kind: 'reasoning' | 'thought' | 'thinking'`，`role: 'assistant'`，`isThought: true`，`isReasoning: true`。
- 合并键 `id = reasoning:<reasoningId ?? messageId ?? turnId>`；增量追加 `content` 并同步 `reasoningText`。
- 状态：流式 `status: 'streaming'`（首帧时间写入 `startedAt`/`createdAt`）；完成 `status: 'complete'`，写入 `completedAt` 与 `durationMs`。
- 持久化消息：引擎写入 `records.messages`，`kind: 'thought'`、`status: 'streaming' | 'complete'`，重新加载时 `normalizeStoredMessages` 保留 `kind/status/durationMs/thoughtMs/startedAt/completedAt`。

## 4. 渲染契约（`ReasoningActivityRow`）

- 无内容（trim 后为空）返回 `null`。
- 进行中：显示 `Thinking`（shimmer），`data-streaming="true"`。
- 完成：显示 `Thought for <n>s`（`durationMs/thoughtMs` 优先，否则 `completedAt - startedAt`，缺省 1s）。
- 折叠：默认取设置 `conversation.reasoning.collapsed`（默认 `true`），本地点击可覆盖；展开后写入 `reasoning-visibility` 的 `hasExpandedReasoning`（`reasoningVisibility.ts`）。
- DOM 契约：`data-testid="assistant-reasoning-progress"`、`assistant-reasoning-toggle`、`assistant-reasoning-body`、`data-disclosure-row-button`、`data-standalone-reasoning`、`data-entities="reasoning"`、`data-a11y-chat-announcement="reasoning"`。
- 首次折叠进行中 5 秒后显示 `Ctrl+Alt+R`（Mac `Ctrl+T`）展开提示，展开过后不再显示。
- 展开正文用 `MarkdownLite` 渲染，外层 `ml-[6.5px] border-l border-muted pl-4`，斜体正文。

## 5. 验收

- `npx tsc --noEmit -p backend/tsconfig.json && npx tsc --noEmit -p frontend/tsconfig.json`
- `npx vitest run backend/test/conversation-events.test.ts tests/conversation-components.test.ts`
- 手工/QA：模型流式返回 `reasoning_content` 或 Anthropic `thinking_delta` 时，对话中出现 `Thinking` 行并随增量更新；完成后变为 `Thought for Xs`；点击展开显示推理文本；刷新后持久化消息仍显示思考块。

## 6. 已知差异

- 历史消息重新加载耗时字段透传缺失（`backend/src/commands/sessions.ts` 的 `normalizeSessionMessage` 不在本子系统 owner 范围），回退显示 `Thought for 1s`。
- 原版 `showThinkingWhenNoIntent` 加载态未改动。
