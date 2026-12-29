# tests

Fast, self-contained verification for the reconstructed Copilot desktop app.

## Run

- `npm test` — runs all vitest suites matched by `vitest.config.ts` (`tests/**/*.test.ts`, `backend/test/**/*.test.ts`, `shared/**/*.test.ts`).
- `npx vitest run tests/protocol.test.ts tests/compare-visual.test.ts` — the suites owned by this subsystem (pure protocol helpers and visual-comparison helpers, no backend/frontend server needed).
- `npx vitest run tests/dev-fakes.test.ts tests/llm-stream.test.ts tests/github-client.test.ts` — fake GitHub/LLM servers, backend LLM streaming client, and GitHub REST client (ephemeral local HTTP ports, ~3s total).
- `node scripts/smoke-backend.mjs` — end-to-end WebSocket smoke test: starts `backend/src/index.ts` on a random port with a temp SQLite DB, verifies no-token/wrong-token rejection (close 4401 + `unauthorized` frame), valid-token connection, malformed-frame `bad_request`, unknown-command `unknown_command`, and probes registered commands found in `backend/src/commands/*.ts` (plus a few known candidates). Prints `PASSED n/n checks` and exits 0/1. If `backend/src/commands` is empty it prints `SKIP` for the command probe and still validates the transport.
- `node scripts/verify-backend.mjs [--json] [--keep-temp] [--timeout ms]` — starts `scripts/dev-fakes.mjs` in-process plus the real backend (random port, temp DB, temp git workspace) and verifies auth (PAT + device flow), GitHub repos/pulls/issues/notifications, model provider configuration against the fake LLM, streaming chat with tool calls (OpenAI + Anthropic), session message persistence, and workspace file/terminal/tool operations over WebSocket. Unregistered commands are reported as `UNIMPLEMENTED` without failing the run; full details in `docs/VERIFICATION.md`.
- `node scripts/dev-fakes.mjs [--help] [--github-port n] [--llm-port n]` — standalone fake GitHub REST/OAuth (default 4545) and OpenAI/Anthropic compatible LLM (default 4546, OpenAI baseUrl `/v1`) servers for manual or external verification.
- `node scripts/compare-visual.mjs [route=/] [--original-url=...] [--new-url=...] [--out=dir] [--wait=ms]` — screenshots the original bundle and the rebuilt app for the same route via `scripts/screenshot.mjs`, then reports PNG dimensions/pixel difference (pure JS PNG decoder, no third-party dependency) and DOM text/class overlap. Outputs PNG/HTML pairs and `<slug>-report.json` under `artifacts/visual` by default and exits 1 if either side could not be captured.

## Suites

| File | Covers |
|---|---|
| `protocol.test.ts` | `shared/src/protocol.ts`: constants (`DEFAULT_WS_PORT`, `DEFAULT_WS_TOKEN`, `WS_ERROR_CODES`, storage/query keys), `isFailure`, error classes |
| `compare-visual.test.ts` | `scripts/compare-visual.mjs`: PNG dimension parsing/decoding, `comparePixels`, `compareDom`, `parseArgs` |
| `dev-fakes.test.ts` | `scripts/dev-fakes.mjs`: fake GitHub auth/401, repos/PRs/issues/commits/branches/contents/notifications/search/mutations, OAuth device flow, `/api/v3` prefix; fake LLM `/v1/models`, OpenAI SSE streaming + tool_call once, Anthropic SSE streaming + tool_use partial JSON, non-stream JSON |
| `llm-stream.test.ts` | `backend/src/llm`: `streamChat` / `fetchProviderModels` / `testProviderConnection` against the fake LLM (OpenAI + Anthropic, tool rounds, JSON fallback, unreachable provider); `shared/src/domain/llm.ts` id/mask/baseUrl helpers |
| `github-client.test.ts` | `backend/src/github/client.ts`: `getGithubClient` with `GITHUB_API_BASE_URL` override, auth errors, 404 mapping, POST mutations |

Note: vitest 2 (Vite 6) cannot resolve `node:sqlite` on Node 24, so suites touching backend modules stub `../backend/src/db` with `vi.mock`; real SQLite paths are covered by `scripts/verify-backend.mjs` and `backend/test/**`.

Keep `tests/*.ts`, `scripts/*.mjs` and `vitest.config.ts` LF. A worktree checked out with `core.autocrlf=true` gives CRLF files and vite-node fails with `SyntaxError: Invalid or unexpected token` when a test imports a `.mjs` script.

See `docs/research/37-testing.md`, `docs/subsystems/37-testing.md` and `docs/VERIFICATION.md` for the source analysis, design and verification results.
