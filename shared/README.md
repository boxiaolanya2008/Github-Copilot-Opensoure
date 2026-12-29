# shared

Shared TypeScript contracts used by both `frontend` and `backend` (`@copilot-rebuild/shared`).

- `src/protocol.ts` — WebSocket constants (`DEFAULT_WS_PORT`, `DEFAULT_WS_TOKEN`, `RPC_TIMEOUT_MS`,
  reconnect delays, storage/query keys), flat envelope types (`CommandRequest`, `CommandSuccess`,
  `CommandFailure`, `ServerEvent`), error classes (`WsCommandError`, `WsTimeoutError`,
  `WsTransportUnavailableError`) and `isFailure`.
- `src/commands.ts` — `COMMANDS` table of camelCase keys to snake_case wire command names, derived from the
  original bundle call sites plus reconstruction domain commands.
- `src/domain/**` — per-domain command/event constants and record types (accounts, sessions, workspaces, ...).
- `src/mock/**` — shared mock helpers.

Wire protocol details and verification live in `docs/research/04-transport.md` and
`docs/subsystems/04-transport.md`.
