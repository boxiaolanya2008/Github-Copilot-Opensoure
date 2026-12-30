# 74 — 后端流式工具参数增量调研（R8-01）

任务：模型还在输出 tool call 参数（`write_file` / `edit_file` 的 `content` / `new_string` 等）时，就把参数分片实时广播给客户端，让写入/编辑的 diff 可以逐行生成，而不是等整个 tool call 完成后才一次性出现。

## 1. 原版依据（只读 bundle）

目录：`github-app-no-soure/files/github-exe-extracted/assets`

| 文件 | 依据 |
|---|---|
| `useWebSocketTransport-B_zITPWP.js` | 事件名枚举包含 `assistant.tool_call_delta`，与 `assistant.message_start` / `assistant.message_delta` / `assistant.reasoning_delta` 同属"预览/流式"事件集合（`$be`）；`NWn` 处理 `assistant.tool_call_delta` 时从 `data.toolCallId` / `data.toolName` 把该工具调用标为 `writing`（参数仍在生成），`PWn` 在 `tool.execution_start` 到达后移出 `toolCallsBeingWritten`，`FWn` 在 `assistant.turn_start` 清空。`exe` 集合（`assistant.message`、`assistant.reasoning`、`tool.execution_start`、`tool.execution_complete`）与 `$be` 同时被识别为可合并的流式事件。 |
| `launch-CI2b2JVZ.js` | `nh(e)` 把 `ephemeral === true` 的上述预览事件归类为 `preview`；`HC(e,t,n,r)` 是 `assistant.tool_call_delta` 的投影 reducer：只接受 `data.toolCallId`，可选 `data.toolName`，把工具卡状态置为 `writing`；`tool.execution_start` 的 `WC` 负责移除 `writing` 状态并读取 `data.arguments`。 |
| `Conversation-DTjFx5aJ.js` | 会话视图（由 `useWebSocketTransport` 提供事件流）通过同一事件集合渲染流式工具卡与工具执行详情。 |
| `conversationIngest-FjyAWpRC.js` | 会话事件写入/归一化路径，与上述事件类型集合一致（`assistant.tool_call_delta` 含在流式预览集合内）。 |

结论：原版流式参数事件名是 **`assistant.tool_call_delta`**，属于 `ephemeral: true` 的预览事件，在 `tool.execution_start` 之前到达，字段至少包含 `toolCallId`、可选 `toolName`。原版该事件只标记"参数写入中"，本重建后端在保持同名、同语义与 `ephemeral` 的基础上**附加**参数字符串分片字段，让客户端可以直接渲染实时 diff。

## 2. 现有后端流式路径（改动前）

- `backend/src/engine/llmClient.ts`（引擎实际使用的流式实现，`backend/src/engine/index.ts` 的 `streamChat` 来自这里）：
  - OpenAI 兼容：`POST {baseUrl}/chat/completions` SSE，`delta.tool_calls[].function.arguments` 只累加进 `pendingCalls`，流结束后一次性 `safeParseArguments`。
  - Anthropic：`content_block_delta` / `input_json_delta.partial_json` 只累加进 `toolBlocks`，`flushToolBlocks` 在流结束时才解析。
  - `StreamChatOptions` 只有 `onDelta` / `onReasoningDelta`，没有工具参数增量回调。
- `backend/src/llm/client.ts`（provider 客户端 / 工作流用，`testProviderConnection` 等）：同样只在流结束后 `onToolCall` 一次性回调。
- `backend/src/engine/sessionEvents.ts`：只有 `tool.execution_start`（`tool_call`）/ `tool.execution_update`（`tool_update`）/ `tool.execution_complete`（`tool_result`）。
- `shared/src/domain/sessions.ts`：`ChatEventType` 与 `SESSION_EVENT_SOURCE_TYPES` 中没有 `tool_call_delta` / `assistant.tool_call_delta`。

## 3. 本次改动

### 3.1 共享事件契约（`shared/src/domain/sessions.ts`）

- `ChatEventType` 新增 `'tool_call_delta'`。
- `SESSION_EVENT_SOURCE_TYPES.toolCallDelta = 'assistant.tool_call_delta'`。
- 新增 `SessionToolCallDeltaEventData`：

| 字段 | 类型 | 说明 |
|---|---|---|
| `toolCallId` | `string` | 工具调用 id（OpenAI `call_...` / Anthropic `toolu_...`），与最终 `tool.execution_start` 一致 |
| `toolName` | `string?` | 工具名（流式分片里已解析出时携带） |
| `turnId` | `string?` | 当前 turn |
| `argumentsDelta` | `string` | 本次新增的原始 JSON 参数分片（OpenAI `function.arguments` / Anthropic `partial_json`） |
| `contentField` | `string?` | 若分片位于 `content`/`new_string`/`new_str`/`file_text`/`text`/`old_string` 等字符串字段，给出字段名 |
| `contentDelta` | `string?` | 该字段本次新增的**已解码**文本片段（可用于逐行 diff） |
| `index` | `number?` | 工具调用在流中的序号 |

