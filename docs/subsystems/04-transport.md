# Subsystem 04 — WebSocket transport & RPC protocol

Status: implemented. Owner slice: worker-04 (T04). Research: [../research/04-transport.md](../research/04-transport.md).

## Files

| File | Responsibility |
|---|---|
| `shared/src/protocol.ts` | Single source of truth for frames (`RpcRequestFrame`, `RpcSuccessFrame`, `RpcErrorFrame`, `RpcEventFrame`, `RpcAuthFrame`), `RpcError`, `WsTimeoutError`, `WsTransportUnavailableError`, error codes, protocol constants, runtime guards (`isClientFrame`, `isServerFrame`, `parseClientFrame`, `parseServerFrame`), frame factories (`createRequestFrame`, `createSuccessFrame`, `createErrorFrame`, `createEventFrame`) and `toRpcErrorShape`. |
| `backend/src/server.ts` | `startServer(options)` creates the `ws` server on `/ws`, tracks `RpcConnection` instances by client id, and returns `{ port, close }`. Accepts optional `requestTimeoutMs`, `host`, `path`. |
| `backend/src/protocol/connection.ts` | `RpcConnection`: per-socket authentication state machine, frame parsing, request dispatch with timeout race, `EventBus` registration, and cleanup on close. |
| `backend/src/protocol/index.ts` | Barrel export for the protocol package. |
| `frontend/src/lib/transport.ts` | Browser transport client: `connectTransport`, `closeTransport`, `invoke<T>`, `subscribe`, `getTransportStatus`, `subscribeTransportStatus`, `rpcErrorCode`, `rpcErrorMessage`. |
| `backend/test/protocol.test.ts` | Vitest integration suite against a real `ws` server on an ephemeral port. |

## Wire protocol

Transport: JSON text frames over a WebSocket at path `/ws`. Every frame carries a `kind` discriminator.

Client → server:

```ts
// request
{ kind: 'req', id: string, method: string, params?: unknown }
// authentication frame (used when the URL has no token query)
{ kind: 'auth', token: string }
```

Server → client:

```ts
// success
{ kind: 'res', id: string, ok: true, result: unknown }
// error
{ kind: 'res', id: string, ok: false, error: { code: RpcErrorCode, message: string, details?: unknown } }
// server-pushed event
{ kind: 'event', method: string, params?: unknown }
```

Error codes: `UNAUTHORIZED`, `BAD_REQUEST`, `NOT_FOUND`, `CONFLICT`, `TIMEOUT`, `INTERNAL`, `UNSUPPORTED`.

### Constants

| Constant | Value | Meaning |
|---|---:|---|
| `WS_PATH` | `/ws` | WebSocket endpoint path. |
| `DEFAULT_WS_PORT` | `7801` | Backend default port. |
| `DEFAULT_WS_TOKEN` | `dev-token` | Development token used when nothing else is configured. |
| `RPC_TIMEOUT_MS` | `15000` | Default client-side request timeout. |
| `SERVER_RPC_TIMEOUT_MS` | `30000` | Default server-side handler timeout. |
| `RECONNECT_BASE_DELAY_MS` | `500` | First reconnect delay. |
| `RECONNECT_MAX_DELAY_MS` | `5000` | Reconnect delay cap. |
| `AUTH_FRAME_ID` | `auth` | Response id used for authentication errors. |
| `WS_UNAUTHORIZED_CLOSE_CODE` | `4401` | Close code sent after an authentication failure. |

## Server behavior

### Handshake & authentication

1. On upgrade, the server reads `token` (or the legacy alias `ws_token`) from the query string.
   - Matching token (non-empty configured token): connection is authenticated immediately and registered with the `EventBus`.
   - Present but wrong token: server sends `{ kind: 'res', id: 'auth', ok: false, error: { code: 'UNAUTHORIZED', message: 'Invalid or missing token' } }` and closes with code `4401`.
   - No token parameter: connection stays open and waits for an `auth` frame.
2. While unauthenticated:
   - `auth` frame with the correct token authenticates the client (no response frame is sent).
   - `auth` frame with a wrong token → `UNAUTHORIZED` error response (`id: 'auth'`) and close `4401`.
   - Any `req` frame → `UNAUTHORIZED` error response reusing the request `id`, then close `4401`.
   - Malformed JSON → `BAD_REQUEST` with `id: ''`; connection stays open.

An empty configured token is never accepted.

### Request dispatch

- `params` is passed unchanged to `CommandRegistry.dispatch(method, params, ctx)`.
- Unknown methods are rejected by the registry with `RpcError('NOT_FOUND')` and returned as an error frame.
- Handler exceptions are converted by `toRpcErrorShape`: `RpcError` keeps its `code` and `details`; any other error becomes `INTERNAL` with its message. The registry may wrap handler errors with context (`Command <method> failed: ...`).
- `result ?? null` is returned on success.
- `ctx` passed to handlers: `{ clientId, emit(method, params), broadcast(method, params) }`. `emit` sends an event only to the calling socket via `EventBus.sendTo`; `broadcast` sends to every authenticated client.
- If a handler exceeds `requestTimeoutMs` (default `SERVER_RPC_TIMEOUT_MS`, disable with `0`), the server settles the request with a `TIMEOUT` error frame. A late handler resolution or rejection is ignored and never produces a second response.
- Sockets are removed from the `EventBus` and the connection map on close; pending timers are cleared.

