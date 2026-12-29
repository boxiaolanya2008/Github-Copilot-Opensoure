# shared

Shared TypeScript contracts imported by both `frontend/` and `backend/` via the `@shared` alias.

| Path | Role |
|---|---|
| `src/protocol.ts` | Flat WS protocol constants, frames and error classes (`WsCommandError`, `WsTimeoutError`, `WsTransportUnavailableError`). |
| `src/commands.ts` | Command name constants. |
| `src/domain/*.ts` | Domain types, defaults and RPC command/event names per subsystem (accounts, sessions, workspaces, pulls, work items, providers, etc.). |
| `src/index.ts` | Barrel exports. |

Run `npm run typecheck -w shared`. See `docs/SPEC.md` §2 for the wire protocol.