### 3.2 LLM 流式解析层

`backend/src/llm/client.ts` 新增并导出：

- `ToolCallStreamDelta`：`{ index, id, name, argumentsDelta, arguments, contentField?, contentDelta? }`。
- `ToolArgumentTextState` / `advanceToolArgumentText(argumentsJson, previous)`：从累积的参数 JSON 前缀中定位 `content` / `new_string` / `new_str` / `file_text` / `text` / `old_string` 字符串字段，按 JSON 转义规则增量解码（含 `\n`、`\"`、`\\`、`\uXXXX` 与末尾不完整转义符处理），返回未给出的已解码后缀。

`StreamChatOptions` 新增 `onToolCallDelta?: (delta: ToolCallStreamDelta) => void`（`backend/src/llm/client.ts` 与 `backend/src/engine/llmClient.ts` 均有）：

- OpenAI 兼容 SSE：每个非空的 `delta.tool_calls[].function.arguments` 分片立即回调 `onToolCallDelta`（不再等 `[DONE]`）。
- Anthropic SSE：每个非空的 `content_block_delta` / `input_json_delta.partial_json` 分片立即回调。
- 流结束后的 `onToolCall` / 返回的 `toolCalls` 保持不变（完整参数）；缺失 id 时的回退 id 统一为 `call_${index}`（OpenAI）/ `toolu_${index}`（Anthropic），与增量事件一致。

### 3.3 引擎事件广播

`backend/src/engine/sessionEvents.ts` 新增 `buildToolCallDeltaEvent(ctx, data)`：

```json
{
  "type": "session_event",
  "session_id": "<sessionId>",
  "event": {
    "id": "<uuid>",
    "type": "tool_call_delta",
    "source_type": "assistant.tool_call_delta",
    "kind": "delta",
    "ephemeral": true,
    "timestamp": "2026-...",
    "data": {
      "toolCallId": "call_1",
      "toolName": "write_file",
      "turnId": "turn_1",
      "argumentsDelta": "{\"path\":\"a.txt\",\"content\":\"line1\\n",
      "contentField": "content",
      "contentDelta": "line1\n",
      "index": 0
    }
  }
}
```

`backend/src/engine/index.ts` 在每轮 `streamChat` 调用中传入 `onToolCallDelta`，对每个分片广播上述事件（受 run 取消/完成/引擎销毁守卫）。事件顺序：`user.message` → `assistant.turn_start`（及可选 reasoning / message_delta）→ 多个 `assistant.tool_call_delta` → `tool.execution_start` → `tool.execution_update` → `tool.execution_complete` → … → `assistant.turn_end` → `session.idle`。

### 3.4 向后兼容

- 新事件是**新增**的事件类型，原 `tool.execution_start`（`type: 'tool_call'`）/ `tool.execution_update` / `tool.execution_complete`（`type: 'tool_result'`）的名称、字段与时序不变，最终 `tool.execution_start.data.arguments` 仍是完整解析后的对象。
- 新事件带 `ephemeral: true`，不落库；忽略未知事件的客户端（包括当前前端 `sessionStore` / `conversationApi` 的默认分支）行为与改动前完全一致。
- `onToolCallDelta` 是可选回调，未传入时零额外开销。

## 4. 文件清单

| 文件 | 改动 |
|---|---|
| `shared/src/domain/sessions.ts` | `ChatEventType`、`SESSION_EVENT_SOURCE_TYPES.toolCallDelta`、`SessionToolCallDeltaEventData` |
| `backend/src/llm/client.ts` | `ToolCallStreamDelta`、`advanceToolArgumentText`、`onToolCallDelta` 触发（OpenAI + Anthropic） |
| `backend/src/llm/index.ts` | 导出新增类型与辅助函数 |
| `backend/src/llm/README.md` | 说明工具参数增量回调 |
| `backend/src/engine/llmClient.ts` | `onToolCallDelta` 触发（OpenAI + Anthropic），回退 id 对齐 |
| `backend/src/engine/sessionEvents.ts` | `buildToolCallDeltaEvent` |
| `backend/src/engine/index.ts` | 接入 `onToolCallDelta` 广播、`LegacyEventType` |
| `backend/src/engine/README.md` | 说明新事件 |
| `backend/test/streaming-tool-args.test.ts` | 新增：fake LLM SSE 分片驱动真实解析/引擎 |
| `docs/research/74-streaming-tool-args.md`、`docs/subsystems/74-streaming-tool-args.md` | 文档 |

## 5. 验证

```
npx tsc --noEmit -p backend/tsconfig.json
npx tsc --noEmit -p shared/tsconfig.json
npx vitest run backend/test/streaming-tool-args.test.ts backend/test/llm-client.test.ts tests/llm-stream.test.ts
```
