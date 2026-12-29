# S31 子系统 — 后端会话流式引擎（Agent Engine）

实现文件：`backend/src/engine/index.ts`（模块说明见 `backend/src/engine/README.md`）。
调研记录：`docs/research/31-agent-engine.md`。

## 1. 职责

- 模拟 GitHub Copilot 桌面端 agent 回合：接收用户文本，按原版 `session_event` 信封推送
  用户消息、回合开始、模拟工具执行、assistant 流式增量、最终消息、回合结束与空闲事件。
- 将 user / assistant / tool 消息持久化到 SQLite `records` 表（collection `messages`），供会话域读取。
- 提供演示模型目录与取消/查询能力；不调用真实模型，不修改会话集合。

## 2. 导出契约

```ts
createAgentEngine(deps: { db: DatabaseSync; broadcast: (payload: unknown) => void }): AgentEngine
```

| 成员 | 签名 | 说明 |
|---|---|---|
| `startRun` | `(sessionId, userText, options?) => RunStartResult` | 启动一轮模拟回复；参数非法抛 `AgentEngineError`（`code = 'bad_request'`）；同会话已有活动运行时先中止旧运行（`reason: 'replaced'`）再开始 |
| `cancelRun` | `(sessionId) => boolean` | 立即停止该会话活动运行并广播中止事件；无活动运行返回 `false` |
| `isRunning` | `(sessionId) => boolean` | 是否存在未结束的运行 |
| `listModels` | `() => AgentModelInfo[]` | 返回 14 个演示模型副本（`id/name/provider/description`） |
| `dispose` | `() => void` | 清除所有定时器、释放所有运行；之后 `startRun` 抛 `AgentEngineError('conflict')` |

其他导出：`DEFAULT_AGENT_MODEL`（`gpt-5.6-sol`）、`AGENT_MODELS`、`AgentEngineError`、
`AgentModelInfo`、`AgentEngineDeps`、`StartRunOptions`、`RunStartResult`、`StoredMessage` 及事件类型。

`StartRunOptions`：`{ modelId?: string; attachments?: unknown[]; [key: string]: unknown }`。
未传或未知 `modelId` 时使用默认模型；未知模型 id 仍被接受并原样记录在 assistant 消息的 `modelId`。
`RunStartResult`：`{ runId, sessionId, userMessageId, assistantMessageId, modelId }`。

## 3. 事件协议

信封（与原版一致）：

```json
{
  "type": "session_event",
  "session_id": "<sessionId>",
  "event": {
    "id": "<uuid>",
    "type": "<OriginalEventType>",
    "timestamp": "<ISO-8601>",
    "kind": "message | delta | status",
    "data": { "...": "..." }
  }
}
```

`event.type` 保留原版点分名；`event.kind` 是恢复契约的简化通道分类。

| `event.type` | `kind` | `data` 字段 |
|---|---|---|
| `user.message` | `message` | `messageId`、`content`、`attachments` |
| `assistant.turn_start` | `status` | `turnId`、`modelId`、可选 `modelName` |
| `tool.execution_start` | `message` | `toolCallId`、`toolName`、`arguments`、`turnId` |
| `tool.execution_complete` | `message` | `toolCallId`、`toolName`、`turnId`、`success: true`、`result: { content }` |
| `assistant.message_delta` | `delta` | `messageId`、`deltaContent`、`turnId` |
| `assistant.message` | `message` | `messageId`、`content`、`turnId` |
| `assistant.turn_end` | `status` | `turnId` |
| `session.abort` | `status` | `reason`（`'user'` / `'replaced'`）、`turnId` |
| `session.error` | `status` | `errorType: 'engine'`、`message`、`turnId` |
| `session.idle` | `status` | `turnId`，取消时附 `interrupted: true` |

正常一轮的事件顺序：`user.message` → `assistant.turn_start` → [`tool.execution_start` → `tool.execution_complete`] →
`assistant.message_delta` × N → `assistant.message` → `assistant.turn_end` → `session.idle`。

## 4. 持久化（records / collection `messages`）

引擎自行执行 `CREATE TABLE IF NOT EXISTS records (collection, id, data, updated_at)`
并 upsert `data` 为以下 JSON：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | `msg_<uuid>`，同时作为 `records.id` |
| `sessionId` | string | 所属会话 |
| `role` | `'user' \| 'assistant' \| 'tool' \| 'system'` | 消息角色 |
| `content` | string | user 原文；assistant 为流式累积文本；tool 为 arguments 的 JSON 字符串 |
| `kind` | `'text' \| 'tool_call'` | user/assistant 为 `text`，工具调用为 `tool_call` |
| `toolName` | string? | 仅工具消息（`bash` / `view` / `grep`） |
| `createdAt` | string | ISO 时间；流式过程中保持不变，保证排序稳定 |
| `status` | string? | 流式状态：`streaming` / `complete` / `interrupted` / `cancelled` / `error` |
| `toolCallId`、`arguments`、`result`、`success` | 混合? | 仅工具消息 |
| `modelId` | string? | 仅 assistant 消息 |
| `attachments` | unknown[]? | 仅当传入非空附件时写入 user 消息 |

顺序：user 在 `startRun` 时写入；工具消息在工具阶段开始时写入、完成时更新；assistant 消息在流式开始时以空内容写入，
每个 delta 更新一次，结束/取消/失败时更新最终状态。`records.updated_at` 为每次写入的时间。

## 5. 模拟行为

- **工具选择**（按用户文本关键词，大小写不敏感）：`test/build/shell/terminal/command/git` → `bash`
  （`npm test` 或 `npm run build`）；`search/find/grep/where` → `grep`；`read/open/file/inspect/review/code/diff` → `view`；
  否则不调用工具。优先级按上表顺序。
- **回复文本**：由用户文本首行（截断 72 字符）与工具摘要拼出的固定英文模板，长度约 250–330 字符。
- **分块**：按空白切成 ≤24 字符的增量块；间隔 = 流式时长 / 分块数。
- **时长**：`total = clamp(900 + reply.length * 4, 1500, 4000)` ms；有工具时 `toolMs = min(600, total * 0.25)`，
  其余时间用于流式输出。实测一轮约 2.3s、16 个 delta。
- **取消**：清除定时器，工具消息置 `cancelled`（尚未完成时），已落盘的 assistant 消息保留部分内容并置 `interrupted`，
  广播 `session.abort` 与 `session.idle`；取消后不再有迟到事件。
- **错误**：定时器步骤抛错时落盘 `error` 状态，广播 `session.error` + `session.idle`，释放运行。

## 6. 集成方式

`backend/src/commands/sessions.ts`（redo-08）可直接调用：

```ts
const engine = createAgentEngine({ db, broadcast });
engine.startRun(sessionId, text, { modelId, attachments });
engine.cancelRun(sessionId);       // 取消/中止
engine.isRunning(sessionId);       // 状态查询
engine.listModels();               // sessions.models 等
```

服务端关闭时可调用 `engine.dispose()` 避免遗留定时器。引擎不注册任何 RPC 命令，不改动 `sessions` 集合。

## 7. 已知限制

- 不实现 reasoning、permission、subagent、fusion、compaction、历史分片（`session_history*`）等原版事件。
- 不更新会话记录（标题、状态、lastActivityAt）或会话读状态，由会话域自行处理。
- 不支持消息排队/steer：同一会话再次 `startRun` 会中止当前运行并以 `reason: 'replaced'` 广播旧回合结束。
- 演示模型目录与回复内容为本地模拟，不访问网络。
