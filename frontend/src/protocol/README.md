# frontend/src/protocol

WebSocket transport client for the reconstructed Copilot desktop frontend. It mirrors the original
`useWebSocketTransport-*.js` browser module: flat JSON frames, one pending table keyed by `request_id`,
a bounded offline send queue, linear reconnect backoff and server-event fan-out.

Files:

- `client.ts` — `resolveSocketUrl`, `wsInvoke`, `onServerEvent`, `connectSocket`, `closeSocket`,
  `onSocketStatus`, `getSocketStatus`.

Wire contract (shared with `shared/src/protocol.ts` and `backend/src/server.ts`):

- Request frame: `{ "type": "<snake_case_command>", "request_id": "<uuid>", ...params }`.
- Response frame: `{ "type": "command_result", "request_id": "<uuid>", "data": <any> }` on success;
  `{ "type": "command_result", "request_id": "<uuid>", "error": "...", "error_code": "...",
  "public_error"?: <any>, "data": <any|null> }` on failure.
- Server events: `{ "type": "<event>", ...payload }`, e.g. `server_hello`, `session_event`, `session_resumed`.
- Connection URL: `ws://127.0.0.1:<port>?token=<token>&requester_id=<uuid>&session_channels=false`.
  Query overrides `?ws_port=&ws_token=&ws_url=` and storage keys `copilot:browser-websocket-*` are kept
  compatible with the original bundle.

`wsInvoke` defaults: 30 s timeout (`WsTimeoutError`), `queueIfDisconnected` queues up to 100 frames then
overflow, `track_telemetry` is dropped while disconnected, abort signals reject with `AbortError`.
Reconnect delay is `min(3000 * max(1, attempt + 1), 15000)` ms; on close all pending invocations reject with
`WsTransportUnavailableError("WebSocket connection lost.")`.

See `docs/research/04-transport.md` and `docs/subsystems/04-transport.md`.
