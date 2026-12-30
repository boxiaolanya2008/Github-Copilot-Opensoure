# S54 子系统 — 会话事件与工具生命周期（后端事件发射）

实现文件：`backend/src/engine/sessionEvents.ts`（纯构造函数）、`backend/src/engine/index.ts`（发射时机）、
`backend/src/engine/llmClient.ts`（reasoning/usage 流式解析）、`shared/src/domain/sessions.ts`（事件类型与载荷接口）。
调研记录：`docs/research/54-conv-events.md`。测试：`backend/test/conversation-events.test.ts`。

## 1. 职责

- 统一构造并向客户端广播 `session_event` 信封：`{ type: 'session_event', session_id, event }`。
- 覆盖原版 reasoning（思考过程）、正文流式、工具生命周期（start/update/complete）、plan/todo 更新、模型切换、用量、
  turn 完成/中止、错误（含 `retryable`）等全部可重建事件，同时保持旧事件名/字段兼容。
- 事件构造函数为纯函数，便于单测；时间戳由引擎单调递增生成（`nowIso()`），保证同一回合事件顺序稳定。
- `event.type` 为共享域别名（`ChatEventType`），`event.source_type` 为原版点分事件名；弱持久增量事件带 `ephemeral: true`。

## 2. 导出契约

`backend/src/engine/sessionEvents.ts`：

| 导出 | 说明 |
|---|---|
| `createSessionEventEnvelope(input)` | 构造 `session_event` 信封；`assistant.message_delta`、`assistant.reasoning_delta`、`tool.execution_update` 默认 `ephemeral: true` |
| `buildUserMessageEvent`、`buildTurnStartEvent`、`buildTurnEndEvent` | 回合边界 |
| `buildReasoningDeltaEvent`、`buildReasoningEvent` | 思考流式增量与完成快照 |
| `buildMessageDeltaEvent`、`buildMessageCompletedEvent` | 正文流式增量与完成 |
| `buildToolStartEvent`、`buildToolUpdateEvent`、`buildToolCompleteEvent` | 工具生命周期 |
| `buildModelChangeEvent`、`buildUsageEvent` | 模型切换、token 用量 |
| `buildPlanUpdatedEvent`、`buildTodosChangedEvent` | plan/todo 更新 |
| `buildSessionAbortEvent`、`buildSessionErrorEvent`、`buildSessionIdleEvent` | 中止、错误、空闲终态 |

`shared/src/domain/sessions.ts` 新增：

- `ChatEventType` 扩展：`reasoning_delta`、`reasoning`、`tool_update`、`plan_update`、`todos_update`、`model_change`、`usage`。
- `SESSION_EVENT_SOURCE_TYPES`：别名 ↔ 原版点分名映射常量。
- 接口：`SessionEventEnvelope`、`SessionEventRecord`、`SessionEventChannel`、各事件 `data` 接口
  （`SessionReasoningDeltaEventData`、`SessionReasoningEventData`、`SessionToolStartEventData`、`SessionToolUpdateEventData`、
  `SessionToolCompleteEventData`、`SessionPlanEventData`、`SessionTodosEventData`、`SessionModelChangeEventData`、
  `SessionUsageEventData`、`SessionErrorEventData`、`SessionTurnEndEventData`、`SessionAbortEventData`、`SessionIdleEventData`）。

`AgentEngine` 新增方法：

| 方法 | 签名 | 说明 |
|---|---|---|
| `updatePlan` | `(sessionId, plan, options?: { turnId?: string }) => boolean` | 广播 `plan_update` / `session.plan_changed`（`data: { plan, turnId?, updatedAt }`）；引擎已 dispose 或 sessionId 为空返回 `false` |
| `setTodos` | `(sessionId, todos, options?: { turnId?: string }) => boolean` | 广播 `todos_update` / `session.todos_changed`（`data: { todos, turnId?, updatedAt }`）；`todos` 非数组或 sessionId 为空返回 `false` |

`llmClient` 扩展：`StreamChatOptions.onReasoningDelta?`、`StreamChatResult.reasoning?`、`StreamChatResult.usage?`（`ChatUsage`）。
OpenAI 兼容解析 `delta.reasoning_content` / `delta.reasoning` / `delta.thinking`（及其 `{content|text}` 嵌套）与 `usage`；
Anthropic 解析 `thinking_delta` 与 `message_start`/`message_delta` 的 usage。`ToolContext` 新增 `onProgress?(update)`。

## 3. 事件清单

