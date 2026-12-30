# 59 — SSE 客户端（subsystem）

## Scope

重建项目的前端 SSE 传输与事件合并层，以及 `session_event` 在两条传输下的统一归一化。研究依据见
`docs/research/59-sse-client.md`；后端端点（R6-05）见 `docs/subsystems/59-sse.md`。

源码文件：

- `frontend/src/protocol/sseClient.ts`（新建）— SSE URL 解析、增量帧解析器、fetch 流连接、EventSource 退化、
  重连/Last-Event-ID/心跳、状态与消息回调
- `frontend/src/protocol/client.ts` — 合并 SSE 与 WS 服务端事件到 `onServerEvent`，按事件 id 去重，
  传输模式（`sse` 优先 / `auto` 合并 / `ws` 原版）与生命周期开关
- `frontend/src/features/conversation/conversationApi.ts` — `session_event` 规范别名补齐、
  `tool.execution_update` 工具增量、`extractSessionEventPayload` / `applySessionEventPayload` 信封归一化

## 原版依据

原版 bundle（`useWebSocketTransport-B_zITPWP.js`、`streamingMarkdownBlocks-CjjtlgRy.js`、
`conversationIngest-FjyAWpRC.js` 及全 assets 搜索）**没有** `EventSource`/`text/event-stream` 实现，浏览器传输
只有 WebSocket。SSE 是用户要求的增量通道：RPC 仍走 WS，服务端事件可经 SSE 或 WS 到达并统一分发。
`client.ts` 的 WS URL/命令/队列/超时/重连常量与逻辑保持原样。

## 对接端点

`GET /events?token=<token>&ws_port=<port>`

- 鉴权：`token` 查询参数（或 `Authorization: Bearer <token>`）；失败 `401` JSON。
- 帧：`id: <数字>\nevent: server_event\ndata: <JSON 事件>\n\n`；心跳注释 `: keep-alive\n\n`；初始
  `retry: 3000\n\n: connected\n\n`。
- 续传：`Last-Event-ID` 请求头（同时附 `since=<数字>` 查询参数），后端内存环形缓冲重放。
- 跨源：Vite 5173 / Electron 静态服务器访问 7801 需要后端返回 `Access-Control-Allow-Origin`；`w6-sse-backend`
  已在 `backend/src/sse.ts` 实现（d39c047 / PR #294：`Access-Control-Allow-Origin: *`、允许
  `Last-Event-ID, Cache-Control, Accept, Authorization` 头、`OPTIONS /events` 204 无鉴权）。前端 `fetch` 不带
  凭据（非 `credentials: 'include'`），与 `*` 兼容；若响应缺失 CORS 头则回退 WS 事件。
- 去重确认：与 `w6-sse-backend` 对齐——SSE 数字 `id` 仅用于 `Last-Event-ID`/`since` 重放，业务去重按负载
  `event.id`/`id`/`event_id`/`request_id`，配合“SSE 打开时抑制 WS、仅连接/重连中转发 WS”，后端无需改动。

## 导出契约

`frontend/src/protocol/sseClient.ts`：

- `resolveSseUrl(options?)` → `http(s)://<host>/events?token=…&ws_port=…`
- `createSseParser(onFrame)` → `{ push(chunk), reset() }`；`SseFrame = { id?, event?, data, retry? }`
- `connectSse(options?)` / `closeSse()` / `getSseStatus()` / `getSseLastEventId()`
- `onSseStatus(handler)` / `onSseMessage(handler)` → unsubscribe；`SseStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed'`
- 常量 `SSE_PATH='/events'`、`DEFAULT_SSE_HEARTBEAT_TIMEOUT_MS=45000`

`frontend/src/protocol/client.ts`：

- `onServerEvent(handler)`（签名不变，WS 与 SSE 合并分发）
- `EventTransportMode = 'sse' | 'auto' | 'ws'`（默认 `'sse'`）
- `setEventTransportMode(mode)` / `getEventTransportMode()`
- `connectSseEvents()` / `closeSseEvents()`
- 转导出 `getSseStatus`、`onSseStatus`、`SseStatus`

`frontend/src/features/conversation/conversationApi.ts`：

- `applySessionEvent(messages, sessionId, event, fallbackId?)` — 补 `tool_update`/`plan_update`/`todos_update`/
  `model_change`/`usage` 规范别名，`source_type` 回退匹配，新增 `tool.execution_update` 增量更新
- `extractSessionEventPayload(payload)` → `{ sessionId, event } | null`
- `applySessionEventPayload(messages, payload, fallbackSessionId?)` → `{ messages, streaming?, handled, sessionId }`

## 行为说明

- 模式 `'sse'`：`connectSocket()` 启动 SSE；SSE `open` 时抑制 WS 服务端事件（RPC 仍走 WS），SSE 连接中/重连中
  转发 WS 事件。SSE 端点 401/403/404/405 或非事件流响应时停止该 URL 的 SSE 重试，退化为纯 WS。
- 模式 `'auto'`：两路都转发，按事件 id 去重；模式 `'ws'`：不启动 SSE，与原实现一致。
- 去重 id 候选：SSE 帧 id（`sse:` 前缀）、负载 `id`/`event_id`/`event.id`/`data.id`/`request_id`，Set 上限 2048。
  `session_event` 的 `event.id` 在 WS 与 SSE 重放中一致，因此切换/重连期间不重复应用。
- 重连间隔：服务端 `retry:` 优先，否则 `min(3000·max(1, attempt+1), 15000)` ms；任意字节到达重置 45 s 心跳
  定时器，超时中止并重连。`closeSocket()` 同时关闭 SSE。
- `streamingMarkdownBlocks` 的流式渲染与传输无关；经 SSE/WS 到达的 `message_delta`、`reasoning_delta`、
  `tool_update` 都按到达顺序由 `applySessionEvent` 归并为 `ConversationMessage`。

## 验收与验证命令

```bash
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/protocol.test.ts
```

- 前端 typecheck 0 错；`tests/protocol.test.ts` 10 passed。
- 临时用例（不提交）验证 SSE 解析（分片/CRLF/多行 data/注释/retry/id）、假 fetch 流连接与 `onSseMessage`/状态
  回调、`resolveSseUrl` 输出、以及 `reasoning_delta`/`tool_call`/`tool_update`/`message_delta` 经
  `applySessionEventPayload` 的归一化增量结果。
