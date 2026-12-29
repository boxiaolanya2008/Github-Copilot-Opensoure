# R31 调研 — 后端会话流式引擎（Agent Engine）

源切片目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
本文件记录从原版 bundle 中抽取到的会话事件、状态模型、任务开场与流式语义，以及重建实现时的映射决策。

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
- 每个 `event` 带有 `id`（UUID）、`type`、`timestamp`、可选 `parentId`、`data`（部分事件带 `ephemeral`、`ephemeral` 事件不落库）。

### 1.2 内层事件类型（grep 统计，按出现次数）

| 事件类型 | 次数 | 数据字段（从归约器抽取） |
|---|---:|---|
| `user.message` | 52 | `content`、`transformedContent`、`source`、`isAutopilotContinuation` |
| `assistant.turn_start` | 27 | 回合边界，触发任务完成/归属重置 |
| `assistant.turn_end` | 14 | 清理该回合挂起的 shell/progress 输出 |
| `assistant.message` | 25 | `content`、`messageId` |
| `assistant.message_delta` | 23 | `deltaContent`、`messageId`（流式增量） |
| `assistant.reasoning` / `assistant.reasoning_delta` | 14 / 23 | `content` / `deltaContent`、`reasoningId` |
| `tool.execution_start` | 58 | `toolCallId`、`toolName`、`arguments`、`turnId`、`fusion` |
| `tool.execution_progress` | 16 | `toolCallId`、`message`、`structured` |
| `tool.execution_partial_result` | 14 | `toolCallId` |
| `tool.shell_output` | 29 | `toolCallId`（终端增量输出） |
| `tool.execution_complete` | 48 | `toolCallId`、`toolName`、`success`、`result.content`、`exitCode` |
| `session.idle` | 36 | 会话空闲（回合/任务结束信号） |
| `session.abort` | 注释/状态集合 | 用户中止 |
| `session.error` | 29 | `errorType`（如 `model_call`、`persistence`、`engine`）、`message` |
| `session.task_complete` | 24 | `outcome`、`success`、`headline`、`blockedActions` |
| `session.model_change` | 18 | `newModel`、`reasoningEffort`、`contextTier` |
| `session.start` / `session.resume` / `session.shutdown` | 10 / 15 / 15 | 会话生命周期 |
| `session.warning` | 13 | `warningType` |
| `permission.requested` / `permission.completed` | 8 / 7 | `requestId` |
| `subagent.started` / `subagent.completed` / `subagent.failed` | 9 / 3 / 4 | 子代理生命周期 |
| `assistant.usage` | 7 | `model`、`usageScope`（`turn`） |

`ephemeral` 事件集合：`$be = [assistant.message_start, assistant.message_delta, assistant.reasoning_delta, assistant.tool_call_delta]`，
`exe = [assistant.message, assistant.reasoning, tool.execution_start, tool.execution_complete]`。
这些事件不写入持久历史；重建引擎仍持久化最终消息到 SQLite `records`，但 `delta` 只作为增量事件广播。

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
`missionControlStatusDescription` 提供离线/连接中文案：`Unknown`、`Creating`、`Connecting`、`Shutting down`、其余默认离线提示。

### 1.4 模型标识（源 bundle 中出现）

`gpt-5.6-sol`、`gpt-5.6-sol-fast`、`gpt-5.6-luna`、`gpt-5.6-terra`、`gpt-5.5`、`gpt-5.4`、`gpt-5.3-codex`、
`claude-opus-5`、`claude-opus-4.8`、`claude-opus-4.7`、`claude-opus-4.6`、`claude-opus-4.6-fast`、
`claude-opus-4.6-1m`、`claude-sonnet-4.6`。原版模型图标位于 `model-icons/`（openai/anthropic/deepseek 等）。
`gpt-5.6-sol` 为 v1/v2 会话域约定的默认模型。

### 1.5 工具名

从 `tool.execution_start` 相关代码可见：`toolName` 直接透传（如 `ask_user`、`exit_plan_mode`、`task`），
展示层把它们归类为 `bash`（cli-command）、`view` 等。重建引擎选用 `bash` / `view` / `grep` 作为模拟工具名。

## 2. 原版 → 重建命名映射

| 原版/混淆名 | 重建领域名 |
|---|---|
| `session_event` 分发（`ONt`） | `emitSessionEvent` / `AgentEngine.emit` |
| 事件归约器（`O7`、`Nj`、`A0` 等） | 仅保留事件语义，不在后端重建前端归约 |
| `O7.getState().sessions` | `activeRuns: Map<sessionId, ActiveRun>` |
| `assistant.message_delta.data.deltaContent` | `StoredMessage.content` 增量累积 |
| `sessionStatusModel` 状态优先级 `A` / `F` | 文档保留，前端状态徽章可引用 |
| `missionControlStatusDescription` | 文档保留，不进入引擎 |

## 3. 重建决策与偏差

1. **事件信封保持原版**：`{ type: 'session_event', session_id, event }`，`event` 含 `id/type/timestamp/kind/data`。
2. **内层 `event.type` 采用原版点分名**（`assistant.message_delta` 等），另加 `event.kind`（`message`/`delta`/`status`）
   对应任务书中的简化分类，便于只关心三类通道的订阅方。
3. **不重建 reasoning / permission / subagent / fusion 等事件**：演示引擎只产生 user → tool? → assistant 流。
4. **不写 `sessions` 集合**：会话 CRUD 属于 redo-08 的 `sessions` 域；引擎只写 `messages` 集合并广播事件。
5. **时间控制**：整轮 1.5–4s（由回复长度决定，`clamp(900 + len*4, 1500, 4000)`），工具阶段最多 600ms。
6. **取消**：立即清除定时器、落盘中断状态、广播 `session.abort` + `session.idle`。
