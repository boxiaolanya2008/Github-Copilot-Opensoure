# backend/src

Server entry (`index.ts`), flat WS transport (`server.ts`, `registry.ts`), SQLite helpers (`db.ts`) and domain engines.

- `commands/` — one module per domain, each exporting `registerCommands(registry, ctx)`; auto-loaded at startup (`commands/README.md`).
- `github/` — REST client, auth and normalization (`github/README.md`).
- `llm/` — OpenAI-compatible / Anthropic streaming client and provider storage (`llm/README.md`).
- `agent/`, `engine/` — tool execution and streaming session engine (`agent/README.md`, `engine/README.md`).
- `workspace/` — filesystem, git and terminal operations (`workspace/README.md`).