| `event.type` | `event.source_type` | `kind` | `ephemeral` | 触发时机 |
|---|---|---|---|---|
| `user_message` | `user.message` | message | — | `startRun` 同步广播 |
| `model_change` | `session.model_change` | message | — | 解析模型成功且与会话记录中的 `modelId`/`model` 不同 |
| `status` | `assistant.turn_start` | status | — | 模型解析完成、开始流式调用前（含 `runId`/`modelId`/`modelName`） |
| `reasoning_delta` | `assistant.reasoning_delta` | delta | true | provider 流式输出思考增量 |
| `reasoning` | `assistant.reasoning` | message | — | 本轮流结束且存在思考文本（含 `durationMs`） |
| `message_delta` | `assistant.message_delta` | delta | true | provider 流式输出正文增量 |
| `message_completed` | `assistant.message` | message | — | 本轮有正文或没有工具调用（含 `reasoningText?`） |
| `usage` | `assistant.usage` | status | — | provider 返回 token 用量 |
| `tool_call` | `tool.execution_start` | message | — | 即将执行工具（含 `startedAt`、`status:'running'`） |
| `tool_update` | `tool.execution_update` | delta | true | 工具启动后立即一条 `message:'Running'`，以及 `onProgress` 回调 |
| `tool_result` | `tool.execution_complete` | message | — | 工具执行结束（含 `success`、`status`、`result`、`startedAt`/`completedAt`/`durationMs`、`exitCode?`、`error?`） |
| `status` | `assistant.turn_end` | status | — | 正常完成（`turnState:'complete'`、`durationMs`） |
| `status` | `session.abort` | status | — | `cancelRun` / 同会话新运行替换旧运行（`reason:'user'\|'replaced'`、`turnState:'cancelled'`、`durationMs`） |
| `error` | `session.error` | status | — | 失败（`errorType`、`code`、`message`、`retryable`） |
| `status` | `session.idle` | status | — | 回合终态：正常/中止（`interrupted:true`）/失败（`failed:true`） |
| `plan_update` | `session.plan_changed` | message | — | `engine.updatePlan(...)` |
| `todos_update` | `session.todos_changed` | message | — | `engine.setTodos(...)` |

字段细节见 `docs/research/54-conv-events.md` §3。

## 4. 事件顺序

正常完成：`user_message` → [`model_change`] → `assistant.turn_start` →
[`tool_call` → `tool_update`* → `tool_result`]* → [`reasoning_delta`* → `reasoning`] → `message_delta`* →
`message_completed` → [`usage`] → `assistant.turn_end` → `session.idle`。

说明：`reasoning` 完成快照在流结束后发射，因此可能位于 `message_delta` 之后、`message_completed` 之前；`reasoning_delta`
始终先于对应的 `message_delta`（若 provider 先输出思考）。

失败：`...` → `session.error` → `session.idle{ failed: true }`。
中止：`...` → `session.abort{ turnState:'cancelled' }` → `session.idle{ interrupted: true }`。

`retryable` 规则：`errorType === 'model_call'` 且 `code` 不属于 `no_model_provider` / `invalid_model` 时为 `true`
（如 `llm_error`）；`engine_error`、`too_many_rounds`、`no_model_provider`、`invalid_model` 为 `false`。

## 5. 持久化

- 正文 assistant 消息、工具消息持久化不变；工具消息新增 `result` 内含 `exitCode?`，`startedAt` 即 `createdAt`。
- 思考内容持久化为独立消息：`{ role:'assistant', kind:'thought', content, status:'streaming' → 'complete', modelId, createdAt }`，
  不参与 `buildTurnMessages` 历史回传（仅 `kind === 'text'` 进入模型上下文）。
- `plan`/`todos` 不写入 `messages`，仅通过事件广播。

## 6. 与前端契约（w4-conv-types）

前端归一化（`chatEvents.ts` / `conversationApi.ts` / `sessionStore.ts`）约定：

- 兼容旧别名与原版点分名：`message_delta`≡`assistant.message_delta`、`message_completed`≡`assistant.message`、
  `tool_call`≡`tool.execution_start`、`tool_result`≡`tool.execution_complete`、`error`≡`session.error`。
- `reasoning_delta`（`data.reasoningId`/`deltaContent`）追加/新建 assistant `kind:'thought'` 流式消息；`reasoning`
  （`data.reasoningId`/`content`/`reasoningText`/`durationMs`）将其置 `complete`。
- `tool_update`（`data.toolCallId`/`message?`/`structured?`）更新对应 `tool:<toolCallId>` 行的进度，不改变 `running` 状态。
- `tool_result` 使用 `data.success`/`data.result`/`data.error`/`data.exitCode`/`data.startedAt`/`data.completedAt`/`data.durationMs`。
- `usage` 更新用量展示；`plan_update` 更新 plan；`todos_update` 更新 todo；`model_change` 沿用原版 `session.model_change` 文案分支。
- `error.retryable === true` 时展示 Retry；`session.idle` 的 `failed`/`interrupted` 作为回合终态标志。

现有前端 `chatEvents.ts` / `conversationApi.ts` 对未知事件类型安全忽略，不破坏旧行为；新事件由后续前端任务接入。

## 7. 验证

```bash
npx tsc --noEmit -p shared/tsconfig.json
npx tsc --noEmit -p backend/tsconfig.json
npx vitest run backend/test/conversation-events.test.ts backend/test/protocol.test.ts
```

`backend/test/conversation-events.test.ts` 覆盖：纯构造函数字段（reasoning/tool 生命周期含 `exitCode`/error/abort/plan/todos/usage）、
引擎流式顺序（reasoning → message → usage → turn_end → idle，含 model_change）、工具 start/update/complete 顺序与字段、
无 provider 不可重试错误、LLM 500 可重试错误、`updatePlan`/`setTodos`、Anthropic thinking_delta 与 usage 解析。

## 8. 限制与差异

- 原版 `tool.execution_progress` / `tool.execution_partial_result` / `tool.shell_output` 未逐个重建，统一为 `tool.execution_update`。
- 未实现 `session.task_complete`、`permission.*`、`elicitation.*`、`subagent.*`、`fusion`、`history_request_id` 回放。
- plan/todo 仅提供事件与引擎方法；尚未注册 `get_session_todos` / `read_plan` / `update_plan` RPC。
