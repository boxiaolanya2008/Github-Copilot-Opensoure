# S37 — Testing & Verification Infrastructure

Owned files: `vitest.config.ts`, `scripts/**`, `tests/**`, `docs/research/37-testing.md`, `docs/subsystems/37-testing.md`.

## Overview

The verification layer proves three things without needing a browser: the shared WebSocket protocol frames are
well-formed, the backend enforces token authentication and dispatches registered RPC commands, and pure frontend
store logic (persistence, hydration, migration) behaves as specified. A standalone smoke script exercises the real
backend process end to end.

## Vitest configuration

`vitest.config.ts` runs every test in the `node` environment (files needing DOM opt in with a per-file
`// @vitest-environment jsdom` comment). Included suites:

- `tests/**/*.test.ts` — cross-cutting smoke and pure-logic tests.
- `backend/test/**/*.test.ts` — backend command and protocol tests added by other slices.
- `shared/**/*.test.ts` — shared domain helper tests added by other slices.

Excluded: `node_modules`, `dist`, `github-app-no-soure`, `rebuilt`. Timeouts are 15 s per test/hook and mocks are
restored automatically between tests. Run with `npm test` (`vitest run`) from the repository root, or target a
single file with `npx vitest run tests/smoke.test.ts`.

## Test suites

| File | What it verifies |
|---|---|
| `tests/smoke.test.ts` | Shared protocol frame constructors/parsers/guards and `toRpcErrorShape`; in-process `startServer` with a `CommandRegistry` + `EventBus`: missing/wrong token rejection (`UNAUTHORIZED` + close `4401`), query-token auth, `auth` frame handshake, request/response dispatch, `NOT_FOUND` for unknown methods, `BAD_REQUEST` for malformed JSON, and broadcast event delivery. |
| `tests/app-bootstrap.test.ts` | Pure `createStore` logic from `frontend/src/lib/store.ts` (merge/replace patches, subscribers, reset, persisted envelope under `copilot-rebuild.` key, hydration, version migration with/without `migrate`, `shallowEqual`) and session domain helpers from `shared/src/domain/sessions.ts` (title normalization/derivation, status priority/validation, default model). |

Both suites avoid importing modules that other slices have not written yet and finish in a few seconds.

## Scripts

| Script | Invocation | Purpose |
|---|---|---|
| `scripts/smoke-backend.mjs` | `node scripts/smoke-backend.mjs` | Spawns `tsx backend/src/index.ts` with a free `PORT`, `WS_TOKEN=test-token` (override with `SMOKE_WS_TOKEN`) and a temporary `DB_PATH`. Verifies: anonymous request returns `UNAUTHORIZED` and closes with `4401`; wrong query token closes with `4401`; `auth` frame handshake works; with token, `app.bootstrap` returns `{ accounts, settings, onboarding }`; `sessions.list/create/get/delete` round-trips; optional commands (`settings.getAll`, `workspaces.list`, `repos.list`, `notifications.list`, `flags.list`) succeed or are skipped only on `NOT_FOUND`; at least three non-bootstrap commands succeed; unknown method returns `NOT_FOUND`. Exit `0` on pass, `1` on failure; backend log tail is printed on failure. |
| `scripts/dev.mjs` | `node scripts/dev.mjs [--backend-only] [--frontend-only]` | Starts `npm run dev:backend` and `npm run dev:frontend` together with `[backend]`/`[frontend]` prefixes and forwards termination signals; shuts both down if one exits. |
| `scripts/README.md` | — | Documents the scripts, root `npm run dev:backend` / `npm run dev:frontend` commands, port/proxy defaults and smoke environment overrides. |

`scripts/smoke-backend.mjs` resolves the local `node_modules/tsx/dist/cli.mjs` and spawns it with the current Node
binary; if that file is missing it falls back to `npx tsx`. On Windows the spawned process tree is terminated with
`taskkill /T /F`; the temporary SQLite files (`*.db`, `-wal`, `-shm`) are removed afterwards.

## Running checks

```bash
npm test                              # full vitest run (fast unit + in-process protocol tests)
npx vitest run tests/smoke.test.ts    # single suite
node scripts/smoke-backend.mjs        # real backend process smoke test
npm run typecheck                     # per-package tsc --noEmit
```

## Source probe lineage

The smoke approach was derived from the extraction-time probe scripts in `github-app-no-soure/files/`
(`render_test.js`, `render_test_ws.js`, `render_test_ws_proxy.js`, `serve_extracted.js`), which served the extracted
bundle over HTTP and drove headless Edge against a Copilot backend WebSocket. Those probes relied on local paths,
an installed Edge binary and the original app's `ws.port`/`ws.token` files; the reconstruction replaces them with a
self-contained WebSocket client test against our own backend. Details are in
[../research/37-testing.md](../research/37-testing.md).
