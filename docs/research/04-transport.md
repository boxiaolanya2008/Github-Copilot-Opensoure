# 04 — WebSocket Transport (research)

Source slice (read-only): `github-app-no-soure/files/github-exe-extracted/assets/`

| Asset | Size | Role |
|---|---:|---|
| `useWebSocketTransport-B_zITPWP.js` | 3,996,615 B | Protocol core: URL resolution, flat frames, pending table, queue, reconnect, events |
| `wsInvoke-CTJjqfni.js` | 295 B | Re-export shim for the public invoke API |
| `scheduleIdlePrefetch-B4N-lVJ5.js` | 170,295 B | Shared error classes (`WsInvokeTimeoutError`, `WsTransportUnavailableError`, clear-pending helper) |
| `platform-Bp24yqDh.js` | 654 B | Platform detection helpers used around URL resolution |
| `files/render_test_ws.js`, `files/render_test_ws_proxy.js` | 3,377 / 4,883 B | Probe harnesses: static server + headless Edge + WS proxy to `~/.copilot/run/ws.port` |

## Original symbols → domain names

| Minified | Domain name | Behaviour |
|---|---|---|
| `kQn` | `resolveSocketUrl` (base resolution; `appendTransportParams` adds requester query) | Query/localStorage/env resolution, validation, exact error strings |
| `$` / `Q9` | `sendCommandFrame` / `wsInvoke` transport layer | Sends flat frame or queues while disconnected |
| `T_` | `wsInvoke` | Creates `request_id`, pending entry, timeout, abort, `onRequestId` |
| `E_` | `WsCommandError` | Carries `code` (`error_code`), `publicError` (`public_error`), `data` |
| `HHe` | `handleCommandResult` | Resolves/rejects pending entry from a `command_result` frame |
| `HZn` | inbound envelope parser | Requires JSON object with non-empty string `type`; `invalid_json` / `invalid_envelope` otherwise |
| `nte` (alias `v`) | `WsInvokeTimeoutError` | Exported by this project as `WsTimeoutError` (alias `WsInvokeTimeoutError`) |
| `ite` / `$l` | `WsTransportUnavailableError` | Connection lost / rejected before send |
| `nu` | clear pending invocations | Rejects all pending with `WebSocket connection lost.` |
| `M9` / `P9` | `queue` / `overflowQueue` | Bounded 100-entry queue (`sQn=100`), overflow kept unbounded |
| `Rt` | `pending` map | `request_id` → pending entry |
| `aQn` / `oQn` / `HQn` | reconnect constants / `scheduleReconnect` | `min(3000 * max(1, R9+1), 15000)` ms, linear |
| `bQn` / `vQn` | `getRequesterId` | UUID persisted in sessionStorage `copilot:websocket-requester-id` |

## URL resolution (original `kQn`, browser mode)

Order of precedence:

1. Query `ws_token`; otherwise cached resolved token; otherwise `localStorage` key
   `copilot:browser-websocket-token`.
2. If query has `ws_url` (Tauri only in the original): it **requires** `ws_token` in the same query,
   otherwise throws `ws_url requires ws_token in the same query`. Relative paths starting with `/`
   (not `//`) are resolved against `window.location` and forced to `ws:`/`wss:`. Any other protocol
   throws `Invalid WebSocket URL protocol: <protocol>`. The resolved token is then set as `token`.
3. Else port from query `ws_port`, cached port, `localStorage` `copilot:browser-websocket-port`.
   Non-integer or out-of-range values throw `Invalid WebSocket port: <value>`.
   Result: `ws://127.0.0.1:<port>?token=<encoded token>`.
4. Original waits 2 s (`uQn=2000`) for Tauri `get_websocket_info`; outside Tauri it throws:
   `Running outside Tauri: add ?ws_port=PORT&ws_token=TOKEN to the URL (find values in ~/.copilot/run/ws.port and ~/.copilot/run/ws.token)`.

Before opening, the original `X9` wrapper appends `requester_id=<uuid>` (sessionStorage
`copilot:websocket-requester-id`, regenerated if not a valid lowercase UUID) and
`session_channels=<Tauri?true:false>` to the resolved URL. The reconstruction appends
`requester_id` and `session_channels=false`.

Storage keys: `copilot:browser-websocket-port`, `copilot:browser-websocket-token`,
`copilot:browser-websocket-url`, plus `copilot:websocket-requester-id` (sessionStorage UUID).

The reconstruction keeps the same keys and messages. Because this is a browser/Vite build with no Tauri
bridge, unresolved configurations fall back to `DEFAULT_WS_PORT` (7801), `DEFAULT_WS_TOKEN` (`dev-token`),
env `VITE_WS_URL`/`VITE_WS_PORT`/`VITE_WS_TOKEN`, or same-origin `/ws` for hosted builds.
`resolveSocketUrl({ requireExplicitParams: true })` throws the original missing-params message.

## Wire protocol (flat envelope)

- Request: `{ "type": "<command>", "request_id": "<uuid>", ...params }`
- Response: the original frontend parser `HZn` rejects any inbound frame without a string `type`, and
  `HHe` only handles `type === "command_result"`. Therefore both success and failure frames carry
  `type: "command_result"`:
  - success `{ "type": "command_result", "request_id": "<uuid>", "data": <any> }`
  - failure `{ "type": "command_result", "request_id": "<uuid>", "error": "<message>", "error_code": "<code>",
    "public_error"?: <any>, "data": <any|null> }`
  The client also settles a pending `request_id` match when `type` is absent, so the simpler SPEC §2
  envelope without `type` remains accepted on the client side only.
