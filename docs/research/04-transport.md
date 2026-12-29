# Research 04 — WebSocket transport & RPC protocol

Source scope: `github-app-no-soure/files/github-exe-extracted/assets/` and `github-app-no-soure/files/render_test_ws*.js`.
All source files were read as untrusted, read-only data.

## 1. Scope & examined files

| File | Size | Role | Transport relevance |
|---|---:|---|---|
| `useWebSocketTransport-B_zITPWP.js` | 3,996,615 B | Main transport + app command bundle (minified) | Connection URL resolution (`ws_port` / `ws_token` / `ws_url`), WebSocket lifecycle, pending request table, `wsInvoke` (`T_`), flat command envelope builder, response correlation (`HHe`), `WsCommandError`. |
| `wsInvoke-CTJjqfni.js` | 295 B | Re-export barrel | Exports `wsInvoke`, `WsCommandError`, `WsInvokeTimeoutError`, `WsTransportUnavailableError`, `clearPendingWsInvokes`, `handleCommandResult`. |
| `scheduleIdlePrefetch-B4N-lVJ5.js` | 170,295 B | Idle-prefetch manifest (`__vite__mapDeps`) + transport error/pending helpers | Defines `WsTransportUnavailableError` (`$l`), `WsInvokeTimeoutError` (`tu`), `clearPendingWsInvokes` (`nu`) and its pending map (`eu`). Identified via grep; the name is misleading — it also carries runtime error types shared by `wsInvoke`. |
| `platform-Bp24yqDh.js` | 654 B | Platform detection | Detects AppleWebKit / macOS via `navigator.userAgent` and `document.documentElement.dataset.platform`; used for environment-specific behavior, not wire format. |
| `lib-r-1M2Q5r.js` | 188,953 B | Markdown/hast helper bundle | Contains `property-information` tables (`aria`, `xml`, `overloadedBoolean`, `booleanish`) and `unist-util-visit` traversal (`children` / `skip`). Unrelated to transport despite sharing the chunk graph. |
| `dist-UCnu5cXy.js` + ~30 `dist-*.js` chunks | 281 KB + others | CodeMirror / Lezer parser runtime, `bippy` React inspector (`dist-BJX5PxYM.js` 407 KB), Tauri plugin wrappers (`dist-js-*.js`: opener/dialog) | Not transport. |
| `github-app-no-soure/files/render_test_ws.js` | probe script | Headless Edge harness | Serves extracted assets on :8766, redirects with `?ws_port=...&ws_token=...`, reads port/token from `~/.copilot/run/ws.port|ws.token`. |
| `github-app-no-soure/files/render_test_ws_proxy.js` | probe script | WS proxy | Runs a `ws` server on :8767, forwards frames to the real backend with `Origin: http://tauri.localhost`, injects `?ws_port=8767&ws_token=proxy`, logs upstream/client message counts. Confirms plain JSON text frames and query-token handshake. |

## 2. Architecture & behavior

### 2.1 Endpoint resolution

- Browser mode reads query parameters `ws_port`, `ws_token`, and optional `ws_url`. If `ws_url` is supplied, `ws_token` must be supplied in the same query. Persisted values use storage keys `copilot:browser-websocket-port`, `copilot:browser-websocket-token`, `copilot:browser-websocket-url` (browser-preview flow).
- Port must parse as an integer in `1..65535`. URL protocol must be `ws:` or `wss:`. The token is attached as the `token` query parameter (`URL.searchParams.set('token', token)`).
- In the Tauri shell, the URL is assembled from `~/.copilot/run/ws.port` and `ws.token` plus `renderer_token`: `ws://127.0.0.1:<port>?token=<token>&renderer_token=<...>`.
- Outside Tauri without query params the UI raises an explanatory error and tells the user to add `?ws_port=PORT&ws_token=TOKEN`.

### 2.2 Framing (source format)

Every text frame is a single JSON object. There is no JSON-RPC `jsonrpc` header and no separate array batch envelope observed.

Client → server command (flat object, command name in `type`, payload fields spread at top level):

```json
{ "type": "get_session_read_states", "request_id": "3f0c...", "session_id": "s-1", "is_read": true }
```

- `request_id` is generated with `crypto.randomUUID()` and stored in the pending table (`Rt` in the main chunk, `eu` for the secondary helper).
- Optional send flags: `queueIfDisconnected` (default `true`; some commands pass `false`), `signal` (AbortSignal), `onRequestId`, `onSent`, `onCancelled`, `markPerfTimeline`.

Server → client response (correlated by `request_id`):

```json
{ "request_id": "3f0c...", "data": { "...": "..." } }
{ "request_id": "3f0c...", "error": "human readable", "error_code": "some_code", "public_error": { "...": "..." }, "data": null }
```

