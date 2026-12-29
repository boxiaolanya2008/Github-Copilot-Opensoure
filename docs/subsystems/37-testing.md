# 37 — Testing & verification infrastructure

Owned paths: `tests/**`, `scripts/smoke-*.mjs`, `scripts/compare-visual.mjs`.

## Components

### `scripts/smoke-backend.mjs`

End-to-end WebSocket smoke test for the backend, with no dependency on a running dev server.

- Spawns `node <root>/node_modules/tsx/dist/cli.mjs backend/src/index.ts` with `PORT=0` (random port), a random `WS_TOKEN`, and a fresh `DB_PATH` in an OS temp directory. Reads the listening port from the backend's `ws://127.0.0.1:<port>?token=` log line.
- Checks, in order:
  - no `token` query → connection closed with code `4401`; an error frame with `error_code: "unauthorized"` was received;
  - wrong `token` → closed with `4401`;
  - correct token → connection opens;
  - malformed JSON frame → error frame with `error_code: "bad_request"`;
  - unknown command → error frame with `error_code: "unknown_command"` and an error message (empty `data`);
  - registered commands: regex-discovers `register('name'` / `.registerCommand('name'` names from `backend/src/commands/*.ts` and merges with a candidate list (`app_bootstrap`, `get_bootstrapped_data`, `get_session_read_states`, `list_sessions`, `list_workspaces`, `get_settings`, …). Up to three names that do not return `unknown_command` are verified to return a well-formed success or failure envelope. If no command is registered yet the probe prints `SKIP` and the run still passes the transport checks;
  - follow-up command on the same socket to confirm the connection stays usable after errors.
- Prints `ok - <name>` / `not ok - <name>: <reason>` per check, a final `PASSED n/n checks` or `FAILED n/n checks`, exits 0/1, and always kills the child and removes the temp DB.

Known contract note: `backend/src/server.ts` `buildFailure` uses `'data' in record ? record.data : null`, and `CommandError` declares a `data` field that defaults to `undefined`, so failure frames currently omit `data` after JSON serialization. SPEC asks for `data: null`; the smoke check accepts both `null` and `undefined` until the backend helper is tightened.

### `scripts/compare-visual.mjs`

Side-by-side visual/structural comparison for one route.

- CLI: `node scripts/compare-visual.mjs [route=/] [--route=/path] [--original-url=...] [--new-url=...] [--out=dir] [--wait=ms]`.
- Defaults: original `http://127.0.0.1:8766/__original-bootstrap.html` (served by `scripts/serve-original.mjs`), new `http://127.0.0.1:5173<route>`, output `artifacts/visual`, wait 8000 ms.
- Captures `<slug>-original.png/.html` and `<slug>-rebuilt.png/.html` through `scripts/screenshot.mjs`, writes `<slug>-report.json`, and prints paths so both images can be inspected by hand.
- Pixel comparison: pure JS PNG decoder (8-bit RGB/RGBA/gray, filters 0–4, non-interlaced, `node:zlib` inflate) — reports `sameDimensions`, dimensions, `differentPixels`, `diffRatio`, `meanAbsDiff`. No third-party dependency.
- DOM comparison: strips `<script>/<style>/comments`, tokenizes visible text and `class="…"` tokens, reports Jaccard similarity plus top missing/extra text tokens and classes (original-only entries are what the rebuild lacks).
- Exits 1 if either screenshot could not be produced; still writes the report with error details.
- On Windows Git Bash, a bare `/` argument is rewritten by MSYS into `<msys-root>/`; `normalizeRoute` recovers the app route, and `--route=` avoids the issue entirely.

### `tests/`

| File | What it covers |
|---|---|
| `tests/protocol.test.ts` | `shared/src/protocol.ts` constants and pure helpers: default port/token/timeout, close code 4401, snake_case `WS_ERROR_CODES`, query/storage keys, `isFailure`, `WsCommandError`/`WsTimeoutError`/`WsTransportUnavailableError` |
| `tests/compare-visual.test.ts` | `scripts/compare-visual.mjs` exported pure functions: `pngDimensions`, `decodePng` (synthetic PNG encoder with CRC32 in the test), `comparePixels` (identical, single-pixel diff, size mismatch), `compareDom` (text/class overlap, script/style exclusion), `parseArgs` |
| `tests/README.md` | How to run every suite/script |

Tests intentionally import only `shared/src/protocol.ts` and `scripts/compare-visual.mjs`, both stable and independent of in-progress domain modules. `vitest.config.ts` (root) selects `tests/**/*.test.ts`, `backend/test/**/*.test.ts`, `shared/**/*.test.ts`; `npm test` runs `vitest run`.

## Verification commands

```bash
npx vitest run tests/protocol.test.ts tests/compare-visual.test.ts
node scripts/smoke-backend.mjs
node scripts/compare-visual.mjs /pulls
```

## Scope and limits

- The smoke test discovers commands by source regex; a command registered dynamically or through a non-standard helper would be missed by discovery (the candidate list partly covers this). It does not assert domain-level response payloads — those belong to each domain's own tests.
- `compare-visual.mjs` needs both servers running (`node scripts/serve-original.mjs` and `npm run dev`) and Edge/Chrome installed; it compares a single viewport (1600x1000 from `screenshot.mjs`), so responsive states are not covered.
- DOM text comparison is token-based, not semantic: identical rendering with different whitespace passes; copy changes are detected.

## T30 status (2026-12-29)

- `npx vitest run tests`: 5 files / 49 tests passing (protocol 9, compare-visual 11, github-client 5, llm-stream 9, dev-fakes 15).
- `tests/README.md`, `scripts/README.md`, `tools/README.md`, `backend/test/README.md` document every suite and entry point.
- Worktree caveat: keep `scripts/*.mjs`, `tests/*.ts` and `vitest.config.ts` LF; CRLF checkout makes vite-node fail with `SyntaxError: Invalid or unexpected token`.
