# 74 流式工具参数前端接入（R8-02）

## 1. 原版依据（bundle 反编译数据）

原版目录：`github-app-no-soure/files/github-exe-extracted/assets`。

| 文件 | 发现 |
| --- | --- |
| `conversationIngest-FjyAWpRC.js` | 仅导出会话 ingest actions（`processSessionEvent`、`rebuildSessionFromEvents`、`hydrateSessionMessages` 等），不包含事件字段映射；事件归约在 `useWebSocketTransport-B_zITPWP.js`。 |
| `useWebSocketTransport-B_zITPWP.js` | 流式 ephemeral 事件集合 `$be = {assistant.message_start, assistant.message_delta, assistant.reasoning_delta, assistant.tool_call_delta}`；权威（非 ephemeral 提交）集合 `exe = {assistant.message, assistant.reasoning, tool.execution_start, tool.execution_complete}`。`assistant.tool_call_delta` 走 `NWn(e,t)`：读取 `toolCallId`，若 `toolCallsById` 尚无该调用，记入 `toolCallsBeingWritten`（toolCallId → toolName 或 null，用于标记"参数仍在生成中"）；`tool.execution_start` 到达时清除标记并登记 `toolCallsById`。`tool.execution_update` / `tool.execution_partial_result` / `tool.shell_output` 作用于已存在的调用。 |
| `Conversation-DTjFx5aJ.js` | 时间线读取 `toolCallsBeingWritten` 并在 `toolCallsById` 未建立前使用流式占位；工具卡片在 `argument`/`result` 就绪后渲染，完成态由 `tool.execution_complete` 权威事件覆盖。 |

结论：原版把 `assistant.tool_call_delta` 作为 `tool.execution_start` 之前的"参数写入中"事件，但反编译 transport 未暴露累积参数字符串（只保留 `toolCallsBeingWritten` 标记）。重建项目按该语义补充显式参数增量事件，并在前端 reducer 中累积成可逐行解析的 JSON 文本，供写作/编辑卡片流式渲染使用。

## 2. 事件契约（R8-01 后端 → R8-02 前端）

前端同时兼容以下事件名（`event.type` 或 `event.source_type`）：

| 事件名 | 语义 | 增量字段（按优先级） |
| --- | --- | --- |
| `tool.arguments_delta`（规范事件；canonical type `tool_delta`） | 工具参数 JSON 文本增量 | `argumentsDelta` / `arguments_delta` / `deltaArguments` / `delta_arguments` / `partialJson` / `partial_json` / `partialArguments` / `partial_arguments` / `argumentsPartial` / `arguments_partial` / `inputJson` / `input_json` / `deltaContent` / `delta` / `content` / `deltaText`（字符串追加）；`arguments` / `args` / `input`（字符串追加，对象则整体替换） |
| `tool.parameters_delta` | 同上（别名） | 同上 |
| `assistant.tool_call_delta` | 原版参数写入事件（ephemeral） | 同上 |
| `tool.execution_update` | 运行中更新，可携带参数增量与进度/输出 | `partial_json` 等增量字段 + `message`/`progress`/`structured.output` + `outputDelta`；完整 `arguments` 对象会替换累积文本 |
| `assistant.message_delta` 内嵌 tool_use 分片 | OpenAI `tool_calls[]` / Anthropic `content[] = [{type:'tool_use', input}]` | `toolCalls` / `tool_calls` / `toolUse` / `tool_use` / `toolCallDelta` / `tool_call_delta` / `toolArguments` / `tool_arguments`，以及 `content:[{type:'tool_use'\|'tool_call'}]` |
| `tool.execution_complete` / `tool_result` | 最终态 | `arguments`/`args`/`input`（提供则覆盖）、`result`/`output`、`success`、`error` |

通用字段：`toolCallId`（兼容 `tool_call_id` / `callId` / `call_id` / `id`）、`toolName`（兼容 `tool_name` / `name`）、`turnId` / `index`（缺 toolCallId 时生成稳定键 `call:<turnId>:<index>` 或 `call:<turnId>:0`）。

## 3. 前端映射

修改文件：

