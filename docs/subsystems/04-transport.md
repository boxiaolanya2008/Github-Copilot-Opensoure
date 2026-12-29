# 04 — WebSocket Transport (subsystem)

## Scope

Shared protocol types, frontend WebSocket client, backend WebSocket server and command registry.
Source files:

- `shared/src/protocol.ts` — constants, envelope types, error classes
- `shared/src/commands.ts` — command name table (`COMMANDS`, `CommandName`, `COMMAND_NAMES`)
- `frontend/src/protocol/client.ts` — `wsInvoke`, `onServerEvent`, `connectSocket`, `closeSocket`,
  `onSocketStatus`, `getSocketStatus`, `resolveSocketUrl` (documented in `frontend/src/protocol/README.md`)
- `backend/src/server.ts` — `startServer`
- `backend/src/registry.ts` — `CommandRegistry`, `CommandError`
- `tests/protocol.test.ts` — shared protocol constants/helpers
- `backend/test/protocol.test.ts` — server transport test suite

## Shared contract

`shared/src/protocol.ts` exports `DEFAULT_WS_PORT=7801`, `DEFAULT_WS_TOKEN='dev-token'`,
`RPC_TIMEOUT_MS=30000`, `MAX_QUEUED_MESSAGES=100`, `RECONNECT_BASE_DELAY_MS=3000`,
`RECONNECT_MAX_DELAY_MS=15000`, `RESPONSE_FRAME_TYPE='command_result'`,
`SERVER_HELLO_EVENT='server_hello'`, storage/query key tables (`WS_QUERY_PARAMS` includes `ws_port`,
`ws_token`, `ws_url`, `requester_id`, `session_channels`), `WS_ERROR_CODES`, close code `4401`, original
URL error strings, and the types `CommandRequest`, `CommandSuccess`, `CommandFailure`, `CommandResponse`,
`ServerEvent`, `InvokeOptions`. Error classes: `WsCommandError` (`code`, `publicError`, `data`),
`WsTimeoutError` (alias `WsInvokeTimeoutError`, message `wsInvoke("<cmd>") timed out after <ms>ms`),
`WsTransportUnavailableError`. `isFailure(response)` detects failure envelopes.

## Frontend client

`resolveSocketUrl()` priority: query `ws_url` (requires query `ws_token`) → stored URL + stored token →
env `VITE_WS_URL` → query `ws_port` / stored port / env `VITE_WS_PORT` → `requireExplicitParams` error →
dev fallback `ws://127.0.0.1:7801?token=...` on Vite dev or `file:` → same-origin `/ws`. Resolved port and
token are persisted under `copilot:browser-websocket-*`. The returned URL always carries `requester_id`
(UUID persisted in sessionStorage `copilot:websocket-requester-id`) and `session_channels=false`, matching
the original `X9` wrapper around `kQn`.

`wsInvoke(command, params, options)` builds `{...params, type, request_id}`. A single pending table
tracks timeouts (default 30 s), abort signals, and queued sends. Frames are sent directly when the socket
is open, otherwise queued (bounded at 100 plus overflow) and the connection is opened; with
`queueIfDisconnected: false`, or for `track_telemetry` while disconnected, the call rejects immediately
with `WsTransportUnavailableError("WebSocket transport rejected the command.")`. One parser handles both
response frames and server events: frames whose `request_id` is pending settle the promise (success →
`data ?? null`; failure → `WsCommandError`), `command_result` frames are never forwarded as events, other
frames with a string `type` go to event handlers. On close every pending call rejects with
`WebSocket connection lost.` and reconnect is scheduled with the original linear backoff
`min(3000·max(1, attempt + 1), 15000)` ms (reset on open; URL resolution errors also retry).
`closeSocket()` suppresses reconnect and rejects pending calls.

## Backend server and registry

`startServer({ port, token, registry, host? })` listens (default `127.0.0.1`), accepts `/` and `/ws`,
validates `token` / `ws_token` (ignores `requester_id` / `session_channels`), sends a `command_result`
`unauthorized` error frame and closes with `4401` on mismatch. After a valid handshake it immediately
pushes a `server_hello` event `{ type: "server_hello", connection_id, instance_id,
resource_subscription_batch: false, frontend_log_level: null, local_history_request_fencing: false }`
(per-socket `connection_id`, per-process `instance_id`). Valid frames are parsed as JSON, validated as
objects with a non-empty string `type`, split into `type`, `request_id`, and params.
`registry.dispatch(type, params, ctx)` runs the handler; results return as
`{ type: "command_result", request_id, data: data ?? null }` (frames without `request_id` are executed
fire-and-forget). Thrown errors map to `{ type: "command_result", request_id, error, error_code,
public_error?, data }`: `CommandError` fields (`code`, `publicError`, `data`) are preserved, plain `Error`
falls back to `internal_error` and `data: null`. Malformed JSON / invalid envelopes produce `bad_request`;
unknown commands produce `unknown_command`. `ctx.broadcast(payload)` and `server.broadcast(payload)` send an
event frame to every authenticated open socket. `close()` terminates sockets and resolves after
`WebSocketServer.close`.

`backend/src/index.ts` loads every `backend/src/commands/*.ts` module and calls
`registerCommands(registry, { db, broadcast })`; commands register via `registry.register(type, handler)`.
Duplicate registration throws.

## Commands table

`COMMANDS` holds 855 camelCase keys mapped to snake_case wire names: 728 bundle-derived including the 148
names cross-checked with redo-30's command surface, 124 snake_case reconstruction commands declared in
`shared/src/domain/*.ts`, and 5 legacy baseline names. Two extraction false positives (`d50`, `type`) were
removed. Dotted reconstruction aliases (`workspaces.list`, `sessions.get`, `git.status`, …) stay in the
domain tables only. See `docs/research/04-transport.md` for extraction rules.

## T08 alignment notes (divergences from SPEC §2 fixed to bundle)

- Server responses now carry `type: "command_result"` (original client envelope parser requires `type`
  and routes `command_result` to the pending table). Client still tolerates a response matched only by
  `request_id`.
- Reconnect backoff changed from exponential 500→5000 ms to original linear 3000→15000 ms.
- Connection URL appends `requester_id` + `session_channels=false`; server sends `server_hello` on open.
- `track_telemetry` frames are dropped while disconnected instead of queued.
- `docs/SPEC.md` §2 still says success `{request_id, data}` and 0.5→5 s backoff; T08 does not own SPEC.md,
  coordinator/planner should sync those two lines.

## Verification

- `npx vitest run tests/protocol.test.ts backend/test/protocol.test.ts` — 26 tests: shared constants
  (defaults, snake_case codes, query/storage keys, reconnect/frame-type constants, error classes,
  `isFailure`) and server suite (handshake paths and token fields, `server_hello` ids, unauthorized close
  4401, `command_result` envelope, flat request unwrapping, null data, out-of-order concurrent responses,
  fire-and-forget frames, `CommandError` mapping, plain error fallback, `unknown_command`, `bad_request`,
  authenticated-only broadcast, timeout wording).
- `npx tsc --noEmit -p shared/tsconfig.json && npx tsc --noEmit -p backend/tsconfig.json && npx tsc --noEmit -p frontend/tsconfig.json` — clean.
