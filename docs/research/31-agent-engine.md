# R31 调研 — 后端会话流式引擎（Agent Engine）

源切片目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
本文件记录从原版 bundle 中抽取到的会话事件、状态模型、任务开场与流式语义，以及重建实现（v3 真实 LLM + 工具循环）的映射。

## 1. 来源切片与结论

| 源文件 | 大小 | 内容 | 结论 |
|---|---:|---|---|
| `useWebSocketTransport-B_zITPWP.js` | 4.0 MB | 传输层 + 会话事件归约器（事件类型、`session_event` 封装、历史分片、运行时绑定） | `session_event` 是服务端推送的核心信封；内层 `event.type` 使用 `dot.` 命名 |
| `Conversation-DTjFx5aJ.js` | 269 KB | 对话视图组件（滚动、时间线、侧聊天、composer 区域） | 仅渲染层；不定义服务端事件形状 |
| `useConversationTaskOpener-Bff7rtj7.js` | 1.66 MB | 会话任务开场/状态文案（`Running`/`Failed`/`Completed`/`Idle`/`Working`/`Starting session` 等） | 状态标签属于前端展示；服务端只发事件 |
| `sessionStatusModel-B2IFbxg5.js` | 8.5 KB | 会话状态优先级模型与展示映射 | 状态枚举与排序可复用于文档/状态事件命名 |
| `missionControlStatusDescription-jtCd_XAg.js` | 376 B | 离线状态文案（`Unknown`/`Creating`/`Connecting`/`Shutting down`/离线） | 纯提示文案，不影响引擎 |
| `agentLoopDesign-qWkV0TbH.js` | 207 B | 仅一个 React Context（默认值 `` `current` ``） | “agent loop” 在本切片只是 UI 标记，无引擎逻辑 |
| `useConversationTaskOpener-Fs_o9AXK.css` | 1.5 KB | 任务行 shimmer/折叠样式 | 前端视觉，不参与后端 |

### 1.1 `session_event` 信封（真实形状）

在 `useWebSocketTransport-B_zITPWP.js` 中找到事件分发代码：

```text
case`event`: t({type:`session_event`, session_id:e, ...n.runtime_generation!==void 0&&{runtime_generation:n.runtime_generation}, ...n.runtime_binding_id!==void 0&&{runtime_binding_id:n.runtime_binding_id}, event:n.event});
case`batch`: for(let r of n.events) t({type:`session_event`, session_id:e, ...})
```

- 顶层：`{ type: 'session_event', session_id, runtime_generation?, runtime_binding_id?, event }`
- 实时事件（无 `history_request_id`）通过 `e.type === 'session_event' && e.history_request_id === void 0` 判定。
- 每个 `event` 带有 `id`（UUID）、`type`、`timestamp`、可选 `parentId`、`ephemeral`、`data`（`ephemeral` 事件不落库）。

### 1.2 内层事件类型（grep 统计，按出现次数）

