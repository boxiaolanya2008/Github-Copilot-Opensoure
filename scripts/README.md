# scripts

Node.js utilities for development, verification and visual comparison. All scripts are plain ESM with no extra dependencies.

| Script | Purpose |
|---|---|
| `dev.mjs` | Starts backend (7801) and frontend (5173) together; `--frontend-only` / `--backend-only` select one. |
| `serve-original.mjs` | Serves the original extracted bundle for visual reference, optionally proxying WebSocket frames to the real local Copilot backend. |
| `screenshot.mjs` | Headless Edge/Chrome screenshot and DOM dump for a URL. |
| `compare-visual.mjs` | Screenshots the original bundle and the rebuilt app for one route and reports PNG pixel/dimension diff plus DOM text/class overlap. |
| `smoke-backend.mjs` | WebSocket transport and command smoke test against a temporary backend instance. |
| `verify-backend.mjs` | End-to-end backend verification using the fake GitHub/LLM servers. |
| `dev-fakes.mjs` | Standalone fake GitHub REST/OAuth and OpenAI/Anthropic compatible LLM servers for offline verification. |

See `tests/README.md` and `docs/subsystems/37-testing.md` for commands and expected output.
