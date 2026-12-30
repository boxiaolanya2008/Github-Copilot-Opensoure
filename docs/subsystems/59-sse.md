# S59 — SSE 事件流子系统（R6-05）

## 归属文件

| 文件 | 说明 |
|---|---|
| `backend/src/sse.ts` | SSE hub：鉴权、帧编码、环形重放缓冲、心跳、断开清理 |
| `backend/src/server.ts` | 新建 HTTP 服务器承载 SSE 与 WebSocket（同端口），`RunningServer` 暴露 `sseConnectionCount()` |
| `backend/test/sse.test.ts` | 真实 HTTP 端口集成测试（连接、推送、鉴权、405/404、重放、写满淘汰、心跳、断开清理） |
| `docs/research/59-sse.md` | 原版取证与协议说明 |
| `docs/subsystems/59-sse.md` | 本文 |

前端对接（EventSource 接入、与 WS transport 并存）归 w6-sse-frontend，本文件仅约定契约。

## 导出契约

```ts
// backend/src/sse.ts
export const SSE_PATHS = ['/events', '/sse'] as const;
export const SSE_EVENT_NAME = 'server_event';
export const DEFAULT_SSE_REPLAY_LIMIT = 256;
export const DEFAULT_SSE_HEARTBEAT_MS = 15_000;
export const SSE_RETRY_MS = 3_000;

export interface SseHub {
  handleRequest(req: IncomingMessage, res: ServerResponse): boolean;
  broadcast(payload: unknown): void;
  connectionCount(): number;
  close(): void;
}
export function createSseHub(options: { token: string; replayLimit?: number; heartbeatMs?: number }): SseHub;
```

`ServerOptions` 新增可选项 `sseReplayLimit?: number`、`sseHeartbeatMs?: number`；
`RunningServer` 新增 `sseConnectionCount: () => number`。原有 `port`/`broadcast`/`connectionCount`/`close` 语义不变。

## 行为

- 端点：`GET /events`、`GET /sse`，与 WebSocket 共用 `startServer` 的 HTTP 端口。
- 鉴权：查询参数 `token`/`access_token`/`ws_token` 或 `Authorization: Bearer <token>`；失败返回 `401` JSON。
- 响应头：`Content-Type: text/event-stream; charset=utf-8`、`Cache-Control: no-cache, no-transform`、`Connection: keep-alive`、`X-Accel-Buffering: no`。
- CORS：所有 SSE 响应（200 与 401/405/503 JSON）带 `Access-Control-Allow-Origin: *` 与 `Access-Control-Allow-Headers: Last-Event-ID, Cache-Control, Accept, Authorization`；`OPTIONS` 返回 `204` + `Access-Control-Allow-Methods: GET, OPTIONS`，供 Vite 5173 / Electron 静态页面跨源连接 `127.0.0.1:7801`。
- 连接建立帧：`retry: 3000` + `: connected` 注释。
- 事件帧：`id: <n>`（进程内递增）、`event: server_event`、`data: <JSON 广播载荷>`。
- 广播：`startServer` 的 `broadcast` 同时推送给 WS 客户端与 SSE 订阅者；所有领域命令与 engine 发出的服务端事件自动覆盖。
- 重放：`Last-Event-ID` 头或 `since` 查询参数（`since` 优先），重放环形缓冲中 `id > since` 的事件后再进入实时流；默认缓冲 256 条。
- 心跳：每 15s（可配置）写 `: keep-alive` 注释，定时器 `unref()`。
- 清理：`req`/`res` 的 `close`/`error` 均移除订阅并清心跳；`server.close()` 结束所有 SSE 连接后关闭 WS 与 HTTP。
- 错误：非 GET → `405`；未知路径 → `404`；关闭中 → `503`。

LLM 上游 SSE：`backend/src/llm/client.ts`（`readSseStream`、`streamOpenAiChat`、`streamAnthropicChat`）与
`backend/src/engine/llmClient.ts`（`readSseData`、`streamChat`）已支持 OpenAI/Anthropic `text/event-stream` 流式响应，
其增量经 engine 的 `broadcast` 进入本端点，无需改动。

## 验证

```
npx tsc --noEmit -p backend/tsconfig.json
npx vitest run backend/test/sse.test.ts backend/test/protocol.test.ts
```

`sse.test.ts` 覆盖：`/events` 与 `/sse` 响应头与连接帧；广播事件的 id/event/data 帧；缺失/错误 token 401 与 Bearer 接受；
CORS 响应头与 OPTIONS 预检 204；POST 405 与未知路径 404；`Last-Event-ID` 与 `since` 重放；`sseReplayLimit` 淘汰；心跳注释；断开后连接数归零且广播不抛错；
与 WS 同端口共享广播。
