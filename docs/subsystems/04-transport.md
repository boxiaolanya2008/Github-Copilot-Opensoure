# 04 — WebSocket Transport (subsystem)

## Scope

Shared protocol types, frontend WebSocket client, backend WebSocket server and command registry.
Source files:

- `shared/src/protocol.ts` — constants, envelope types, error classes
- `shared/src/commands.ts` — command name table (`COMMANDS`, `CommandName`, `COMMAND_NAMES`)
- `frontend/src/protocol/client.ts` — `wsInvoke`, `onServerEvent`, `connectSocket`, `closeSocket`,
  `onSocketStatus`, `getSocketStatus`, `resolveSocketUrl`
- `backend/src/server.ts` — `startServer`
- `backend/src/registry.ts` — `CommandRegistry`, `CommandError`
- `backend/test/protocol.test.ts` — protocol test suite

## Shared contract

`shared/src/protocol.ts` exports `DEFAULT_WS_PORT=7801`, `DEFAULT_WS_TOKEN='dev-token'`,
`RPC_TIMEOUT_MS=30000`, `MAX_QUEUED_MESSAGES=100`, reconnect bounds, storage/query key tables,
`WS_ERROR_CODES`, close code `4401`, original URL error strings, and the types
`CommandRequest`, `CommandSuccess`, `CommandFailure`, `CommandResponse`, `ServerEvent`, `InvokeOptions`.
Error classes: `WsCommandError` (`code`, `publicError`, `data`), `WsTimeoutError`
(alias `WsInvokeTimeoutError`, message `wsInvoke("<cmd>") timed out after <ms>ms`),
`WsTransportUnavailableError`. `isFailure(response)` detects failure envelopes.

## Frontend client

`resolveSocketUrl()` priority: query `ws_url` (requires query `ws_token`) → stored URL + stored token →
env `VITE_WS_URL` → query `ws_port` / stored port / env `VITE_WS_PORT` → `requireExplicitParams` error →
dev fallback `ws://127.0.0.1:7801?token=...` on Vite dev or `file:` → same-origin `/ws`.
Resolved port and token are persisted under `copilot:browser-websocket-*`.

`wsInvoke(command, params, options)` builds `{...params, type, request_id}`. A single pending table
tracks timeouts (default 30 s), abort signals, and queued sends. Frames are sent directly when the socket
is open, otherwise queued (bounded at 100 plus overflow) and the connection is opened; with
`queueIfDisconnected: false` the call rejects immediately. One parser handles both response frames and
server events: frames whose `request_id` is pending settle the promise (success → `data ?? null`;
failure → `WsCommandError`), other frames with a string `type` go to event handlers. On close every
pending call rejects with `WebSocket connection lost.` and reconnect is scheduled with exponential
backoff `min(500·2^n, 5000)` ms. `closeSocket()` suppresses reconnect and rejects pending calls.

## Backend server and registry

`startServer({ port, token, registry, host? })` listens (default `127.0.0.1`), accepts `/` and `/ws`,
validates `token` / `ws_token`, sends `unauthorized` error frame and closes with `4401` on mismatch.
Valid frames are parsed as JSON, validated as objects with a non-empty string `type`, split into
`type`, `request_id`, and params. `registry.dispatch(type, params, ctx)` runs the handler; results return
as `{ request_id, data: data ?? null }` (frames without `request_id` are executed fire-and-forget).
Thrown errors map to `{ request_id, error, error_code, public_error?, data }`:
`CommandError` fields (`code`, `publicError`, `data`) are preserved, plain `Error` falls back to
`internal_error` and `data: null`. Malformed JSON / invalid envelopes produce `bad_request`; unknown
commands produce `unknown_command`. `ctx.broadcast(payload)` and `server.broadcast(payload)` send an
event frame to every authenticated open socket. `close()` terminates sockets and resolves after
`WebSocketServer.close`.

`backend/src/index.ts` loads every `backend/src/commands/*.ts` module and calls
`registerCommands(registry, { db, broadcast })`; commands register via `registry.register(type, handler)`.
Duplicate registration throws.

## Commands table

`COMMANDS` holds 733 camelCase keys mapped to snake_case wire names (728 bundle-derived including the 148
names cross-checked with redo-30's command surface, 5 legacy baseline names). See
`docs/research/04-transport.md` for extraction rules.

## Verification

- `npx vitest run backend/test/protocol.test.ts` — 15 tests: handshake paths and token fields,
  unauthorized close 4401, flat request unwrapping, null data, out-of-order concurrent responses,
  fire-and-forget frames, `CommandError` mapping, plain error fallback, `unknown_command`,
  `bad_request`, authenticated-only broadcast, timeout wording, `WsCommandError` fields, `isFailure`.
- `npx tsc --noEmit -p backend` — protocol files clean (errors in other workers' command modules are
  outside this slice).
- `npx tsc --noEmit -p shared` — shared protocol/commands clean.
