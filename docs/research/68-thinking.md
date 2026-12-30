# 68 — 思考过程（Thinking / Reasoning）显示调研

> 来源（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`
> 主要切片：`Conversation-DTjFx5aJ.js`（`Gl` 思考折叠行、`Of` 推理投影、`data-testid="assistant-reasoning-progress"`、`data-standalone-reasoning`、`data-entities="reasoning"`）、
> `reasoningVisibilityStore-B0G3N629.js` / `reasoningVisibilityStore-CdvfuiZ8.js`（`reasoning-visibility` 持久化与 `conversation.reasoning.collapsed` 展开跟踪）、
> `useWebSocketTransport-B_zITPWP.js`（`assistant.reasoning_delta` / `assistant.reasoning` 事件与字段解析 `Qbe`/`as`、`EWn`/`DWn` 入站归并、`xzn` 稳定判定）、
> `conversationIngest-FjyAWpRC.js`（ingest 函数表）、`ConversationLoadingRow-DKNSjd_p.js`（无意图时的 Thinking 加载态）。
> 重建实现：`frontend/src/features/conversation/ThoughtRow.tsx`、`ReasoningBlock.tsx`、`conversationApi.ts`、
> `frontend/src/features/chats/chatEvents.ts`、`frontend/src/stores/sessionStore.ts`（只读）、
> `backend/src/engine/index.ts`、`backend/src/engine/llmClient.ts`、`backend/src/engine/sessionEvents.ts`。

## 1. 原版事件与字段

原版 WebSocket 入站事件为 `session_event` 信封，`event.type` 为点分名称，`event.data` 携带推理内容：

| 事件 | 阶段 | 字段（`useWebSocketTransport-B_zITPWP.js`） |
|---|---|---|
| `assistant.reasoning_delta` | 流式增量 | `reasoningId`（缺失时 `messageId`）、`deltaContent` / `deltaText` / `content`（`as` 按顺序取第一个非空字符串） |
| `assistant.reasoning` | 完成 | `reasoningId`、`content` / `reasoningText` / `deltaContent`（`Qbe` 按顺序取第一个非空字符串），可带 `messageId` |
| `assistant.message` | 完成 | `content`、`messageId`，并可能附带 `reasoningText`（`useWebSocketTransport` 中 `assistant.message` 分支：`reasoningText` 存在时回补 `assistant.reasoning_delta`） |
| `assistant.usage` | 用量 | `reasoningTokens` |

原版稳定判定 `xzn` 把 `assistant.reasoning` 视为终态事件；`assistant.reasoning_delta` 只有在尚未收到完整推理（`stableReasoningIds` 不含该 `reasoningId`/`messageId`）时才入账。

## 2. 原版渲染（`Conversation-DTjFx5aJ.js` `Gl`）

- `Of(turnSegment)` 投影：`{ kind: 'reasoning', id: 'reasoning:<segmentId>', reasoningId, content, isActive, startedAt, completedAt }`。
  - `isActive` 仅当该 turn segment 还没有助手正文且 segment 或 reasoning 仍为 `streaming`（`!hasAssistantText && (status==='streaming' || reasoning.status==='streaming')`）。
  - 完成后 `startedAt = segment.createdAt`，`completedAt = reasoning.updatedAt`。
- `Gl` 组件 props：`announcementId`、`isActive`、`isCollapsed`、`onCollapsedChange`、`reasoningText`、`startedAt`、`completedAt`。
  - 文案：进行中为 `Thinking`（带 shimmer，`Wl` 包裹）；完成后为 `hi(startedAt, endedAt)` 时长（重建为 `Thought for <n>s`）。
  - 无内容（trim 为空）返回 `null`。
  - DOM：`data-testid="assistant-reasoning-progress"`、`data-a11y-chat-announcement="reasoning"`、`data-streaming="true"`（进行中）；按钮 `data-testid="assistant-reasoning-toggle"`；展开正文 `data-testid="assistant-reasoning-body"`、`data-selectable="true"`，左侧竖线 `ml-[6.5px] border-l border-muted pl-4`。
  - 折叠状态：会话级 `useState` 覆盖 `conversation.reasoning.collapsed` 设置默认值。
  - 首次提示：仅进行中、折叠、有内容且从未展开过（`hasExpandedReasoning === false`）时 5 秒后显示快捷键提示（`conversation.reasoning.toggle`，Mac 为 `Ctrl+T`，其它平台 `Ctrl+Alt+R`）；用户展开后写入 `reasoning-visibility`（version 4）。

## 3. 重建项目现状与根因

后端 `backend/src/engine/llmClient.ts` 已从 OpenAI 兼容流 `delta.reasoning_content | reasoning | thinking` 与 Anthropic `thinking_delta` 读取推理增量并回调 `onReasoningDelta`；`engine/index.ts` 以其写入 `kind: 'thought'` 的流式消息并广播 `reasoning_delta`（`source_type: 'assistant.reasoning_delta'`，ephemeral）与完成时的 `reasoning`（`source_type: 'assistant.reasoning'`）。理论上数据已到前端。

实际运行路径为 `sessionStore.handleSessionEventFrame` → `frontend/src/features/chats/chatEvents.ts` 的 `applyChatEvent`，而不是 `conversationApi.ts` 的 `applySessionEvent`。诊断结果：

1. **`chatEvents.ts` 未处理推理事件**：`canonicalize` 的 `LEGACY_TYPE_MAP` 不含 `assistant.reasoning_delta` / `assistant.reasoning` / 别名 `reasoning_delta` / `reasoning`，全部落入 `ignored`，流式思考块永远不出现。
2. **消息完成时未回补推理**：`message_completed` 忽略 `data.reasoningText` / `reasoningId`。
3. **历史消息丢失耗时字段**：`normalizeStoredMessages` 只保留 id/role/content/kind/status 等，丢弃 `startedAt` / `completedAt` / `durationMs` / `thoughtMs`，重新加载后只能退化为 `Thought for 1s`。
4. **`conversationApi.ts` 仅靠 `source_type` 偶然命中**：`CANONICAL_EVENT_TYPES` 无 `reasoning_delta` / `reasoning` 别名映射（虽因 `source_type` 透传仍可匹配 `assistant.reasoning_*` 分支，但一致性差）。
5. **后端完成事件缺少 `reasoningId`**：`message_completed.data.reasoningText` 未附带 `reasoningId`、`durationMs`，前端回补时只能按 `messageId` 建第二条思考行，与流式行（`reasoning:<reasoningId>`）无法合并；`reasoning_delta` 也未带 `messageId`。

## 4. 修复方案

### 4.1 前端 `chatEvents.ts`

- `CanonicalEventType` 增加 `reasoning_delta` / `reasoning`；`LEGACY_TYPE_MAP` 增加 `assistant.reasoning_delta`、`assistant.reasoning`、`reasoning.delta`、`reasoning_delta`、`reasoning`；`canonicalize` 在未知 `type` 时再按 `source_type` 兜底。
- `reasoning_delta`：按 `reasoningId ?? messageId ?? turnId ?? eventId` 生成 `reasoning:<key>`，增量追加 `deltaContent | deltaText | delta | content | reasoningText`，`kind: 'reasoning'`、`status: 'streaming'`、`startedAt/createdAt` 取首帧时间；已完成的思考行不再被增量改写。
- `reasoning`：同 key 合并，全量写入 `content`，`status: 'complete'`，`completedAt = existing.completedAt ?? timestamp`，`durationMs = existing.durationMs ?? data.durationMs ?? (completedAt - startedAt)`。
- `message_completed`：`reasoningText` 存在时按 `reasoningId ?? messageId` 回补/合并思考行，保留既有完整内容。
- `normalizeStoredMessages`：保留 `durationMs`、`thoughtMs`、`startedAt`、`completedAt`，`kind` 为 `thought|reasoning|thinking` 时补 `isThought/isReasoning`。

### 4.2 前端 `conversationApi.ts`

- `CANONICAL_EVENT_TYPES` 显式映射 `reasoning_delta → assistant.reasoning_delta`、`reasoning → assistant.reasoning`，使 `resolveEventType` 不依赖 `source_type` 偶然命中。

### 4.3 后端 `backend/src/engine`

- `sessionEvents.ts` `buildMessageCompletedEvent` 增加可选 `reasoningId`、`durationMs`，并写入 `data`。
- `index.ts`：`reasoning_delta` 附带 `messageId: 思考消息 id`；完成时先计算 `reasoningDurationMs`，同时传给 `reasoning` 与 `message_completed`，保证两事件可被前端合并为同一思考行且耗时一致。

### 4.4 渲染（`ThoughtRow.tsx` / `ReasoningBlock.tsx`）

现状已与原版 `Gl` 对齐，无需改文案：进行中 `Thinking`（shimmer）、完成后 `Thought for Xs`（`formatDurationMs` 优先，其次 `formatThoughtDuration(startedAt ?? createdAt, completedAt)`，缺省至少 1s）、折叠默认读 `conversation.reasoning.collapsed`（`SETTING_DEFAULTS` 为 `true`，与原版默认折叠一致）、展开后 `MarkdownLite` 渲染推理正文、`data-testid` 与原版一致。`ReasoningBlock` 复用 `ThoughtRow` 的 `ReasoningActivityRow` 并识别 `thought|reasoning|thinking` 三种 kind。

## 5. 验收与已保留的差异

- 验证命令：
  - `npx tsc --noEmit -p backend/tsconfig.json && npx tsc --noEmit -p frontend/tsconfig.json`
  - `npx vitest run backend/test/conversation-events.test.ts tests/conversation-components.test.ts`
- 已知差异/限制：
  - 历史消息由 `backend/src/commands/sessions.ts` 的 `normalizeSessionMessage` 投影，仅返回 `SessionMessageRecord` 字段，暂不透传 `durationMs`；重新加载的已完成思考行耗时回退为 `Thought for 1s`（不影响显示与展开）。该文件不在本任务 owner 范围内，记录待后续统一。
  - `ConversationTimeline.tsx` 的 `isActive={message.status === 'streaming' || (streaming && isLast)}` 在“思考刚完成、正文/工具事件尚未到达”的极短间隙可能短暂显示 `Thinking`，不阻塞显示；该文件归 w7-tool-results。
  - 原版 `showThinkingWhenNoIntent` 加载态（`ConversationLoadingRow`）属于加载指示器，本轮未改。
