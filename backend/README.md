# backend

Node.js WebSocket command server with SQLite (`node:sqlite` `DatabaseSync`) persistence.

| Path | Role |
|---|---|
| `src/index.ts` | Entry point: reads `PORT`, `WS_TOKEN`, `DB_PATH`, loads every `src/commands/*.ts` module and starts the WS server. |
| `src/server.ts`, `src/registry.ts` | Flat WS envelope transport (`{type, request_id, ...params}` / `{request_id, data}`) and command dispatch. |
| `src/db.ts` | `kv` and `records` SQLite helpers. |
| `src/commands/*.ts` | One module per domain exposing `registerCommands(registry, { db, broadcast })`. |
| `src/github/` | GitHub REST client, stored accounts and repo/PR/issue data access. |
| `src/llm/` | OpenAI-compatible and Anthropic streaming client and model-provider storage. |
| `src/agent/`, `src/engine/` | Streaming session engine and workspace tool execution. |
| `src/workspace/` | Local filesystem, git and terminal operations scoped to a workspace. |
| `test/` | Backend-only vitest suites and smoke scripts. |

Run with `npm run dev -w backend` (tsx watch) or `npm start -w backend`. See `docs/subsystems/29-backend-core.md` and `docs/subsystems/30-command-surface.md`.
