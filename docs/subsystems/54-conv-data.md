# S54 子系统 — 对话数据模型、事件 ingest 与格式化

实现目录：`frontend/src/features/conversation/`（`types.ts`、`format.ts`、`conversationApi.ts`）。
调研记录：`docs/research/54-conv-data.md`。

## 1. 职责

- 定义对话领域类型：消息、会话摘要、`session_event` 事件与信封、工具卡片 props 及可选扩展结构。
- 归一化历史消息与事件历史，维护实时 `applySessionEvent` 归约（用户消息、流式增量、思考、工具调用、模型变更、错误/警告、计划/待办、用量与生命周期）。
- 提供纯函数格式化工具（时长、相对时间、token/usage、文件大小、命令/文本截断、模型与工具名），供时间线与后续 R4 组件复用。

## 2. 类型（`types.ts`）

保留原有导出：`ConversationRole`、`ConversationMessageKind`、`ConversationMessage`、`ConversationSessionSummary`、`ConversationSessionEvent`、`ConversationEventEnvelope`。

新增导出：

| 类型 | 说明 |
|---|---|
| `ToolCardProps` | `{ message: ConversationMessage; className?: string }`，供 R4 工具卡片组件使用 |
| `ConversationToolPhase` | 工具阶段：`pending`/`running`/`complete`/`failed`/`cancelled`/`denied`/`interrupted` 及扩展字符串 |
| `ConversationAttachment` | 附件：`id/name/filename/path/mimeType/size/url/kind` |
| `ConversationResource` | 资源：`type/resource/uri/title/result` |
| `ConversationPlanItem` | 计划项：`id/content/title/status/activeForm/priority` |
| `ConversationTokenUsage` | token 用量：`inputTokens/outputTokens/totalTokens/cachedInputTokens/cacheReadTokens/cacheWriteTokens/reasoningTokens` |

`ConversationMessage` 新增可选字段：`attachments`、`resources`、`isThought`、`isReasoning`、`reasoningText`、`reasoningEffort`、`usage`、`phase`、`toolPhase`、`progress`、`exitCode`、`output`、`error`、`isError`、`planItems`、`parentToolCallId`、`turnId`、`requestId`、`ephemeral`。`kind` 扩展 `plan`、`warning`；`ConversationSessionSummary` 新增 `modelName`、`agentName`；`ConversationSessionEvent` 新增 `source_type`、`ephemeral`。

## 3. 格式化纯函数（`format.ts`）

保留兼容导出（行为不变）：`formatTimestamp`、`formatFullTimestamp`、`formatThoughtDuration`、`formatDurationMs`、`truncateCommand`、`capitalizeFirst`、`formatModelName`。

新增导出：

| 函数 | 行为 |
|---|---|
| `formatDuration(ms)` | `850` → `850ms`，`1234` → `1.2s`，`45000` → `45s`，`120000` → `2m`，`125000` → `2m 5s`，`≥1h` → `1h 5m` |
| `formatRelativeTime(value, now?)` | `<45s` `just now`、`<60m` `Nm ago`、`<24h` `Nh ago`、1 天 `yesterday`、`<7d` `Nd ago`，更早显示月日（跨年带年份） |
| `formatTokenCount(n)` | 对照原版 `mt`：`<1000` 原值，`≥1000` → `1.2k`/`12k`；扩展 `≥1e6` → `1.2m` |
| `formatUsage(usage)` / 别名 `formatTokenUsage` | 有 `totalTokens` 输出 `1.2k tokens`；否则 `1.2k in · 340 out` 等 |
| `formatFileSize(bytes)` | 1024 进制 `0 B`/`1.2 KB`/`12 MB` |
| `truncateText(text, max?)` | 去首尾空白并按字符截断加 `…`（默认 60） |
| `formatToolName(name)` | `_`/`-` 转空格并首字母大写 |

## 4. 数据加载（`conversationApi.ts`）

