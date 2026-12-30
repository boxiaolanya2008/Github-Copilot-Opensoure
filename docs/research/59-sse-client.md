# 59 — SSE 客户端与对话流式事件接入（R6-06 调研）

本文件记录前端 SSE（Server-Sent Events）客户端的原版依据、与 R6-05 后端 `/events` 端点的对接契约、
事件与 WS 传输的合并去重策略，以及 `conversationApi` 对 `session_event` 的归一化补充。对应系统文档见
`docs/subsystems/59-sse-client.md`。

## 1. 读取过的原版文件与结论

只读原版目录：`github-app-no-soure/files/github-exe-extracted/assets/`。

| 文件 | 读取方式 | 结论 |
|---|---|---|
| `useWebSocketTransport-B_zITPWP.js`（3,996,615 B） | 全量 `rg` 搜 `EventSource` / `text/event-stream` / `event-stream` / `sse` / `new WebSocket` / `onmessage` / `session_event` / `heartbeat` / `reconnect`，并定位连接与事件分发代码段 | **不含任何 `EventSource` 或 `text/event-stream` 实现**。原版浏览器传输只走 `new WebSocket(...)`：`ws_port` 查询/存储解析、`session_history_parts/chunks/receipts/retirement` 等查询参数、`onopen/onclose/onerror/onmessage` 单例连接、按 `type` 分发服务端事件（`session_event`、`session_history`、`server_hello`…）。`heartbeat` 命中项是会话合并/停滞检测的心跳，不是传输层保活。 |
| `streamingMarkdownBlocks-CjjtlgRy.js`（11,151 B） | 通读 | 流式 Markdown 增量渲染的块切分（把已完成的块冻结、尾部 `trailing` 继续重解析、HTML 注释/`<copilot-ref>` 完整块判定）。与传输方式无关，SSE 与 WS 只是到达顺序不同；前端按事件顺序增量应用即可保持同样的流式输出。 |
| `conversationIngest-FjyAWpRC.js`（580 B） | 通读 | 给 conversation store 的 ingest 方法（`processSessionEvent`、`prependSessionHistoryChunk`、`hydrateSessionMessages` 等）注册 hook，事件入口对传输层无感知。重建项目中对应入口是 `frontend/src/stores/sessionStore.ts` 的 `onServerEvent` 分发与 `conversationApi.ts` 的归一化。 |
| 其余 `assets/*.js` | `rg -il "text/event-stream|EventSource"` 全目录 | 仅命中的是 MCP 应用桥里的 `eventSource` 字段（postMessage 同源校验）以及第三方工具（less/postcss/sass 等）的无关匹配，无 SSE 客户端/服务端实现。 |

结论：**原版 Copilot 桌面端没有 SSE 传输**，用户要求的“支持 SSE”是重建项目的增量能力。因此 SSE 不是替代
WS RPC，而是作为服务端事件的第二条推送通道：命令调用（`wsInvoke`）仍走原版 WS；服务端事件可经 SSE 或 WS
到达，两者在 `frontend/src/protocol/client.ts` 合并为同一个 `onServerEvent` 事件流。

## 2. 对接端点（与 R6-05 `backend/src/sse.ts` 对齐）

R6-05 在 `backend/src/sse.ts` 新增 SSE hub 并挂到同一 HTTP 服务，契约如下（前端按此实现）：

- 路径：`GET /events`（后端同时也接受 `/sse`）。
- 鉴权：查询参数 `token`（后端另接受 `access_token` / `ws_token`）或 `Authorization: Bearer <token>`；
  鉴权失败返回 `401` JSON `{ error, error_code: "unauthorized" }`。
- 响应头：`Content-Type: text/event-stream; charset=utf-8`、`Cache-Control: no-cache, no-transform`、
  `Connection: keep-alive`、`X-Accel-Buffering: no`。
- 帧格式：每个广播事件为
  `id: <递增数字>\nevent: server_event\ndata: <JSON 事件负载>\n\n`；负载与 WS 广播的帧一致
  （如 `{ "type": "session_event", "session_id": "...", "event": { ... } }`）。
- 初始帧：连接建立后立即发送 `retry: 3000\n\n: connected\n\n`（`retry:` 无 data，仅设置重连间隔；`: connected` 是注释）。
- 心跳：每 15 s 发送注释帧 `: keep-alive\n\n`。
- 重放：查询参数 `since=<数字>` 或请求头 `Last-Event-ID: <数字>`，后端内存环形缓冲（默认 256 条）中
  `id > since` 的记录按顺序重放；非数字值被忽略。
