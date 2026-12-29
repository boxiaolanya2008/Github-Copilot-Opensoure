# scripts

Developer entry points for the Copilot Desktop reconstruction. Run every script from the repository root;
none of them require a global install beyond the workspace `npm install`.

| Script | Command | Purpose |
|---|---|---|
| `dev.mjs` | `node scripts/dev.mjs` | Starts backend and frontend dev servers together with `[backend]` / `[frontend]` log prefixes. Pass `--backend-only` or `--frontend-only` to start just one side. |
| `smoke-backend.mjs` | `node scripts/smoke-backend.mjs` | End-to-end WebSocket smoke test: spawns the backend on a free port with a temp SQLite file, verifies missing/wrong tokens are rejected with `4401`, then connects with the token and runs `app.bootstrap`, session CRUD, and optional domain commands. Exits `0` on success, `1` on failure. |

## Development servers

The root `package.json` exposes the workspace scripts directly, which is equivalent to `node scripts/dev.mjs` without
log prefixing:

```bash
npm run dev:backend    # tsx watch backend/src/index.ts on WS port 7801 (PORT, WS_TOKEN, DB_PATH env overrides)
npm run dev:frontend   # Vite dev server on http://127.0.0.1:5173, proxies /ws to BACKEND_PORT (default 7801)
```

Run them in two terminals, or run `node scripts/dev.mjs` to start both. The frontend connects to
`ws://127.0.0.1:<BACKEND_PORT>/ws?token=<WS_TOKEN>`; backend defaults are `PORT=7801` and `WS_TOKEN=dev-token`.

## Smoke test environment

`smoke-backend.mjs` accepts these environment overrides:

- `SMOKE_WS_TOKEN` — token used for the spawned backend (default `test-token`).
- `PORT` / `WS_TOKEN` / `DB_PATH` are always overridden by the script with a free port and a temporary database so
  the smoke run never touches `backend/data/app.db`.

Optional command probes (`settings.getAll`, `workspaces.list`, `repos.list`, `notifications.list`, `flags.list`) are
tolerated when not registered yet (`NOT_FOUND` is logged as skip); the script requires `app.bootstrap`, `sessions.list`,
`sessions.create`, `sessions.get`, `sessions.delete` and at least three successful non-bootstrap commands.
