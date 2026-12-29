# Backend Agent Engine

Streaming session engine for the reconstructed Copilot desktop backend. It turns a user prompt into a persisted,
event-streamed turn: user message, tool-call/tool-result messages, and a chunked assistant reply.

## Exports

- `createAgentEngine({ db, broadcast })` returns `{ startRun, cancelRun, isRunning, listModels, dispose }`.
- `EngineDeps` accepts a `node:sqlite` `DatabaseSync` plus a `broadcast(method, params)` callback (the WebSocket
  `EventBus.broadcast` in the running server).
- `composeReplyPlan(userText, context)` (in `replyComposer.ts`) builds the deterministic reply script.
- `MODEL_CATALOG` / `listEngineModels()` / `providerForModel()` (in `models.ts`) provide the demo model list.

## Contract

`startRun(sessionId, userText, options?)`:

- Writes the user message, assistant placeholder/streamed messages and tool messages to `messages`.
- Updates `sessions.status` (`working` while running, then `completed` / `failed` / `interrupted`) and
  `sessions.updated_at` on every transition. `sessions.status` uses the shared `SessionStatus` vocabulary so the
  `sessions.list` / `sessions.get` commands stay consistent.
- Broadcasts `sessions.message` (`{ sessionId, message }`), `sessions.status`
  (`{ sessionId, status: 'running' | 'done' | 'error' | 'cancelled' }`), `sessions.delta`
  (`{ sessionId, messageId, delta }`) and `sessions.updated` (`{ session }`).
- Streams one delta every 80 ms; total run time stays between 1.5 s and 4 s.
- Throws `RpcError` (`NOT_FOUND`, `BAD_REQUEST`, `CONFLICT`) before writing anything on invalid input or a busy session.

`cancelRun(sessionId)` stops timers immediately, keeps partial assistant output, fills an empty placeholder with
`Response cancelled.` (or `已取消回复。`), sets status to `cancelled` and broadcasts it. Returns `false` when the
session has no active run.

`dispose()` clears every pending timer without broadcasting (used on shutdown and in tests).

See `docs/subsystems/30-agent-engine.md` for the full lifecycle and event tables.