- 前端订阅 URL：`/events?token=<token>&ws_port=<port>`。`ws_port` 只作为与原版查询参数一致的标识附带，
  不参与鉴权。

本任务前端不改 backend；若 R6-05 合并后端点/参数有变化，需同步 `resolveSseUrl` 与本节。

**CORS 提醒**：WS 握手不受浏览器 CORS 约束，但 `fetch`/`EventSource` 订阅 `/events` 受约束。Vite 开发
（`http://localhost:5173` → `http://127.0.0.1:7801`）与 Electron 静态服务器（主进程静态端口 → 后端 7801）
都是跨源，需要后端在 SSE 响应头返回 `Access-Control-Allow-Origin`。`w6-sse-backend` 已确认在
`backend/src/sse.ts` 实现（提交 d39c047，PR #294）：所有 SSE 响应（200 与 401/405/503 JSON）带
`Access-Control-Allow-Origin: *`、`Access-Control-Allow-Headers: Last-Event-ID, Cache-Control, Accept, Authorization`、
`Access-Control-Allow-Methods: GET, OPTIONS`，`OPTIONS /events`、`OPTIONS /sse` 返回 204 且无需鉴权；前端
`fetch` 未使用 `credentials: 'include'`（默认 same-origin，跨源不带凭据），与 `*` 兼容。若后端未带 CORS 头，
前端 SSE 会连接失败并按策略回退到 WS 事件（功能不中断）。

## 3. 前端实现（`frontend/src/protocol/sseClient.ts`）

- `resolveSseUrl({ socketUrl?, token?, port?, baseUrl? })`：
  - 传入 WS 地址时把 `ws:`/`wss:` 换成 `http:`/`https:`、路径替换为 `/events`，保留 `token` 并补 `ws_port`；
    例如 `ws://127.0.0.1:7801?token=abc&requester_id=…&session_channels=false` →
    `http://127.0.0.1:7801/events?token=abc&ws_port=7801`。
  - 未传 `socketUrl` 时按原版优先级解析：查询 `token`/`ws_token` → `localStorage copilot:browser-websocket-token`
    → `VITE_WS_TOKEN` → `dev-token`；端口查询 `ws_port` → 存储 → `VITE_WS_PORT` → `7801`。基地址：`baseUrl`
    → `VITE_SSE_URL` → 非 5173 的 http(s) 页面取同源 → 否则 `http://127.0.0.1:<port>`。
- `createSseParser(onFrame)`：纯函数式增量解析器。支持任意分片、`\r\n`/`\r`/`\n`、BOM、`data:` 多行拼接
  （`\n`）、`event:`、`id:`（含 NUL 忽略）、`retry:`（数字），忽略 `:` 注释（心跳）。空 data 但带 `retry` 的块
  也会回调，用于应用服务端的重连间隔。
- 连接：优先 `fetch(url, { headers: { Accept: 'text/event-stream', 'Cache-Control': 'no-cache', 'Last-Event-ID': … },
  signal, cache: 'no-store' })` + `ReadableStream` 逐块 `TextDecoder({ stream: true })` 解码（可带请求头，适配
  `Last-Event-ID`/`Authorization`）；没有 `fetch` 时退化为 `EventSource`（监听 `message` 与 `server_event`，
  浏览器自动重连）。服务端 `retry:` 优先于线性退避 `min(3000·max(1, attempt+1), 15000)` ms（与 WS 退避一致）。
- 重连与续传：解析到的 `id:` 更新 `lastEventId`；重连时同时带 `Last-Event-ID` 请求头与 `since=<id>` 查询参数
  （仅当 id 为整数），让后端重放断线期间的事件。
- 心跳保活：任意字节到达（含 `: keep-alive` 注释）重置 45 s 定时器（3 个后端心跳周期）；超时中止当前请求并重连。
- 终止条件：`401/403`（鉴权失败）、`404/405`、非 `text/event-stream` 响应被视为该 URL 不可用，停止重试并回退 WS；
  其它网络错误/流结束按退避重连。`closeSse()` 主动关闭并清空 `lastEventId`。
- 状态与消息回调：`onSseStatus`（`idle|connecting|open|reconnecting|closed`）、`getSseStatus`、`onSseMessage`
  （已解析的 `ServerEvent` 负载 + 原始帧 + 帧 id）、`getSseLastEventId`。
- 事件负载：`data:` JSON 解析为对象；有字符串 `type` 时作为事件类型；无 `type` 时用 SSE `event:` 名（`message` 除外）。

