# R54 调研 — 会话事件与工具生命周期（原版对齐）

源切片（只读）：`github-app-no-soure/files/github-exe-extracted/assets/`
`useWebSocketTransport-B_zITPWP.js`、`Conversation-DTjFx5aJ.js`、`conversationIngest-FjyAWpRC.js`、
`sessionStatusModel-B2IFbxg5.js`。本文件记录从原版事件归约器提取的事件形状，以及重建引擎（R4-28）发射的字段契约。

## 1. 原版事件信封与归约器

- 信封：`{ type: 'session_event', session_id, event }`；`event = { id, type, source_type?, timestamp, kind?, ephemeral?, parentId?, data }`。
- 原版 `event.type` 为点分名；重建保留该点分名在 `event.source_type`，`event.type` 使用共享域别名（`shared/src/domain/sessions.ts` `ChatEventType`）。
- `ephemeral` 集合（不进入持久历史）：`assistant.message_start`、`assistant.message_delta`、`assistant.reasoning_delta`、
  `assistant.tool_call_delta`。`exe` 集合（可带 fusion commitId）：`assistant.message`、`assistant.reasoning`、`tool.execution_start`、
  `tool.execution_complete`。
- 流式去重/排序键：`messageId`、`toolCallId`、`reasoningId`；稳定 reasoning 用 `reasoningId` 标识，缺失时回退 `messageId`
  （`p7(e) = reasoningId ?? messageId`）。
- `conversationIngest-FjyAWpRC.js` 只导出 ingest 方法集合（`processSessionEvent`、`rebuildSessionFromEvents` 等），不定义字段形状；
  真正的归约在 `useWebSocketTransport` 的 `X5`/`EWn`/`DWn`/`OWn`/`jWn`/`MWn`/`eWn` 等函数。

## 2. 原版事件数据字段（从归约器抽取）

| 原版事件 | 归约器读取的字段 | 语义 |
|---|---|---|
| `assistant.reasoning_delta` | `reasoningId`、`deltaContent`（兼容 `deltaText`、`content`）、`turnId`、`messageId` | 思考流式增量，ephemeral；按 `reasoningId` 累积到当前 turn segment 的 reasoning |
| `assistant.reasoning` | `reasoningId`、`content`（兼容 `reasoningText`、`deltaContent`）、`turnId` | 思考完成快照，置 reasoning `status='stable'`（replace 语义） |
| `assistant.message_delta` | `messageId`、`deltaContent`、`turnId` | 正文流式增量，ephemeral |
| `assistant.message` | `messageId`、`content`、`reasoningText?`、`chunkIndex?`、`chunkCount?` | 正文完成快照；若同一消息带 `reasoningText` 则合并 reasoning |
| `tool.execution_start` | `toolCallId`、`toolName`、`arguments`、`turnId`、`startedAt?`、`parentToolCallId?` | 工具开始；`toolCallsById` 初始 `status='running'`、`startedAt`/`updatedAt` |
| `tool.execution_progress` / `tool.execution_partial_result` | `toolCallId`、`message`、`structured?` | 工具运行中进度/部分结果（原版无 `tool.execution_update` 名称，二者承担 update 语义） |
| `tool.execution_complete` | `toolCallId`、`toolName`、`success`（boolean）、`result.content`（兼容 `detailedContent`）、`exitCode?`、`error?`、`turnId` | 工具完成；`success === false` 置 failed，`success === true` 置 completed |
| `session.model_change` | `previousModel`（兼容 `previous_model`）、`newModel`（兼容 `new_model`/`model`）、`selectionReason`、`cause`、`isPending`/`isQueued`/`isUnconfirmed`、`observedUnderAuto` | 模型切换；前端按 `tCe` 分支生成 `model_change` 系统行 |
| `assistant.usage` | `model`、`usageScope`、`inputTokens`/`outputTokens`/`cacheReadTokens`/`cacheWriteTokens`/`reasoningTokens`（兼容 snake_case） | 每次模型响应的用量 |
| `session.todos_changed` | 无固定 data（前端递增 `todoRefreshTickBySession` 后重新拉取 `get_session_todos`） | todo 列表失效信号 |
| `session.plan_changed` | 无固定 data（前端调用 `read_plan` 刷新） | plan 失效信号 |
| `assistant.turn_end` | `turnId`、`turnState`（`complete`/`cancelled`/`error`）、`duration?`、`resumable?` | 回合边界与终态；清理挂起的 shell/progress 输出 |
| `session.error` | `errorType`（`model_call`/`engine`/`persistence`/`notification`）、`message`、`errorCode?`、`turnEnded?` | `Rg(e)` 用 `errorType === 'model_call' && turnEnded !== true` 判定终止回合的模型错误 |
| `session.abort` / `session.idle` | `aborted?`、`turnState?` | 中止与空闲；`session.idle` 是回合终态（结算 streaming 消息/工具） |
| `session.task_complete` | `outcome`、`success`、`headline`、`blockedActions` | 任务完成（原版 workflow/agent merge 场景） |