- Server event: `{ "type": "<event>", ...payload }` (e.g. `session_event`, `session_resumed`, `server_hello`).
- `server_hello`: sent by the backend immediately after a successful handshake, before any command
  responses: `{ type: "server_hello", connection_id, instance_id, resource_subscription_batch,
  frontend_log_level, local_history_request_fencing }`. Original frontend `BQn` reads these fields to bind
  the requester connection; reconstruction backend sends `resource_subscription_batch: false`,
  `frontend_log_level: null`, `local_history_request_fencing: false` because those capabilities are not
  implemented. `connection_id` is per socket, `instance_id` per server process.
- Token handshake: `?token=` (or `?ws_token=`), path `/` or `/ws`. Missing/wrong token →
  `{ type: "command_result", request_id: "auth", error: "Invalid or missing token", error_code: "unauthorized", data: null }`
  then close `4401 unauthorized`. `requester_id` / `session_channels` query params are ignored by the server.
- Malformed JSON / invalid frames → `{ type: "command_result", request_id: "" | "<id>", error, error_code: "bad_request", data: null }`.

## Invoke semantics

- Default timeout 30,000 ms (`V3e=3e4` / `VHe=3e4` in bundle); message exactly
  `wsInvoke("<command>") timed out after <ms>ms`.
- `AbortSignal`: already-aborted rejects `DOMException('Aborted', 'AbortError')` without sending;
  abort after send removes the pending entry and rejects the same way.
- `onRequestId(requestId)` fires synchronously before the frame is sent or queued.
- `queueIfDisconnected`: default queues; `false` rejects immediately with
  `WsTransportUnavailableError("WebSocket transport rejected the command.")`.
  `track_telemetry` is dropped with the same rejection whenever the socket is not open (original `Q9`).
  Queue cap 100 then overflow buffer; flushed in FIFO order on open.
- Disconnect: all pending invocations reject with `WebSocket connection lost.`, queue is cleared.
- Reconnect: original `HQn` uses `min(aQn * max(1, R9 + 1), oQn)` with `aQn = 3000`, `oQn = 15000` ms —
  linear backoff 3 s, 6 s, 9 s, 12 s, 15 s, 15 s…, reset to 0 on successful open. Reconstruction fixed
  from the old SPEC §2 exponential 500→5000 ms to match the bundle (`RECONNECT_BASE_DELAY_MS=3000`,
  `RECONNECT_MAX_DELAY_MS=15000`). URL resolution failures also schedule a reconnect.
- Events are dispatched to `onServerEvent` handlers; handler exceptions are logged and isolated.
  `command_result` frames are never forwarded to event handlers.
- Original client requires `type` on every inbound frame (invalid envelope cancels the connection); the
  reconstruction drops unparsable/invalid frames silently to stay tolerant of partial backends.

## Command extraction

`shared/src/commands.ts` was generated from bundle call sites matching
`$({type:\`...\`})`, `T_({type:\`...\`})`, `mt(\`...\`)`, `Dt(\`...\`)` and object literals with
`type` plus `request_id`/`session_id`/`workspace_id` (excluding known response/event types:
`git_status_result`, `session_composer_fence`, `session_event`, `session_model_queued`,
`session_runtime_bound`, `user_input_request`, `workspace_changes`, `workspace_file_paths_error`).
Cross-checked against redo-30's independent command-surface extraction
(`docs/research/30-command-surface.md`, 546 commands): 148 additional names were merged (98 invoke + 50 send,
including `history_page` and the `get_app_state`/`get_healthcheck`/`get_repository_*`/`get_space_*`/`skill_import`/
`write_binary_file` families).

T08 audit:

- Every entry was checked against the 1567 bundle chunks: all names except the 5 documented legacy baseline
  names (`assume_workspace_file`, `get_session_history`, `list_sessions`, `list_skills`,
  `set_session_read_states`) exist as quoted strings in the bundle.
- Removed two extraction false positives that are bundle strings but not commands: `d50: 'd50'` (not present
  in any chunk) and `type: 'type'` (matches UI metadata literals such as `{type:\`type\`,label:\`Is\`}`).
- Merged 124 reconstruction-only snake_case commands declared by the domain tables in `shared/src/domain/*.ts`
  (e.g. `list_accounts`, `browser_list_tabs`, `pulls_list`, `spaces_list`, `save_workspace_layout`,
  `telemetry_track`). These are NOT in the bundle; they are the backend command names registered by this
  project's domain modules. Dotted reconstruction aliases (`workspaces.list`, `sessions.get`, `git.status`,
  …) are intentionally kept out of `COMMANDS` because its values are snake_case wire names; they live only
  in the domain tables and are documented in `docs/research/30-command-surface.md`.
- Result: 855 entries (728 bundle-derived + 124 domain additions + 5 legacy - 2 false positives removed),
  keys camelCased, values snake_case wire spelling, sorted by key.
- Other T05–T30 workers add commands inside their own `shared/src/domain/<domain>.ts` tables; when their
  branches merge, re-run the same merge check (domain snake_case names missing from `COMMANDS`) to keep this
  table complete.

## Probe scripts

`render_test_ws.js` boots a static server on 8766, injects an onboarding-complete localStorage state and
redirects to `/?ws_port=<port>&ws_token=<token>` read from `~/.copilot/run/ws.port|ws.token`.
`render_test_ws_proxy.js` inserts a `ws` proxy on 8767 between the bundle and the real backend; it
confirms the browser client opens a single WebSocket and exchanges flat JSON frames (no subprotocol,
no binary frames).