- `frontend/src/features/conversation/types.ts`：`ConversationMessage` 新增可选字段 `partialArguments?: string`、`streaming?: boolean`、`outputDelta?: string`（不破坏现有字段）。
- `frontend/src/features/chats/chatEvents.ts`（`sessionStore` 实时路径 `applyChatEvent`、`normalizeStoredMessages`）：
  - `LEGACY_TYPE_MAP` 新增 `tool.execution_update` / `tool.execution_progress` / `tool.shell_output` / `tool.execution_partial_result` → `tool_update`，`tool.arguments_delta` / `tool.parameters_delta` / `assistant.tool_call_delta` → `tool_delta`。
  - `tool_delta`：按 `toolCallId` 查找/创建 `id = tool:<toolCallId>` 的单条消息，累加文本到 `content`、`arguments`、`partialArguments`，设置 `streaming: true`、`status: 'running'`、`toolPhase: 'running'`；已 settled（complete/failed/cancelled）的消息不再被增量修改。
  - `message_delta`：先处理内嵌 tool_use 分片，再按原逻辑追加助手文本；只有分片没有文本时不创建空助手消息。
  - `tool_update`：可携带参数增量、进度文案、输出块（追加 `output` 并记录最新 `outputDelta`）。
  - `tool_result` / `tool.execution_complete`：若事件带最终 `arguments` 则覆盖；否则把累积的 `partialArguments` 尝试 `JSON.parse` 写入 `arguments`；清空 `partialArguments`，`streaming: false`，写入 `result`/`output`/状态；没有既有行时创建 `tool:<toolCallId>`（kind `tool_call`），保证不产生重复行。
  - 状态 settle（`idle`/`aborted`）时把 `streaming` 置 `false`。
  - `normalizeStoredMessages` 保留 `partialArguments`/`streaming`/`outputDelta`。
- `frontend/src/features/conversation/conversationApi.ts`（`applySessionEvent`、`normalizeConversationMessage` 及历史 `foldEventHistory`）：
  - `CANONICAL_EVENT_TYPES.tool_delta = 'tool.arguments_delta'`；新增 `tool.arguments_delta` / `tool.parameters_delta` / `assistant.tool_call_delta` / `tool_delta` 分支，复用与 chatEvents 相同的累积语义（按 `toolCallId` 用 `updateToolMessage` 合并，不新建重复行）。
  - `tool.execution_update` 扩展参数增量、`outputDelta` 与 `streaming`；`tool.execution_progress` / `tool.shell_output` / `tool.execution_partial_result` 同步 `streaming`/`outputDelta`。
  - `tool.execution_start` 保留已有 `partialArguments`，`streaming: true`。
  - `tool.execution_complete` 覆盖最终 `arguments`/`result`，清空 `partialArguments`，`streaming: false`。
  - `status`/`turn_end`/`session.idle`/`session.abort` settle 时清 `streaming`。
  - `normalizeConversationMessage` 保留 `partialArguments`/`streaming`/`outputDelta`。

下游消费约定（供 R8-03 WriteFileTool/EditFileTool、R8-05 契约测试）：

- 流式期间：`message.status === 'running'`、`message.streaming === true`、`message.partialArguments` 为累积 JSON 文本（可能未闭合，需容错解析 `content`/`old_string`/`new_string`），`message.content` 与 `message.arguments` 同为该累积文本。
- 完成后：`message.streaming === false`、`message.status === 'complete' | 'failed'`、`message.arguments` 为解析后的对象（或原始字符串）、`message.result`/`message.output` 为最终结果。

## 4. 测试

`tests/r8-tool-stream-ingest.test.ts`（14 项）：

- 多段 `tool.arguments_delta` 合并为单条消息并标记 streaming；
- `write_file` 的 `content` 逐行增长（partial JSON 容错解析）；
- `tool.execution_complete` 覆盖最终 arguments/result、清空 streaming 且无重复行；
- 完成事件未带 arguments 时把累积 partial JSON 解析为 arguments；
- `assistant.message_delta` 内嵌 tool_use 分片（OpenAI 风格 `tool_calls` 与 Anthropic 风格 `content` 块）；
- `tool.execution_update` 追加参数增量、进度与输出（`output`/`outputDelta`）；
- `normalizeStoredMessages` / `normalizeConversationMessage` 保留 streaming 字段；
- conversationApi 路径：别名事件累积、与历史恢复行合并去重、完成态覆盖、session.idle settle。