## Client behavior (`frontend/src/lib/transport.ts`)

### URL resolution

`resolveSocketUrl()` priority:

1. Explicit URL from `?ws_url=`, `VITE_WS_URL`, or `localStorage['copilot-rebuild.wsUrl']` — the token is appended as `?token=` / `&token=`.
2. Port from `?ws_port=` or `localStorage['copilot-rebuild.wsPort']` — must be an integer `1..65535`; yields `ws://127.0.0.1:<port>/ws?token=...`.
3. Same-origin WebSocket: `ws(s)://<window.location.host>/ws?token=...`, which works through the Vite `/ws` proxy.

Token priority: `?ws_token=` → `VITE_WS_TOKEN` → `localStorage['copilot-rebuild.wsToken']` → `DEFAULT_WS_TOKEN`.

### Request lifecycle

- `invoke<T>(method, params?, options?: { timeoutMs?, signal? })` returns a promise.
- Request ids come from `crypto.randomUUID()` with a timestamp fallback.
- Requests are accepted while `connecting` / `online` / reconnecting and are queued in the `pending` map; they are transmitted immediately when the socket is `OPEN`, otherwise flushed on the next `open`.
- Default timeout is `RPC_TIMEOUT_MS` (override with `timeoutMs`). Expiry removes the pending entry and rejects with `WsTimeoutError(method, timeoutMs)`.
- `AbortSignal` removes the pending entry and rejects with an `AbortError` (name `AbortError`).
- Error responses reject with `RpcError(code, message, details)`; `rpcErrorCode(error)` returns the code or `null`, `rpcErrorMessage(error)` returns a readable message.
- `invoke` before `connectTransport()` or after `closeTransport()` rejects with `WsTransportUnavailableError`.

### Connection lifecycle & reconnect

- Status transitions: `offline` → `connecting` → `online` → (drop) `offline` → `connecting` … Status listeners are notified only on change.
- On an unexpected close, pending requests are kept (their timers keep running) and a reconnect is scheduled with exponential backoff: `min(500 * 2^attempt, 5000)` ms, giving 500, 1000, 2000, 4000, 5000, 5000… milliseconds. The attempt counter resets on a successful open.
- On `open`, all still-pending requests are resent in insertion order.
- A close with code `4401` (authentication failure) stops reconnecting, rejects all pending requests with `RpcError('UNAUTHORIZED', 'WebSocket authentication failed')`, and sets status to `offline`; a subsequent explicit `connectTransport()` is required.
- `closeTransport()` clears timers, closes the socket, resets backoff, rejects all pending requests with `WsTransportUnavailableError`, and sets status `offline`.
- `subscribe(method, handler)` registers client-side listeners for `event` frames by event method; handler exceptions are logged and do not affect other listeners.

## Tests

`backend/test/protocol.test.ts` starts the real server via `startServer` on port `0` (`ws` client):

| Case | Verifies |
|---|---|
| Query token auth | `?token=` accepted, `echo` request returns ok frame. |
| `ws_token` alias | Legacy query parameter accepted. |
| Auth frame | No query token → `auth` frame authenticates → request succeeds. |
| Invalid query token | `UNAUTHORIZED` response with id `auth`, close code `4401`. |
| Invalid auth frame | `UNAUTHORIZED` and close `4401`. |
| Request before auth | `UNAUTHORIZED` using request id, close `4401`. |
| Unknown method | `NOT_FOUND` error frame. |
| Handler exceptions | `Error`→`INTERNAL`, `RpcError('CONFLICT')` keeps code/details, `RpcError('UNSUPPORTED')` keeps code. |
| Malformed JSON | `BAD_REQUEST` with id `''`, connection stays usable. |
| Server timeout | Slow handler → `TIMEOUT` frame, no duplicate frame after late resolution, later fast calls still work. |
| Events | `ctx.broadcast` reaches all authenticated clients; `ctx.emit` reaches only the caller. |
| Disconnect cleanup | Closed clients no longer receive broadcasts. |

Run:

```bash
npx vitest run backend/test/protocol.test.ts
npx tsc --noEmit -p backend
```

Verified result (2026-12-29): 12/12 tests passed. `backend` typecheck reported no errors in the transport files (unrelated errors existed in peer-owned `backend/src/commands/flags.ts`, `backend/src/commands/workflows.ts` and the shared domain barrel at the time of running).

## Consumers & compatibility

The frontend transport keeps the baseline export names used across stores and pages: `connectTransport`, `closeTransport`, `invoke`, `subscribe`, `getTransportStatus`, `subscribeTransportStatus`, `rpcErrorCode`, `rpcErrorMessage`, `TransportStatus`. The backend `startServer({ port, token, registry, bus })` signature and `RunningServer { port, close }` shape are unchanged. `shared/src/protocol.ts` keeps every baseline export and adds guards, factories and constants.