## 4. 与 WS 传输的合并（`frontend/src/protocol/client.ts`）

- `onServerEvent(handler)` 签名不变，仍是唯一事件订阅入口，现有 store/页面无需改动。
- 新增 `EventTransportMode = 'sse' | 'auto' | 'ws'`，默认 `'sse'`（SSE 优先、WS 兜底）：
  - `'sse'`：`connectSocket()` 时启动 SSE；SSE 状态为 `open` 时抑制 WS 的服务端事件（WS 仍负责 RPC 响应），
    SSE 未就绪/重连中时 WS 事件照常转发。后端不支持 SSE（401/404/405）或连接失败时自然退化为原版 WS 行为。
  - `'auto'`：SSE 与 WS 事件都转发，按事件 id 去重。
  - `'ws'`：不启动 SSE、忽略 SSE 事件，行为与原版/旧实现完全一致。
  - 导出 `setEventTransportMode`、`getEventTransportMode`、`connectSseEvents`、`closeSseEvents`；
    转导出 `getSseStatus`、`onSseStatus`、`SseStatus`。
- 去重：`collectEventIds` 收集候选 id —— SSE 帧 id（加 `sse:` 前缀，避免与业务 id 混淆）、负载 `id`、
  `event_id`、`event.id`、`data.id`、`request_id`；任一 id 已见则丢弃，新事件记录全部 id（Set 上限 2048，
  超出按插入顺序淘汰最旧）。`session_event` 的 `event.id`（后端 `createSessionEventEnvelope` 生成的 UUID）
  在 WS 与 SSE 重放中是同一个值，因此断线期间由 WS 转发、重连后由 SSE 重放的事件不会重复应用。
- `closeSocket()` 同时调用 `closeSse()` 并停止 SSE 传输。

## 5. 对话事件归一化（`frontend/src/features/conversation/conversationApi.ts`）

后端 `backend/src/engine/sessionEvents.ts` 产出的规范 `event.type` 为 `ChatEventType`（`message_delta`、
`reasoning_delta`、`reasoning`、`tool_call`、`tool_update`、`tool_result`、`plan_update`、`todos_update`、
`model_change`、`usage`、`status`、`error`…）。`applySessionEvent` 原先只映射了其中一部分，本次补齐：

- `CANONICAL_EVENT_TYPES` 增加 `tool_update → tool.execution_update`、`plan_update → plan.updated`、
  `todos_update → todo.updated`、`model_change → session.model_change`、`usage → assistant.usage`。
- `resolveEventType` 在 `event.type` 未命中时回退检查 `event.source_type`（原版点名如
  `tool.execution_start`/`assistant.reasoning_delta`/`session.plan_changed` 等），两条命名都能归一化。
- 新增 `case 'tool.execution_update'`：按 `toolCallId` 更新已存在的工具消息（`progress` 取 `message/text`，
  `structured.output|chunk|content|delta|text` 追加到 `output`，`toolName` 补全，状态 `running/complete/failed/cancelled`，
  已结算消息不覆盖），返回 `streaming: true`。工具增量与 `assistant.reasoning_delta`/`reasoning_delta`（thinking
  增量）都经同一 reducer 写入 `ConversationMessage`。
- 新增 `extractSessionEventPayload(payload)` 与 `applySessionEventPayload(messages, payload, fallbackSessionId)`：
  接受 WS 与 SSE 负载一致的 `{ type: 'session_event', session_id, event: { id, type, source_type, timestamp, kind,
  ephemeral, data } }` 信封（或直接的内层事件），抽取后转交 `applySessionEvent`，返回 `{ messages, streaming?,
  handled, sessionId }`。传输层只负责转发，事件在 SSE 与 WS 下归一化结果一致。

## 6. 验收

- `npx tsc --noEmit -p frontend/tsconfig.json` 通过。
- `npx vitest run tests/protocol.test.ts` 通过（shared 协议常量/错误类不变）。
- 临时脚本验证（已删除，不提交）：SSE 解析器跨分片/多行 data/注释/retry/id；`connectSse` 以假 fetch 流接收
  两帧并回调 `onSseMessage`、状态含 `open`、`closeSse` 后为 `closed` 且 `lastEventId` 清空；`resolveSseUrl` 输出
  `http://127.0.0.1:7801/events?token=abc&ws_port=7801`；`applySessionEventPayload` 对 `reasoning_delta`、
  `tool_call`、两次 `tool_update`、`message_delta` 的增量归一化结果符合预期。
- 未改 backend；未改 `docs/ISSUES.md`、`docs/PR.md`。