| 事件类型 | 次数 | 数据字段（从归约器抽取） |
|---|---:|---|
| `user.message` | 52 | `content`、`transformedContent`、`displayContent`、`source`、`messageId`、`attachments`、`isAutopilotContinuation` |
| `assistant.turn_start` | 27 | 回合边界，触发任务完成/归属重置 |
| `assistant.turn_end` | 14 | 清理该回合挂起的 shell/progress 输出 |
| `assistant.message` | 25 | `content`、`messageId`、`reasoningText?` |
| `assistant.message_delta` | 23 | `deltaContent`、`messageId`（流式增量） |
| `assistant.reasoning` / `assistant.reasoning_delta` | 14 / 23 | `content` / `deltaContent`、`reasoningId` |
| `tool.execution_start` | 58 | `toolCallId`、`toolName`、`arguments`、`turnId`、`fusion` |
| `tool.execution_progress` | 16 | `toolCallId`、`message`、`structured` |
| `tool.execution_partial_result` | 14 | `toolCallId` |
| `tool.shell_output` | 29 | `toolCallId`（终端增量输出） |
| `tool.execution_complete` | 48 | `toolCallId`、`toolName`、`success`、`result.content`、`exitCode` |
| `session.idle` | 36 | 会话空闲（回合/任务结束信号） |
| `session.abort` | 注释/状态集合 | 用户中止 |
| `session.error` | 29 | `errorType`（如 `model_call`、`persistence`、`notification`、`engine`）、`message`、`turnEnded` |
| `session.task_complete` | 24 | `outcome`、`success`、`headline`、`blockedActions` |
| `session.model_change` | 18 | `previousModel`、`newModel`、`reasoningEffort`、`contextTier` |
| `session.start` / `session.resume` / `session.shutdown` | 10 / 15 / 15 | 会话生命周期 |
| `session.warning` | 13 | `warningType` |
| `permission.requested` / `permission.completed` | 8 / 7 | `requestId` |
| `subagent.started` / `subagent.completed` / `subagent.failed` | 9 / 3 / 4 | 子代理生命周期 |
| `assistant.usage` | 7 | `model`、`usageScope`（`turn`） |

`ephemeral` 事件集合：`$be = [assistant.message_start, assistant.message_delta, assistant.reasoning_delta, assistant.tool_call_delta]`，
`exe = [assistant.message, assistant.reasoning, tool.execution_start, tool.execution_complete]`。
`session.error` 语义：`Rg(e)` 以 `data.errorType === 'model_call' && data.turnEnded !== true` 判定终止回合的模型调用错误。

### 1.3 会话状态模型

`sessionStatusModel-B2IFbxg5.js` 定义的状态与优先级（数值越小越优先）：

| 状态 | 优先级 | 展示映射 |
|---|---:|---|
| `answer-required` | 0 | 同状态 |
| `failed` | 1 | 同状态 |
| `interrupted` | 2 | 同状态 |
| `paused` | 3 | 同状态 |
| `working` | 4 | 同状态（`loading` 映射为 `working`） |
| `loading` | 5 | → `working` |
| `completed` | 6 | 同状态；`merge-ready` 且 `facts.unread` 时映射为 `completed` |
| `merge-ready` | 7 | 未读时才显示 |
| `agent-merge-updates` | 8 | 不显示 |
| `idle` | 9 | 不显示 |

状态事实（`facts`）：`pull-request`（含 `state`、`mergeReady`、`agentMerge`）、`location`（`category`）、
`scheduled`、`workflowOwned`、`ownWindow`、`pinned`。目录行状态会按子项优先级取最高。

### 1.4 模型标识（源 bundle 中出现）

`gpt-5.6-sol`、`gpt-5.6-sol-fast`、`gpt-5.6-luna`、`gpt-5.6-terra`、`gpt-5.5`、`gpt-5.4`、`gpt-5.3-codex`、
`claude-opus-5`、`claude-opus-4.8`、`claude-opus-4.7`、`claude-opus-4.6`、`claude-opus-4.6-fast`、
`claude-opus-4.6-1m`、`claude-sonnet-4.6`。原版模型图标位于 `model-icons/`。
重建 v3 不再内置模型目录，模型来自用户在 Settings → Model providers 配置的真实 provider（`records.model_providers`）。

### 1.5 工具名

原版 `tool.execution_start` 的 `toolName` 直接透传（如 `ask_user`、`exit_plan_mode`、`task`），展示层归类为 `bash`（cli-command）、
`view`（file-read）等。重建 v3 工具集为真实工作区工具：`read_file`、`write_file`、`list_dir`、`search_files`、`run_command`、
`git_status`、`git_diff`（`backend/src/agent/tools.ts`），对应 `backend/src/engine/toolsFallback.ts` 兜底实现。

## 2. 原版 → 重建命名映射

