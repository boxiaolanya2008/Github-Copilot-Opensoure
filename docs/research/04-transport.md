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
| `kQn` | `resolveSocketUrl` | Query/localStorage/env resolution, validation, exact error strings |
| `$` / `Q9` | `sendCommandFrame` / `wsInvoke` transport layer | Sends flat frame or queues while disconnected |
| `T_` | `wsInvoke` | Creates `request_id`, pending entry, timeout, abort, `onRequestId` |
| `E_` | `WsCommandError` | Carries `code` (`error_code`), `publicError` (`public_error`), `data` |
| `HHe` | `handleCommandResult` | Resolves/rejects pending entry from a response frame |
| `nte` (alias `v`) | `WsInvokeTimeoutError` | Exported by this project as `WsTimeoutError` (alias `WsInvokeTimeoutError`) |
| `ite` / `$l` | `WsTransportUnavailableError` | Connection lost / rejected before send |
| `nu` | clear pending invocations | Rejects all pending with `WebSocket connection lost.` |
| `M9` / `P9` | `queue` / `overflowQueue` | Bounded 100-entry queue, overflow kept unbounded |
| `Rt` | `pending` map | `request_id` → pending entry |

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

Storage keys: `copilot:browser-websocket-port`, `copilot:browser-websocket-token`,
`copilot:browser-websocket-url`, plus `copilot:websocket-requester-id` (sessionStorage UUID).

The reconstruction keeps the same keys and messages. Because this is a browser/Vite build with no Tauri
bridge, unresolved configurations fall back to `DEFAULT_WS_PORT` (7801), `DEFAULT_WS_TOKEN` (`dev-token`),
env `VITE_WS_URL`/`VITE_WS_PORT`/`VITE_WS_TOKEN`, or same-origin `/ws` for hosted builds.
`resolveSocketUrl({ requireExplicitParams: true })` throws the original missing-params message.

## Wire protocol (flat envelope)

- Request: `{ "type": "<command>", "request_id": "<uuid>", ...params }`
- Response (this project, SPEC §2): success `{ "request_id": "<uuid>", "data": <any> }`;
  failure `{ "request_id": "<uuid>", "error": "<message>", "error_code": "<code>",
  "public_error"?: <any>, "data": <any|null> }`. The original bundle additionally wraps responses in
  `type: "command_result"`; the client matches on pending `request_id` first, so both shapes work.
- Server event: `{ "type": "<event>", ...payload }` (e.g. `session_event`, `session_resumed`, `server_hello`).
- Token handshake: `?token=` (or `?ws_token=`), path `/` or `/ws`. Missing/wrong token →
  `{ request_id: "auth", error: "Invalid or missing token", error_code: "unauthorized", data: null }`
  then close `4401 unauthorized`.

## Invoke semantics

- Default timeout 30,000 ms (`V3e=3e4` / `VHe=3e4` in bundle); message exactly
  `wsInvoke("<command>") timed out after <ms>ms`.
- `AbortSignal`: already-aborted rejects `DOMException('Aborted', 'AbortError')` without sending;
  abort after send removes the pending entry and rejects the same way.
- `onRequestId(requestId)` fires synchronously before the frame is sent or queued.
- `queueIfDisconnected`: default queues; `false` rejects immediately with
  `WsTransportUnavailableError("WebSocket transport rejected the command.")`.
  Queue cap 100 then overflow buffer; flushed in FIFO order on open.
- Disconnect: all pending invocations reject with `WebSocket connection lost.`, queue is cleared,
  reconnect uses `min(500 · 2^attempt, 5000)` ms (SPEC §2; original used 3000→15000 ms).
- Events are dispatched to `onServerEvent` handlers; handler exceptions are logged and isolated.

## Command extraction

`shared/src/commands.ts` was generated from bundle call sites matching
`$({type:\`...\`})`, `T_({type:\`...\`})`, `mt(\`...\`)`, `Dt(\`...\`)` and object literals with
`type` plus `request_id`/`session_id`/`workspace_id` (excluding known response/event types:
`git_status_result`, `session_composer_fence`, `session_event`, `session_model_queued`,
`session_runtime_bound`, `user_input_request`, `workspace_changes`, `workspace_file_paths_error`).
Cross-checked against redo-30's independent command-surface extraction
(`docs/research/30-command-surface.md`, 546 commands): 148 additional names were merged (98 invoke + 50 send,
including `history_page` and the `get_app_state`/`get_healthcheck`/`get_repository_*`/`get_space_*`/`skill_import`/
`write_binary_file` families). Result: 728 bundle-derived names plus 5 legacy baseline names kept for compatibility
(`assume_workspace_file`, `get_session_history`, `list_sessions`, `list_skills`, `set_session_read_states`),
733 entries total, keys camelCased, values kept in snake_case wire spelling.

## Probe scripts

`render_test_ws.js` boots a static server on 8766, injects an onboarding-complete localStorage state and
redirects to `/?ws_port=<port>&ws_token=<token>` read from `~/.copilot/run/ws.port|ws.token`.
`render_test_ws_proxy.js` inserts a `ws` proxy on 8767 between the bundle and the real backend; it
confirms the browser client opens a single WebSocket and exchanges flat JSON frames (no subprotocol,
no binary frames).