`sessionStatusModel-B2IFbxg5.js` 仅定义会话状态优先级与展示事实（`pull-request`/`location`/`schedule`/`workflow`/`own-window`/`pinned`），
不参与事件发射；重建引擎的 `onRunStateChange` 仍由 `commands/sessions.ts` 映射到 `sessions.status`。

## 3. 重建引擎字段契约（R4-28）

实现：`backend/src/engine/sessionEvents.ts`（纯构造函数）+ `backend/src/engine/index.ts`（发射时机）+
`backend/src/engine/llmClient.ts`（reasoning/usage 流式解析）。共享类型在 `shared/src/domain/sessions.ts`。

| `event.type`（共享别名） | `event.source_type` | `kind` | `ephemeral` | `data` 字段 |
|---|---|---|---|---|
| `user_message` | `user.message` | message | — | `messageId`、`content`、`transformedContent`、`attachments`、`turnId` |
| `model_change` | `session.model_change` | message | — | `previousModel?`、`newModel`、`modelId`、`turnId`、`selectionReason?`（仅当会话记录已有模型且与解析结果不同） |
| `status` | `assistant.turn_start` | status | — | `phase:'turn_start'`、`turnId`、`runId`、`modelId`、`modelName` |
| `reasoning_delta` | `assistant.reasoning_delta` | delta | true | `reasoningId`、`deltaContent`、`turnId` |
| `reasoning` | `assistant.reasoning` | message | — | `reasoningId`、`content`、`reasoningText`、`turnId`、`messageId`（思考消息 id）、`durationMs?` |
| `message_delta` | `assistant.message_delta` | delta | true | `messageId`、`deltaContent`、`turnId` |
| `message_completed` | `assistant.message` | message | — | `messageId`、`content`、`status:'complete'`、`modelId`、`reasoningText?`、`turnId` |
| `tool_call` | `tool.execution_start` | message | — | `toolCallId`、`toolName`、`arguments`、`turnId`、`status:'running'`、`startedAt` |
| `tool_update` | `tool.execution_update` | delta | true | `toolCallId`、`toolName?`、`turnId`、`status:'running'`、`message?`、`structured?`、`updatedAt` |
| `tool_result` | `tool.execution_complete` | message | — | `toolCallId`、`toolName`、`turnId`、`success`、`status:'complete'\|'failed'`、`result:{content,error?,exitCode?}`、`startedAt`、`completedAt`、`durationMs`、`exitCode?`、`error?` |
| `usage` | `assistant.usage` | status | — | `model`、`messageId`、`turnId`、`usageScope:'turn'`、`inputTokens?`、`outputTokens?`、`cachedTokens?`、`cacheReadTokens?`、`cacheWriteTokens?`、`reasoningTokens?` |
| `status` | `assistant.turn_end` | status | — | `phase:'turn_end'`、`turnId`、`turnState:'complete'`、`durationMs` |
| `status` | `session.abort` | status | — | `phase:'aborted'`、`reason`、`turnId`、`turnState:'cancelled'`、`durationMs` |
| `error` | `session.error` | status | — | `errorType`、`code`、`message`、`retryable`、`turnId` |
| `status` | `session.idle` | status | — | `phase:'idle'`、`turnId`、`interrupted?`（中止时 true）、`failed?`（失败时 true） |
| `plan_update` | `session.plan_changed` | message | — | `plan`、`turnId?`、`updatedAt` |
| `todos_update` | `session.todos_changed` | message | — | `todos`（未知项数组）、`turnId?`、`updatedAt` |

