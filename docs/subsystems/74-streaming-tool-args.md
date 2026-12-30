# S74 子系统 — 流式工具参数增量（R8-01）

Owned paths: `backend/src/llm/**`, `backend/src/engine/**`, `backend/src/agent/**`, `shared/src/domain/sessions.ts`, `backend/test/streaming-tool-args.test.ts`, `docs/research/74-streaming-tool-args.md`, `docs/subsystems/74-streaming-tool-args.md`.

调研记录与依据（原版 `assistant.tool_call_delta` 语义、bundle 文件清单）：`docs/research/74-streaming-tool-args.md`。

## 1. 目的

模型流式输出 tool call 参数期间，后端立即把每个参数分片广播为 `session_event`，使客户端可以在 `write_file` / `edit_file` 等工具真正执行之前逐行渲染 diff（原版 `assistant.tool_call_delta` 预览事件）。最终 `tool.execution_start` / `tool.execution_complete` 事件保持原样。

## 2. 事件契约

| 项 | 值 |
|---|---|
| 信封 | `{ type: 'session_event', session_id, event }` |
| `event.type` | `tool_call_delta`（`ChatEventType` 新增成员） |
| `event.source_type` | `assistant.tool_call_delta`（`SESSION_EVENT_SOURCE_TYPES.toolCallDelta`） |
| `event.kind` | `delta` |
| `event.ephemeral` | `true`（不落库） |

`data`（`SessionToolCallDeltaEventData`）：

| 字段 | 类型 | 说明 |
|---|---|---|
| `toolCallId` | string | 与最终 `tool.execution_start.data.toolCallId` 相同 |
| `toolName` | string? | 已解析出的工具名 |
| `turnId` | string? | 当前 turn |
| `argumentsDelta` | string | OpenAI `delta.tool_calls[].function.arguments` 或 Anthropic `input_json_delta.partial_json` 分片 |
| `contentField` | string? | 分片位于 `content` / `new_string` / `new_str` / `file_text` / `text` / `old_string` 字段时的字段名 |
| `contentDelta` | string? | 该字段本次新增的已解码文本 |
| `index` | number? | 工具调用在流中的序号 |

同一 `toolCallId` 的所有 `argumentsDelta` 依次拼接等于最终参数的原始 JSON 字符串；`contentDelta` 依次拼接等于对应字段的最终字符串值。

## 3. 流式路径

1. CLI/聊天触发 `startRun` → `executeRun` → `streamChat`（`backend/src/engine/llmClient.ts`）。
2. SSE 解析：OpenAI 兼容每收到 `delta.tool_calls[].function.arguments` 分片即调用 `onToolCallDelta`；Anthropic 每收到 `content_block_delta` / `input_json_delta.partial_json` 即调用。
3. `advanceToolArgumentText`（`backend/src/llm/client.ts`，`onToolCallDelta` 的 `contentField` / `contentDelta` 由它计算）对累积参数前缀增量解码目标字符串字段。
4. `engine/index.ts` 在 `onToolCallDelta` 回调中调用 `buildToolCallDeltaEvent` 并 `broadcast`。
5. 流结束后：`onToolCall` / `result.toolCalls` 产出完整参数 → 现有工具循环执行 → 广播 `tool.execution_start`（`tool_call`）、`tool.execution_update`（`tool_update`）、`tool.execution_complete`（`tool_result`）。

事件顺序：`assistant.turn_start` → 若干 `assistant.tool_call_delta` → `tool.execution_start` → `tool.execution_update` → `tool.execution_complete` → … → `assistant.turn_end` → `session.idle`。

## 4. 导出契约

`shared/src/domain/sessions.ts`：`ChatEventType`（含 `tool_call_delta`）、`SESSION_EVENT_SOURCE_TYPES.toolCallDelta`、`SessionToolCallDeltaEventData`。

`backend/src/engine/sessionEvents.ts`：`buildToolCallDeltaEvent(ctx, data)`。

`backend/src/llm/client.ts` / `backend/src/llm/index.ts`：`ToolCallStreamDelta`、`ToolArgumentTextState`、`advanceToolArgumentText`、`StreamChatOptions.onToolCallDelta`。

`backend/src/engine/llmClient.ts`：`StreamChatOptions.onToolCallDelta`。

## 5. 兼容性

- 新增事件类型，不修改既有事件名与字段；忽略未知事件（或只 switch 已知类型）的客户端行为不变。
- `ephemeral: true` 事件不进入 SQLite `messages`/`records`。
- `onToolCallDelta` 可选；缺失时解析层行为与原实现一致。

## 6. 验证

```
npx tsc --noEmit -p backend/tsconfig.json
npx tsc --noEmit -p shared/tsconfig.json
npx vitest run backend/test/streaming-tool-args.test.ts backend/test/llm-client.test.ts tests/llm-stream.test.ts
```

`backend/test/streaming-tool-args.test.ts` 覆盖：事件构造器字段、OpenAI 分片驱动真实引擎（多个增量、顺序在 `tool.execution_start` 之前、拼接等于完整参数与文件内容、最终事件兼容）、Anthropic `input_json_delta` 驱动真实引擎（`new_string`）、`backend/src/llm/client.ts` 的 `onToolCallDelta`（OpenAI + Anthropic）。