导出保持不变：`loadSessionDetail`、`applySessionEvent`、`normalizeConversationMessage(s)`、`sortMessages`、`SessionDetail`、`AppliedSessionEvent`。

- 会话元数据命令顺序 `get_session_state` → `get_session`，兼容 `modelName`、`agentName`。
- 消息命令顺序 `list_session_messages` → `get_session_messages` → `get_session_history` → `list_messages`；消息数组与事件历史双路径。
- `normalizeConversationMessage` 兼容 camelCase/snake_case，补全附件、资源、思考标记、用量、工具输出/退出码/错误标记、计划项与 turn/request 元数据。
- `applySessionEvent` 入口先归一事件类型：
  - 规范事件 `user_message`/`message_delta`/`message_completed`/`tool_call`/`tool_result`/`error` 映射到历史类型；
  - `type='status'` 按 `data.phase`（`turn_start`/`turn_end`/`aborted`/`idle`）映射到 `assistant.turn_start`/`assistant.turn_end`/`session.abort`/`session.idle`。

### 事件映射表

| 事件类型（归一后） | 归约结果 | `streaming` |
|---|---|---|
| `user.message` | upsert `role='user'`，保留 `attachments`/`turnId` | 不变 |
| `assistant.turn_start` / `assistant.message_start` | 无消息变更 | `true` |
| `assistant.message_delta` | 拼接 `deltaContent` 到助手消息（已终态忽略），`status='streaming'` | `true` |
| `assistant.reasoning_delta` | upsert `kind='reasoning'`，`id='reasoning:<key>'`，拼接增量，`isThought/isReasoning` | `true` |
| `assistant.reasoning` | 补全/落盘 reasoning 消息，`status='complete'`，计算 `completedAt`/`durationMs` | 不变 |
| `assistant.message` | 落盘助手消息；若 `data.reasoningText` 存在同步生成 reasoning 消息 | 不变 |
| `assistant.usage` | 合并 `usage` 到指定或最近一条助手消息 | 不变 |
| `tool.execution_start` / `tool_call` | upsert `tool:<callId>`，`toolPhase='running'`，`startedAt`；`update_todo` 参数解析 `planItems` | `true` |
| `tool.execution_complete` / `tool_result` | 更新 `success/status/toolPhase/result/output/exitCode/error/isError/completedAt/durationMs`；`resultType=denied/rejected` → `cancelled`，`failure/timeout` → `failed`；无 start 时补建消息 | 不变 |
| `tool.execution_progress` | 更新 `progress`，保持 running | `true` |
| `tool.shell_output` / `tool.execution_partial_result` | 增量追加 `output` | `true` |
| `plan.updated` / `plan.created` / `plan_ready` / `session.plan` / `plan` / `todo.updated` | upsert `kind='plan'` 消息，携带 `planItems`；无标题时生成 markdown 复选列表 | 不变 |
| `session.model_change` | 追加 `role='system', kind='model_change'`，文案分支同 R3 | 不变 |
| `session.error` | 追加 `kind='error'`，`status='error'`，`isError=true`，`error` 字段 | `false` |
| `session.warning` | 追加 `role='system', kind='warning'` | 不变 |
| `session.idle` / `session.abort` | 运行中工具置 `complete`；流式消息在 abort/`interrupted` 时置 `interrupted`，否则置 `complete` | `false` |
| `assistant.turn_end` | `running` 工具置 `complete`；流式 reasoning 置 `complete` | `false` |
| `status`（其余状态值） | `working/running/streaming` → `streaming=true`；`idle/completed/done/error/interrupted/cancelled` 结算 | 按值 |

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：0 错误。

## 6. 限制

- 未还原原版 turn/segment 与远端快照对账状态机。
- 未新增该 feature 单元测试（本任务 files_owned 不含测试目录）。
- plan 卡片与工具卡片组件由后续 R4 任务实现，本子系统只提供数据与类型契约。
