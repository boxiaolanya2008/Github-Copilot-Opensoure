# 59 — SSE 流式事件端点调研（R6-05）

本文记录对原版 Copilot 桌面端（只读目录 `github-app-no-soure/files/github-exe-extracted/assets/`）中
Server-Sent Events / 事件流相关实现的取证结果，以及重建后端 `backend/src/sse.ts`、`backend/src/server.ts`
的参考依据与取舍。

## 1. 原版取证

检索命令（在 `assets/` 下对所有 `*.js`、`*.html` 执行）：

- `rg -l "EventSource|text/event-stream|event-stream" --glob '*.js' --glob '*.html'`
  → 没有命中任何真正的 SSE 客户端或 `text/event-stream` 响应解析。
- `rg -o -i "eventsource|event-stream" <file>` 的命中逐条核对：
  - `dist-DyXLvbKB.js`：`eventsource:{attrs:{src:null}}` 属于 HTML 语法高亮/标签列表中的 `<eventsource>` 元素描述，不是 EventSource API。
  - `app-bridge-BkGpBB13.js`：`vl=class{eventTarget;eventSource;messageListener;...}` 与 `e.source!==this.eventSource` 是 MCP App iframe 的 `postMessage` 通信桥，变量名 `eventSource` 指 `window.parent`，不是 SSE。
  - 其余命中为压缩后的局部变量名（如 `sse=` 正则、`Sse=[...]`）或 CSS 预处理器包内的无关字符串。
- `useWebSocketTransport-B_zITPWP.js` 中 `sse` 的语义命中全部是 MCP 服务器配置 `{config:{type:'sse',url:'http://localhost:3000/__mcp/sse',...}}` 与 MCP 表单校验 `e.type==='http'||e.type==='sse'`，描述的是**外部 MCP 服务器**的 SSE 传输类型，不是本应用自身事件通道。
- `backend/src/llm/client.ts` 对应语义（LLM 提供方流式）在原版 bundle 中也只作为 HTTP 响应处理；本项目重建已实现 `readSseStream` 解析 OpenAI/Anthropic 的 `text/event-stream`，见第 4 节。

原版自身的客户端/服务端事件通道是 WebSocket：

| 取证点 | 文件 | 内容 |
|---|---|---|
| WS 连接地址 | `useWebSocketTransport-B_zITPWP.js` | `ws://127.0.0.1:${port}?token=${encodeURIComponent(token)}`（另有 `&re...` 附加参数） |
| 鉴权参数 | 同上 | 查询参数 `token` 或 `ws_token`（帮助文案 `ws_token=TOKEN to the URL`） |
| 传输 API | 同上 | `new WebSocket(...)`，无 `EventSource` |
| 重连 | 同上 | 客户端实现重连逻辑（`reconnect` 出现 47 次），没有 `Last-Event-ID` 概念 |

结论：原版**没有**对外暴露 SSE 端点；原版事件推送只走扁平 WebSocket 帧。
用户要求“别人都支持 sse”，因此重建后端在保持原 WS 协议完全不变的前提下，**新增**一个 SSE 兼容端点，
把 `RunningServer.broadcast` 的全部服务端事件（`session_event`、`session_resumed`、`accounts_changed`、
`cloud_*`、`feature_flag` 等）以 `text/event-stream` 推送给订阅者，并与 WS 共用同一 HTTP 端口。

## 2. 重建实现（backend/src/sse.ts）

导出：

- `SSE_PATHS = ['/events', '/sse']`：两个等价的 GET 路径。
- `SSE_EVENT_NAME = 'server_event'`：所有广播事件的 `event:` 字段。
- `DEFAULT_SSE_REPLAY_LIMIT = 256`、`DEFAULT_SSE_HEARTBEAT_MS = 15000`、`SSE_RETRY_MS = 3000`。
- `createSseHub(options: { token, replayLimit?, heartbeatMs? }): SseHub`
  - `handleRequest(req, res): boolean`：返回 `true` 表示该请求已由 SSE 处理（路径命中，无论成功或 401/405/503）。
  - `broadcast(payload)`：写入内存环形缓冲并推送给所有订阅者。
  - `connectionCount()`、`close()`。

`backend/src/server.ts` 由原本 `new WebSocketServer({ port, host })` 改为：

1. `createServer` 创建 HTTP 服务器，请求先交给 `sse.handleRequest`，未命中返回 `404 {"error":"Not Found"}`；
2. `new WebSocketServer({ server: httpServer })` 挂到同一 HTTP 服务器（WS upgrade 路径 `/`、`/ws` 等行为与改动前一致，`protocol.test.ts` 全部通过）；
3. `RunningServer` 新增 `sseConnectionCount()`；`close()` 先结束全部 SSE 订阅再关闭 WS/HTTP；
4. `ServerOptions` 新增可选 `sseReplayLimit`、`sseHeartbeatMs`（测试与部署调优用）。