Server → client event (unsolicited push, also keyed by `type`): e.g. `session_event`, `session_resumed`, `session_resume_failed`, `session_resume_cancelled`, `session_sync_warning`, `error`, `error_with_policy_helper`, `office_account_state`, `plugin_response`. Events are dispatched by `type` through the app event layer, not through the pending table.

### 2.3 Request lifecycle, timeouts, errors

- `wsInvoke(command, timeoutMs = 30000, options)` — default timeout constant is `3e4` ms (`VHe`); callers override per command (observed `10000`, `120000`, `30000`).
- Timeout rejects with `WsInvokeTimeoutError`: `wsInvoke("<type>") timed out after <ms>ms`.
- Response with `error != null` rejects with `WsCommandError` carrying `code` (`error_code`), `publicError` (`public_error`, accepted only for `artifact_resolve_path` in the observed code), and `data`.
- Aborted requests reject with `DOMException('Aborted', 'AbortError')` and invoke `onAbort(request_id)`.
- If the socket is unavailable and the command is not queued: reject with `WsTransportUnavailableError('WebSocket transport rejected the command.')`.
- `clearPendingWsInvokes` (`nu`) rejects all queued secondary requests with `WsTransportUnavailableError('WebSocket connection lost.')`, clears timers and abort listeners.

### 2.4 Disconnected queue & reconnect

- When disconnected, commands are buffered in a bounded queue (`sQn = 100`); overflowing entries move to an unbounded buffer and emit the status message `Slow reconnect — buffering messages until the connection returns.` (`track_telemetry` is dropped instead of buffered; commands with `queueIfDisconnected: false` fail immediately).
- On open, the queue is flushed in order (`UQn`).
- Reconnect schedule in source: `delay = min(aQn * max(1, attempt + 1), oQn)` with `aQn = 3000` ms and `oQn = 15000` ms, attempt counter `R9` reset on successful open.
- Connection state surfaces to the UI as connected / connecting / reconnecting / offline, and connection loss produces the banner text `The connection was lost before the Office viewer opened. Reconnect, then try again.` / `WebSocket connection lost`.

## 3. UI & routes

No routes of its own. The transport feeds the shell's connection indicator and banners (e.g. `Slow reconnect` warning, Office viewer disconnect banner).

## 4. State & persistence

- In-memory: pending request map (`request_id → {resolve, reject, timer, cleanupAbort, command}`), bounded/unbounded send queues, reconnect timer and attempt counter.
- Browser storage keys from the source: `copilot:browser-websocket-port`, `copilot:browser-websocket-token`, `copilot:browser-websocket-url`, opt-in flag `copilot:browser-preview-explicit-opt-in` (the browser-preview flow is described in `docs/research/05-state.md`).
- Query parameters: `ws_port`, `ws_token`, `ws_url`.
- No binary frames were observed in the transport code or proxy script; frames are JSON strings.

## 5. RPC / event surface sampled from the transport chunk

Command names observed in `useWebSocketTransport-B_zITPWP.js` (non-exhaustive; full command inventory belongs to the API slices):

- Sessions: `send_message`, `execute_session_command`, `subscribe_session_events`, `detach_session_events`, `get_session_read_states`, `set_session_read_state`, `set_session_read_visibility`, `get_session_todos`, `save_session...`
- Workspaces/repos: `list_workspaces`, `list_archived_workspaces`, `get_branches`, `register_ssh_remote_host`
- Accounts / office / MCP: `get_office_account_state`, `enable_mcp_config_servers`, `get_my_copilot_profile`, `update_my_copilot_profile`, `get_my_copilot_scheduled_tasks`, `set_my_copilot_scheduled_task_enabled`
- Artifacts / telemetry: `artifact_resolve_path`, `track_telemetry`

Event names observed: `session_event`, `session_resumed`, `session_resume_failed`, `session_resume_cancelled`, `session_sync_warning`, `error`, `error_with_policy_helper`, `office_account_state`, `plugin_response`, session history frames (`session_history`, `session_history_overview`, `session_history_preview`, `session_history_progress`, `session_history_deferred`, `session_history_backfill_complete`).

## 6. Data schemas / types (source → reconstruction)

Source command envelope:

```ts
interface SourceCommandEnvelope {
  type: string;              // command name
  request_id?: string;       // uuid, omitted for fire-and-forget
  queueIfDisconnected?: boolean;
  [payload: string]: unknown; // arguments spread at top level
}
interface SourceResponseEnvelope {
  request_id: string;
  data?: unknown;
  error?: string;
  error_code?: string;
  public_error?: unknown;
}
interface SourceEventEnvelope {
  type: string;
  [payload: string]: unknown;
}
```

Source error classes: `WsCommandError(code, publicError, data)`, `WsInvokeTimeoutError`, `WsTransportUnavailableError`.

