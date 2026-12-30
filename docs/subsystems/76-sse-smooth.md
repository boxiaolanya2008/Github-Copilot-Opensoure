# 76 — SSE 平滑流式输出（R8-04）

Owned paths: `backend/src/sse.ts`, `backend/src/server.ts`, `frontend/src/protocol/sseClient.ts`,
`frontend/src/protocol/client.ts`, `docs/research/76-sse-smooth.md`.

Research notes and original-bundle evidence: `docs/research/76-sse-smooth.md`.

## Backend SSE (`backend/src/sse.ts`, `backend/src/server.ts`)

- Endpoints: `GET /events` and `GET /sse` (token via `?token=` / `?access_token=` / `?ws_token=` or
  `Authorization: Bearer`). CORS preflight `OPTIONS` returns 204.
- Response headers: `Content-Type: text/event-stream; charset=utf-8`,
  `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no`.
- `res.flushHeaders()` is called immediately after the headers, and the TCP socket has
  `setNoDelay(true)` (also applied to every accepted HTTP/WS connection in `startServer`), so each
  token delta is written out as soon as `broadcast` is called — no Nagle coalescing.
- `broadcast(payload)` serializes once, assigns a monotonic `id`, appends to the bounded replay ring
  (`sseReplayLimit`, default 256) and writes one `id/event/data` frame per connection synchronously,
  preserving order. No timers, batching or token merging are used on the server.
- Replay: `Last-Event-ID` header or `?since=` re-sends buffered events with `id > since`.
- Heartbeat comment (`: keep-alive`) every `sseHeartbeatMs` (default 15 s); `retry: 3000` sent on connect.
- WebSocket server: `perMessageDeflate: false` so event frames are not held in a compression buffer.

## Frontend SSE client (`frontend/src/protocol/sseClient.ts`)

- Transport: `fetch` with `Accept: text/event-stream`, `Cache-Control: no-cache`, `Last-Event-ID`, and
  `?since=` (from the last event ID). Body is read chunk-by-chunk via `ReadableStream.getReader()` and
  decoded with `TextDecoder({ stream: true })` into `createSseParser` (incremental over `\n` / `\r\n`).
- Frame-batched delivery: parsed frames update `lastEventId` / `retry` immediately and are queued;
  `scheduleFlush()` drains the queue at most once per animation frame (`requestAnimationFrame`, falling
  back to `queueMicrotask`, then `setTimeout(0)`). Every queued message is delivered in arrival order to
  all `onSseMessage` subscribers — no token is dropped; React 18 batches the resulting store updates into
  one commit per frame.
- `flushSseMessages()` drains pending messages synchronously; `closeInternal` drains before closing.
- Resilience: `heartbeatTimeoutMs` (45 s) aborts stalled streams, reconnect uses server `retry` or
  exponential backoff (`RECONNECT_BASE_DELAY_MS`..`RECONNECT_MAX_DELAY_MS`), 401/403/404/405 disable the
  endpoint, EventSource fallback listens for `server_event` and `message`.

## Event dispatch and dedupe (`frontend/src/protocol/client.ts`)

- `onServerEvent` handlers receive both WS frames and bridged SSE messages via `dispatchServerEvent`.
- Dedupe uses synchronous ID sets (`sse:<id>`, `event.id`, `event_id`, nested `event.id` / `data.id`,
  `request_id`; bounded to 2048 entries) before any handler runs — no delay.
- In `sse` transport mode, WS broadcast events are skipped while the SSE stream is open so each event is
  delivered once.

## Verification

```
npx tsc --noEmit -p backend/tsconfig.json
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run backend/test/sse.test.ts tests/protocol.test.ts tests/r6-tool-cards-clean.test.ts
```