## 3. 端点协议

### 3.1 连接

```
GET /events?token=<token>[&since=<id>]
GET /sse?token=<token>[&since=<id>]
Header: Authorization: Bearer <token>   （替代查询参数）
Header: Last-Event-ID: <id>             （EventSource 自动重连时发送，优先于 since）
```

鉴权 token 依次读取：`token` → `access_token` → `ws_token` 查询参数，然后 `Authorization: Bearer`。

| 情况 | 响应 |
|---|---|
| 鉴权失败 | `401`，`{"error":"Invalid or missing token","error_code":"unauthorized"}` |
| 非 GET | `405`，`{"error":"Method Not Allowed","error_code":"bad_request"}` |
| 非 SSE 路径 | 交由 server.ts 返回 `404` |
| 服务器正在关闭 | `503` |
| 成功 | `200`，`Content-Type: text/event-stream; charset=utf-8`，`Cache-Control: no-cache, no-transform`，`Connection: keep-alive`，`X-Accel-Buffering: no` |
| CORS 预检 | `OPTIONS` 返回 `204`，`Access-Control-Allow-Origin: *`，`Access-Control-Allow-Headers: Last-Event-ID, Cache-Control, Accept, Authorization`，`Access-Control-Allow-Methods: GET, OPTIONS`；所有 SSE 响应（含 401/405/503 JSON）都带 `Access-Control-Allow-Origin: *` |

### 3.2 帧格式

连接建立后立即发送：

```
retry: 3000

: connected
```

随后每条广播事件（`id` 为服务端进程内单调递增整数，从 1 开始）：

```
id: <n>
event: server_event
data: <JSON.stringify(payload)>

```

`data` 中的 JSON 与原 WS 广播帧完全一致，含 `type` 字段；前端只需要监听 `server_event`
（`source.addEventListener('server_event', e => JSON.parse(e.data))`），再按 `data.type` 分发。

心跳：每 `heartbeatMs`（默认 15000ms）写入一行注释 `: keep-alive\n\n`，客户端自动忽略。

### 3.3 重放

服务端保留最近 `replayLimit`（默认 256）条广播的环形缓冲。请求携带 `Last-Event-ID` 头或 `since=<id>`
（`since` 优先；支持负整数/0 表示从头重放）时，先把 `id > since` 的缓冲事件按顺序重放，再进入实时推送。
不携带则不重放，只接收后续新事件。缓冲满时淘汰最旧记录。

### 3.4 断开清理

监听 `req` 的 `close`/`error` 与 `res` 的 `close`/`error`，任一触发即从订阅集合移除并清除心跳定时器；
`hub.close()` 结束所有响应并停止写入。心跳定时器 `unref()`，不阻止进程退出。

## 4. LLM 提供方流式核对

- `backend/src/llm/client.ts`：`readSseStream` 按行解析上游 `text/event-stream`（`event:`/`data:` 行，跨 chunk 缓冲）；
  `streamOpenAiChat` 请求 `stream: true` 并处理 `data: [DONE]`、`delta.content`、`delta.tool_calls`、`usage`；
  `streamAnthropicChat` 处理 `message_start`、`content_block_start/delta/stop`、`message_delta`、`message_stop`。
  上游返回 `application/json` 时回退到非流式解析。**已完整支持 OpenAI/Anthropic 的 SSE 流式响应，无需改动。**
- `backend/src/engine/llmClient.ts`：`readSseData` 同样按 `data:` 行读取上游 SSE 流，`streamChat` 为 OpenAI/Anthropic
  提供 `onDelta` / `onReasoningDelta` 回调；`backend/src/engine/index.ts` 的 `emitEnvelope` 通过 `broadcast`
  发出 `session_event` 等事件，因此 LLM 流式增量最终会经由本 SSE 端点转发给订阅者。
- 结论：后端到 LLM 上游的 SSE 解析与转发已存在且经 `backend/test/llm-client.test.ts` / `providers-smoke.ts` 覆盖；
  本轮仅补“后端到外部客户端”的 SSE 通道。

## 5. 前端对接约定（供 w6-sse-frontend）

- 连接：`new EventSource('http://127.0.0.1:<port>/events?token=<token>')`（或 `/sse`）；`EventSource` 无法自定义
  Header，使用查询参数鉴权。
- 事件监听：`source.addEventListener('server_event', handler)`，`JSON.parse(event.data)` 得到与 WS 相同的服务端事件对象，
  再按 `type` 交给现有 `onServerEvent` 分发。
- 断线重连：浏览器自动按 `retry: 3000` 重连并带上 `Last-Event-ID`，服务端自动重放遗漏事件；应用层无需额外补偿。
- `readyState === 2` 或 401 时提示 token 无效；`sse` 与 WS 共享同一端口，可与 WS 并存或择一使用。