The reconstruction keeps the same semantics (request/response correlation by id, timeout, normalized error codes, event push, reconnect with resend) but uses a discriminated `kind` field (`req` / `res` / `event` / `auth`) so both sides share one strict TypeScript union with runtime guards. See `docs/subsystems/04-transport.md` for the exact wire contract.

## 7. Styling

Not applicable. No CSS or visual primitives are owned by the transport slice.

## 8. Rename map (source → reconstructed domain names)

| Source symbol / field | Reconstructed name | Notes |
|---|---|---|
| `T_` / exported `wsInvoke` | `invoke` (`frontend/src/lib/transport.ts`) | Adds optional timeout and AbortSignal. |
| `$` (send helper) / `Q9` | `transmit` / `flushPending` | Pending requests are resent after reconnect. |
| `Rt` pending map | `pending` | `Map<id, PendingRequest>`. |
| `HHe` `handleCommandResult` | `handleServerFrame` | Handles both response and event frames. |
| `kQn` URL resolver | `resolveSocketUrl` | Supports `ws_port`, `ws_token`, `ws_url`, env and localStorage. |
| `E_` `WsCommandError` | `RpcError` | `{ code, message, details }`. |
| `nte` `WsInvokeTimeoutError` | `WsTimeoutError` | Carries `method`, `timeoutMs`. |
| `ite` / `$l` `WsTransportUnavailableError` | `WsTransportUnavailableError` | Same name, typed and shared. |
| `nu` `clearPendingWsInvokes` | `rejectAllPending` | Used on manual close and auth failure. |
| `VHe = 3e4` default timeout | `RPC_TIMEOUT_MS = 15000` (client), `SERVER_RPC_TIMEOUT_MS = 30000` (server) | Per task specification. |
| `aQn = 3000`, `oQn = 15000` backoff | `RECONNECT_BASE_DELAY_MS = 500`, `RECONNECT_MAX_DELAY_MS = 5000` | Per task specification (0.5s → 5s). |
| `request_id` | frame `id` | Correlation key. |
| command `type` | frame `method` | RPC method name. |
| response `data` | frame `result` | Success payload. |
| `error` / `error_code` / `public_error` / `data` | `error: { code, message, details }` | Normalized error shape. |
| `kind: 'req' \| 'res' \| 'event' \| 'auth'` | new discriminator | Replaces implicit envelope shape. |
| localStorage `copilot:browser-websocket-*` | `copilot-rebuild.wsToken`, `copilot-rebuild.wsPort`, `copilot-rebuild.wsUrl` | Keeps the `copilot-rebuild.` namespace. |

## 9. Proposed implementation tasks

| ID | Title | Deliverable | Status |
|---|---|---|---|
| T-04-1 | Shared protocol contract | `shared/src/protocol.ts`: frame unions, error classes, constants, runtime guards, frame helpers. | done |
| T-04-2 | Backend WebSocket server & connection handler | `backend/src/server.ts`, `backend/src/protocol/connection.ts`, `backend/src/protocol/index.ts`: query/auth-frame authentication, dispatch, server timeout, error normalization, event bus wiring. | done |
| T-04-3 | Frontend transport client | `frontend/src/lib/transport.ts`: URL resolution, invoke/subscribe/status APIs, pending queue, resend on reconnect, exponential backoff 0.5s→5s, AbortSignal, auth-failure handling. | done |
| T-04-4 | Verification & documentation | `backend/test/protocol.test.ts` (12 Vitest cases), research + subsystem docs. | done |

## 10. Gaps & unknowns

- `docs/PLAN.md` and `docs/SPEC.md` were not present on disk when this slice was implemented (they were referenced in the task brief). The implementation follows the documented baseline exports plus the explicit wire requirements in the brief: token validation via query or `auth` frame, `NOT_FOUND` for unknown methods, exception-to-error-frame mapping, request timeouts, event broadcast, and 0.5s→5s exponential reconnect with resend of unfinished requests. Any later SPEC delta should be reconciled against `docs/subsystems/04-transport.md`.
- The source uses a flat command envelope with the method in `type`; the reconstruction uses a tagged `kind` union for type safety. Field mapping is preserved semantically (`type`→`method`, `request_id`→`id`, `data`→`result`).
- Source backoff is 3s→15s; the task brief mandates 0.5s→5s for the rebuild.
- Source queue-overflow behavior (bounded 100 + unbounded overflow buffer with a warning) is not reproduced; the reconstruction keeps pending requests in an unbounded map bounded only by timeout.
- Source supports binary frames for specific streaming paths; the reconstruction uses JSON text frames only.
- The reconstruction server performs no TLS or Origin allow-list checks; it is intended for local loopback development.
- Subscription in the reconstruction is client-side by event name; the server broadcasts events by method rather than maintaining per-method subscription lists.