| 原版/混淆名 | 重建领域名 |
|---|---|
| `session_event` 分发（`ONt`） | `emitEvent`（`backend/src/engine/index.ts`） |
| 事件归约器（`O7`、`Nj`、`A0` 等） | 仅保留事件语义，不在后端重建前端归约 |
| `O7.getState().sessions` | `activeRuns: Map<sessionId, ActiveRun>` |
| `assistant.message_delta.data.deltaContent` | `StoredMessage.content` 增量累积 + 流式快照 upsert |
| `sessionStatusModel` 状态优先级 | 文档保留，会话状态由 `commands/sessions.ts` 写入 `sessions` 记录 |
| `missionControlStatusDescription` | 文档保留，不进入引擎 |

## 3. 重建实现（v3 真实流式）

1. **模型与 API**：`createAgentEngine({ db, broadcast, onRunStateChange? })`；`resolveModelForRun` 先尝试
   `backend/src/llm/index.ts` 的 `resolveProviderForModel`，回退引擎内置 `records.model_providers` + `kv['active_model']` 解析。
   真实请求 OpenAI 兼容 `POST {baseUrl}/chat/completions` 或 Anthropic `POST {baseUrl}/v1/messages`，均 `stream: true`；
   无可用 provider（enabled 且 apiKey 非空）时发 `session.error{errorType:'model_call', code:'no_model_provider'}`。
2. **事件双写**：`event.type` 用 RUNTIME-SPEC 别名（`user_message`/`message_delta`/`message_completed`/`tool_call`/`tool_result`/
   `status`/`error`），`event.source_type` 用原版点分名（`user.message`/`assistant.message_delta`/`assistant.message`/
   `tool.execution_start`/`tool.execution_complete`/`assistant.turn_start`/`assistant.turn_end`/`session.abort`/`session.error`/
   `session.idle`）。`assistant.message_delta` 事件附 `ephemeral: true`。
3. **工具循环**：最多 12 轮；动态加载 `backend/src/agent/tools.ts` 的 `TOOL_DEFINITIONS` / `executeTool`，缺失时回退
   `toolsFallback.ts`；工具结果 `{ ok, content?, error?, metadata? }` 归一化后回传模型；`run_command` 的 `metadata.exitCode`
   透传到 `tool.execution_complete` 的 `data.exitCode` 与 `data.result.exitCode`。
4. **持久化**：`records` collection `messages`（`id`/`sessionId`/`role`/`content`/`kind`/`status`/工具字段/`modelId`/`createdAt`）；
   每条 delta upsert 流式快照，完成/取消/失败写最终状态；失败额外写一条 `kind:'error'`、`status:'error'` 的 assistant 消息。
5. **取消**：`cancelRun` / 同会话再次 `startRun`（`reason:'replaced'`）/ `dispose` 触发 `AbortController.abort()`，
   部分文本标记 `interrupted`（无内容则 `cancelled`），广播 `session.abort` + `session.idle`，不再产生迟到事件。
6. **不重建**：reasoning / permission / elicitation / subagent / fusion / `session.model_change` / `session.task_complete` /
   `session_history*` 回放、`runtime_generation`、`history_request_id`。

### 3.1 与前端 reducers 的契约

- `frontend/src/features/chats/chatEvents.ts`：`canonicalize` 同时接受原版点分名（`LEGACY_TYPE_MAP`）与重建别名，并读取
  `data.phase`/`source_type` 对应 `status` 阶段。
- `frontend/src/features/conversation/conversationApi.ts`：`applySessionEvent` 处理 `user.message`、`assistant.turn_start`、
  `tool.execution_start/complete`、`assistant.message_delta`、`assistant.message`、`session.error`、`session.idle/abort` 等原始名，
  并兼容 `message_delta`/`tool_call`/`tool_result` 等别名。
- `frontend/src/stores/sessionStore.ts`：监听 `session_event` 的 `assistant.message_delta` / `tool_call` / `message_delta` 等，
  用于会话运行态与未读更新。
