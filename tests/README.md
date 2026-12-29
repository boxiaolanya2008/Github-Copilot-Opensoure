# tests

Fast, self-contained verification for the reconstructed Copilot desktop app.

## Run

- `npm test` — runs all vitest suites matched by `vitest.config.ts` (`tests/**/*.test.ts`, `backend/test/**/*.test.ts`, `shared/**/*.test.ts`).
- `npx vitest run tests/protocol.test.ts tests/compare-visual.test.ts` — the suites owned by this subsystem (pure protocol helpers and visual-comparison helpers, no backend/frontend server needed).
- `node scripts/smoke-backend.mjs` — end-to-end WebSocket smoke test: starts `backend/src/index.ts` on a random port with a temp SQLite DB, verifies no-token/wrong-token rejection (close 4401 + `unauthorized` frame), valid-token connection, malformed-frame `bad_request`, unknown-command `unknown_command`, and probes registered commands found in `backend/src/commands/*.ts` (plus a few known candidates). Prints `PASSED n/n checks` and exits 0/1. If `backend/src/commands` is empty it prints `SKIP` for the command probe and still validates the transport.
- `node scripts/compare-visual.mjs [route=/] [--original-url=...] [--new-url=...] [--out=dir] [--wait=ms]` — screenshots the original bundle and the rebuilt app for the same route via `scripts/screenshot.mjs`, then reports PNG dimensions/pixel difference (pure JS PNG decoder, no third-party dependency) and DOM text/class overlap. Outputs PNG/HTML pairs and `<slug>-report.json` under `artifacts/visual` by default and exits 1 if either side could not be captured.

## Suites

| File | Covers |
|---|---|
| `protocol.test.ts` | `shared/src/protocol.ts`: constants (`DEFAULT_WS_PORT`, `DEFAULT_WS_TOKEN`, `WS_ERROR_CODES`, storage/query keys), `isFailure`, error classes |
| `compare-visual.test.ts` | `scripts/compare-visual.mjs`: PNG dimension parsing/decoding, `comparePixels`, `compareDom`, `parseArgs` |

See `docs/research/37-testing.md` and `docs/subsystems/37-testing.md` for the source analysis and design.
