# R54 调研 — 对话数据模型、事件 ingest 与格式化

调研对象（只读数据，`github-app-no-soure/files/github-exe-extracted/assets/`）：

| 源文件 | 大小 | 内容 |
|---|---:|---|
| `conversationIngest-FjyAWpRC.js` | 580 B | 会话 ingest 方法名清单与 `dropConversationIngest` 注册入口 |
| `ConversationLoadingRow-DKNSjd_p.js` | 53,430 B | `Thought for Ns` 格式化、`mt` token 缩写（`>=1000` → `k`）、工具类别/进度文案、会话状态与 compaction 文案 |
| `sessionStatusModel-B2IFbxg5.js` | 8,500 B | 会话状态优先级与尾部标记（`pull-request`/`location`/`schedule`/`workflow` 等事实） |
| `chatFacts-DSDVVmI0.js` | 663 B | chat 事实与运行态选择器导出 |
| `streamingMarkdownBlocks-CjjtlgRy.js` | 11,151 B | 流式 markdown 分块，与消息 ingest 解耦 |
| `useWebSocketTransport-B_zITPWP.js` | 3,996,615 B | `session_event` 信封与内层事件归约、reasoning/tool/plan/model change 事件形状 |

## 1. 原版事件形状摘录

- 信封：`{ type: 'session_event', session_id, event: { id, type, source_type?, timestamp, kind, ephemeral?, data } }`。
- Delta 组：`assistant.message_start`、`assistant.message_delta`（`data.messageId`、`data.deltaContent`）、`assistant.reasoning_delta`（`data.reasoningId ?? data.messageId`，文本取 `deltaContent | deltaText | content`）、`assistant.tool_call_delta`。
- 落盘组：`assistant.message`（`content`、`messageId`、`reasoningText`）、`assistant.reasoning`（文本取 `content | reasoningText | deltaContent`）、`tool.execution_start`、`tool.execution_complete`。
- Tool 相关：`tool.execution_progress`、`tool.shell_output`、`tool.execution_partial_result`、`tool.user_requested`；结果状态字段含 `resultType`（`success`/`failure`/`timeout`/`rejected`/`denied`）、`error`、`exitCode`。
- 用量：`assistant.usage`（`model`、`usageScope`、token 计数字段）。
- 计划：`update_todo`/`todowrite` 工具与 plan 事件序号；`plan` 状态在前端作为结构化待办列表呈现。
- 模型切换：`session.model_change`（`previousModel`、`newModel`、`cause`、`selectionReason`、`isPending`/`isQueued`/`isUnconfirmed`、`observedUnderAuto`）已在 R3 还原为 `Model changed ...` 等文案。
- 状态：`session.idle`、`session.abort`、`session.error`、`session.warning`、`assistant.turn_start`/`assistant.turn_end`。

## 2. 当前后端（`backend/src/engine/index.ts`）事件

后端 `emitEvent` 同时写入规范类型 `type` 与历史类型 `source_type`：

| `event.type` | `source_type` | `data` 关键字段 |
|---|---|---|
| `user_message` | `user.message` | `messageId`、`content`、`transformedContent`、`attachments`、`turnId` |
| `message_delta` | `assistant.message_delta` | `messageId`、`deltaContent`、`turnId`（事件带 `ephemeral: true`） |
| `message_completed` | `assistant.message` | `messageId`、`content`、`status`、`modelId`、`turnId` |
| `tool_call` | `tool.execution_start` | `toolCallId`、`toolName`、`arguments`、`turnId` |
| `tool_result` | `tool.execution_complete` | `toolCallId`、`toolName`、`success`、`result: { content, error?, exitCode? }`、`error?`、`exitCode?` |
| `status` | `assistant.turn_start` / `assistant.turn_end` / `session.abort` / `session.idle` | `phase`（`turn_start`/`turn_end`/`aborted`/`idle`）、`turnId`、`interrupted?`、`reason?` |
| `error` | `session.error` | `message`、`code`、`errorType`、`turnId` |

## 3. 重建决策

1. `types.ts` 只做可选字段扩展，保留 R3 全部字段与导出；新增 `ToolCardProps` 供后续工具卡片组件复用。
2. `conversationApi.ts` 的 `applySessionEvent` 在入口把规范事件类型与 `source_type` 归一为历史类型，再走同一套归约，兼容旧事件历史与当前后端实时流。
3. reasoning 独立成 `role='assistant', kind='reasoning'` 消息，id 为 `reasoning:<reasoningId|messageId|turnId|live>`，`isThought`/`isReasoning` 标记供 `ThoughtRow` 或新组件识别。
4. 工具消息增量维护 `toolPhase`、`progress`、`output`、`exitCode`、`error`、`isError`、`startedAt`/`completedAt`/`durationMs`；完成事件找不到 start 时补建 `kind='tool_result'` 消息。
5. plan 事件（`plan.updated`/`plan.created`/`plan_ready`/`session.plan`/`plan`/`todo.updated`）生成 `kind='plan'` 消息并附带 `planItems`；`update_todo`/`todowrite` 工具参数中的待办同步到工具消息 `planItems`。
6. `format.ts` 保留 `formatDurationMs` 等旧导出不变，新增通用时长、相对时间、token/usage、文件大小、工具名、文本截断纯函数。

## 4. 与原版差异

- 原版会话 ingest 是完整的 turn/segment 状态机（`processSessionEvent`、`reconcileRemoteSnapshot`、`prependSessionHistoryChunk` 等），当前重建仍是“消息数组 + `applySessionEvent`”的轻量归约，不含分段与远端快照对账。
- 原版 `mt` 仅处理 `k` 缩写；重建额外提供 `m`（`>=1e6`），并增加 `formatUsage`、`formatFileSize`、`formatRelativeTime`、`formatDuration`、`formatToolName`、`truncateText`。
- 原版 reasoning 可合并进同一 turn 的 leading reasoning；当前以独立消息存储，未做分组合并。
- 原版 plan 卡片有专用渲染组件；当前仅输出 `kind='plan'` + `planItems` 数据与 markdown 复选框回退文本，渲染组件由后续 R4 任务实现。
