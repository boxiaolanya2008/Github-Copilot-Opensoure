# 29 — Backend Core & Persistence Research

Scope: T29 backend core (bootstrap, SQLite persistence, seed data, command registry, event bus, app-level RPC).
Source material: `github-app-no-soure/files/github-exe-extracted/assets/` and helper scripts under
`github-app-no-soure/files/` (treated as read-only data).

## Source slices examined

| Asset | Size | Role in the original app |
|---|---|---|
| `wsInvoke-CTJjqfni.js` | 295 B | Public re-export surface of the WebSocket RPC client: `WsCommandError`, `WsInvokeTimeoutError`, `WsTransportUnavailableError`, `clearPendingWsInvokes`, `handleCommandResult`, `wsInvoke`. |
| `useWebSocketTransport-B_zITPWP.js` | ~4.0 MB | Transport core. Builds the backend WebSocket URL, tracks pending invokes with per-request timeouts, correlates responses by request id, handles reconnect and command dispatch (`type: <command>`). |
| `tauri-compat-SrNRcmqA.js` / `tauri-compat-C4PMOC9T.js` | 22 KB / 1.9 KB | Desktop bridge (`invokeTauri`). Used for window management, dialogs, external URLs, exit coordination and `get_websocket_info`. Only relevant to the backend in that desktop mode fetches WS port/token through a native command. |
| `platform-Bp24yqDh.js` | 654 B | Browser/platform detection (`macos` / `windows` / `linux`, modifier-key helper). No backend logic. |
| `stores-core-B9-ANKEp.js` | 55 KB | Core stores (React bundled inside). Backend-relevant part: browser-preview WebSocket discovery keys (`copilot:browser-websocket-port`, `copilot:browser-websocket-token`, `copilot:browser-websocket-url`, `ws_url`, `copilot:browser-preview-explicit-opt-in`) and onboarding storage key (`copilot_onboarding`). |
| `launch-CI2b2JVZ.js` | 803 KB | Agent chat transcript/session launch logic (`AgentChat`, `AgentTranscript`, `chatFacts`, `startTransition`…). Frontend side of session streaming; no persistence code. |
| `build-BuMhxpZu.js` | 685 KB | Bundled third-party library code (d3/mermaid build helpers). Not application logic. |
| `build-ViWw4BrB.js` | 3.2 KB | Vega expression parser helpers. Not application logic. |
| `dist-BEqrxC_j.js` | small | Generic vendored utility chunk (no backend symbols). |
| `dist-js-ChllxLYi.js` | small | Tauri plugin `opener` API: `openPath`, `openUrl`, `revealItemInDir`. |
| `dist-js-CyB9lS0F.js` | small | Tauri plugin `dialog` API: `ask`, `open`, `save`. |
| `files/serve_extracted.js`, `render_test_ws.js`, `render_test_ws_proxy.js` | small | Extraction/verification helpers. They show how a frontend instance is pointed at a local WS backend: `?ws_port=PORT&ws_token=TOKEN`. |

## Startup parameter semantics discovered

1. **Port/token come from two places.**
   - Inside the desktop shell, the renderer calls `invokeTauri('get_websocket_info')`, which returns
     `{ port, token, renderer_token }`; the client then connects to
     `ws://127.0.0.1:<port>?token=<token>&renderer_token=<renderer_token>`.
   - Outside Tauri (browser preview / tests), the URL query string supplies `ws_port` and `ws_token`.
     The error string in the transport explicitly points at `~/.copilot/run/ws.port` and
     `~/.copilot/run/ws.token` as the files where those values are published.
   - Fallbacks are also persisted in `sessionStorage`/`localStorage` under
     `copilot:browser-websocket-port` and `copilot:browser-websocket-token`; a full URL can be supplied via
     `ws_url` + `ws_token` (the `ws_url` path requires `ws_token` in the same query).
   - Port validation in the original client: integer in `1..65535`, otherwise
     `Invalid WebSocket port: <value>`.
2. **Reconstruction mapping.** The rebuilt backend reads `PORT` (default `7801` from
   `DEFAULT_WS_PORT`), `WS_TOKEN` (default `dev-token`) and `DB_PATH` (default `backend/data/app.db`).
   `index.ts` validates `PORT` and logs a warning when falling back. The rebuilt transport (worker-04)
   accepts `/ws?token=` and `/ws?ws_token=`, so the same `ws_port`/`ws_token` query convention works when
   serving the built frontend with overrides.
3. **Command naming.** In the minified client, RPC commands are snake_case `type` strings
   (`get_websocket_info`, `abort_session`, `account_start_login`, `app_extension_open_canvas`, `artifact_list`, …),
   and session events use dotted names (`user.message`, `assistant.message`, `session.idle`, `session.error`,
   `session.shutdown`). The reconstruction redesigns these into namespaced dotted RPC methods
   (`sessions.list`, `pulls.create`, `workflows.runNow`, …) as required by AGENTS.md rule 6, while keeping
   the wire envelope (`{ kind: 'req'|'res'|'event', ... }`) defined in `shared/src/protocol.ts`.

## Persistence findings

- The original desktop app only exposes browser-visible storage keys (onboarding, preview transport). No
  SQLite schema is shipped in the web bundle; durable state lives behind the native WebSocket backend.
- The reconstruction therefore defines its own normalized SQLite schema for the product domains (accounts,
  repositories, sessions/messages, workspaces/terminals, pull requests/checks/comments, issues/work items/
  inbox, spaces/canvases, extensions, workflows/runs, cloud projects, notifications, flags, telemetry events)
  and keeps the original WebSocket JSON protocol as the only client boundary.
- `render_test_ws.js` / `render_test_ws_proxy.js` demonstrate that the extracted bundle can run against any
  local WS backend that speaks the same protocol, which is why the rebuilt backend keeps the same startup
  contract (port + token, loopback binding, token-gated handshake).

## Reconstruction decisions

- **SQLite with graceful degradation.** `node:sqlite` (`DatabaseSync`) is loaded at runtime through
  `createRequire` instead of a static import; if the builtin is unavailable the process falls back to an
  in-memory database implementing the same `exec` / `prepare` subset. This keeps the backend bootable on
  Node builds without SQLite while remaining type-compatible with command modules typed against
  `DatabaseSync`.
- **Versioned migrations.** A `meta` key/value table records `schema_version`, each applied migration
  (`migration.<version>`) and the active storage engine. Migrations run inside a transaction.
- **Seed policy.** `seed.ts` fills the base entity tables with deterministic IDs and `INSERT OR IGNORE`, so
  restarting against an existing database never duplicates rows. Feature slices (pull requests, issues,
  notifications, extensions, cloud projects, spaces) own their richer demo rows including companion tables;
  their modules seed when their table is empty, and the base seed avoids pre-empting them.
- **Command registry.** Each `backend/src/commands/*.ts` exports `registerCommands(registry, deps)` and is
  loaded dynamically in sorted order. The registry wraps handler failures into `RpcError` and supports an
  optional per-method parameter validation hook.
- **Health endpoint.** The WS server (`backend/src/server.ts`, owned by T04) owns the listening socket, so
  `index.ts` does not add a second HTTP listener on the same port. Health is exposed over RPC as
  `app.health` (and `app.info`, `app.ping`).