新增事件与前端归一化约定（供 w4-conv-types 在 `frontend/src/features/chats/chatEvents.ts` / `sessionStore.ts` /
`frontend/src/features/conversation/conversationApi.ts` 消费）：

- `reasoning_delta`：若已有 `id = 'reasoning:' + data.reasoningId` 的 assistant 消息且 `status === 'streaming'`，追加
  `deltaContent`（kind `thought`）；否则新建 `{ id: 'reasoning:' + reasoningId, role: 'assistant', kind: 'thought', status: 'streaming' }`。
  `ephemeral === true` 的该事件不写入持久历史。
- `reasoning`：按 `reasoningId` 或 `messageId` 找到思考消息，`content = data.content`（或 `reasoningText`）、`status = 'complete'`、
  `completedAt = event.timestamp`、`durationMs = data.durationMs`；找不到时新建。
- `tool_update`：按 `toolCallId` 找到 `tool:<toolCallId>` 工具消息，更新 `content`/`arguments` 不变，可记录 `progressMessage = data.message`
  与 `structured = data.structured`，`status` 保持 `running`；`ephemeral === true` 不持久化。
- `tool_call` / `tool_result`：现有字段保持兼容（`toolCallId`/`toolName`/`arguments`/`success`/`result`/`error`）；新增
  `startedAt`/`completedAt`/`durationMs`/`exitCode`/`status` 写入工具消息（`createdAt` 取 `startedAt`，`completedAt` 用于耗时展示）。
- `usage`：更新会话/回合用量或仅追加元数据，不生成时间线消息。
- `plan_update` / `todos_update`：`plan_update` 更新 plan 面板状态（`data.plan`）；`todos_update` 更新 todo 面板（`data.todos`），
  并可作为原版 `session.todos_changed` / `session.plan_changed` 的直接数据来源，无需再发 `get_session_todos` / `read_plan`。
- `model_change`：数据字段与原版 `session.model_change` 一致（`previousModel`/`newModel`），前端沿用既有 `tCe` 文案分支。
- `error`：新增 `retryable`（`model_call` 且非 `no_model_provider`/`invalid_model` 时为 true），前端可在错误行显示 Retry。
- `status` 的 `session.abort` 新增 `turnState:'cancelled'` 与 `durationMs`，`session.idle` 新增 `failed:true`；既有 `phase` 判断不变。

## 4. 与原版差异

1. 原版 `tool.execution_progress` / `tool.execution_partial_result` / `tool.shell_output` 在重建中统一为
   `tool.execution_update`（`source_type` 同名，`kind:'delta'`，`ephemeral:true`）。运行中由 `ToolContext.onProgress`
   回调转发进度；引擎在每次工具启动后先发一条 `message:'Running'` 的 update，保证前端有可预测的更新事件。
2. 原版 `session.todos_changed` / `session.plan_changed` 只是刷新信号（data 为空）；重建在事件中直接携带 `todos` / `plan`，
   由 `engine.setTodos(sessionId, todos, options?)` / `engine.updatePlan(sessionId, plan, options?)` 触发，因为重建尚未注册
   `get_session_todos` / `read_plan` 命令。
3. 原版 reasoning 最终快照在 `assistant.reasoning` 中不带 `durationMs`；重建附加可选 `durationMs`，并新增持久化 thought 消息
   （`role:'assistant', kind:'thought', status:'complete'`），供 `list_session_messages` 回放 ThoughtRow。
4. 原版 `session.task_complete`、`permission.*`、`elicitation.*`、`subagent.*`、`fusion`、`history_request_id` 回放仍不在重建范围内。
5. 原版 usage 出现在 `assistant.usage`，重建仅在 provider 返回 usage 字段时发射（OpenAI 流末 chunk / 非流式 `usage`，
   Anthropic `message_start.message.usage` + `message_delta.usage`）。
6. 重建在工具完成事件额外提供 `completedAt` 与 `durationMs`（原版由前端根据 `startedAt` 与事件时间戳推导）。
