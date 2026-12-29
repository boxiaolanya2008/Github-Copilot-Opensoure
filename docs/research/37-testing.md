# 37 — Testing & verification infrastructure (research)

Source slice (read-only material under `github-app-no-soure/files/`):

| File | Purpose | Key facts |
|---|---|---|
| `render_test.js` | First headless render of the extracted bundle | Node `http` static server on `127.0.0.1:8765` serving `github-exe-extracted/` with MIME table (html/js/css/json/svg/png/jpg/gif/woff2/woff/ttf/glb/mp4); spawns Edge headless `--headless=new --disable-gpu --hide-scrollbars --window-size=1440,900 --screenshot=ui-browser-test.png --virtual-time-budget=10000 --enable-logging=stderr --v=0`; counts requests and 404 URLs; filters browser stderr for `CONSOLE|ERROR|browser-mode|Uncaught`; exits after server close. |
| `render_test_ws.js` | Render against the real Copilot backend | Reads `~/.copilot/run/ws.port` (first line) and `ws.token`; `/bootstrap.html` sets `localStorage['copilot-onboarding'] = {state:{hasCompletedOnboarding:true},version:2}` then `location.replace('/?ws_port=…&ws_token=…')`; static server on `8766`; Edge 1600x1000, virtual time 15000 ms; outputs `ui-ws-test.png`. |
| `render_test_ws_proxy.js` | Render a specific route with a WS proxy | Takes route (default `/new`) and output PNG name; static server `8766` + `WebSocketServer` on `8767`; upstream connects to real backend with header `Origin: http://tauri.localhost`; frames queued while upstream connects; `/bootstrap.html` redirects to `ROUTE?ws_port=8767&ws_token=proxy`; console output redacts `ws_token=…`; logs upstream error and frame counters. |
| `serve_extracted.js` | Minimal static file server for any extracted folder | `node serve_extracted.js <root> [port=8765]`, path traversal guard (`file.startsWith(ROOT)`), MIME table. |
| `scan_assets.js`, `unpack_assets.js` | Extraction pipeline helpers | Scan `github.exe` for brotli-compressed embedded asset paths and unpack them into `github-exe-extracted/`. Not part of app runtime. |

Reference screenshots captured with the scripts above:

| File | Size | Dimensions |
|---|---|---|
| `ui-browser-test.png` | 51,967 bytes | 1440x900 RGB |
| `ui-ws-test.png` | 52,633 bytes | 1600x1000 RGB |
| `ui-ws-chat.png` | 83,437 bytes | 1600x1000 RGB |
| `ui-ws-conversation.png` | 34,270 bytes | 1600x1000 RGB |
| `ui-ws-conversation2.png` | 122,875 bytes | 1600x1000 RGB |

`transcript-images/` holds five SHA-256-named PNGs from the original session transcripts, usable as additional visual references but not tied to a route.

In-repo derived tools (owned by other slices, used here as-is): `scripts/serve-original.mjs` (replacement for `render_test_ws*.js`: serves the bundle on 8766, `/__original-bootstrap.html` onboarding bypass, optional WS proxy on 8767 to the real backend), `scripts/screenshot.mjs` (headless Edge/Chrome screenshot + `--dump-dom`), `scripts/dev.mjs` (starts backend 7801 + frontend 5173).

Observations relevant to verification:

- The original scripts hard-code absolute `C:\Users\31702\...` paths and Edge location; the rebuilt tooling resolves paths relative to the repo and probes Edge/Chrome candidates.
- Original WS verification relied on a live Copilot backend; the reconstruction needs a self-contained smoke test that boots the rebuilt backend on a random port with a temp DB.
- Auth boundary from the original transport: missing/wrong `token` closes with code `4401` and an error frame with `error_code: "unauthorized"`.
- Visual verification needs both a pixel-level diff and a DOM text/class diff, because mirrored CSS can look close while copy or class names regress (and vice versa).
- The source scripts never strip tokens from the URL before logging; `render_test_ws_proxy.js` explicitly redacts `ws_token` in console lines. The rebuilt tools keep tokens out of reports.

## T30 convergence note (2026-12-29)

- `npx vitest run tests` now passes all 5 suites / 49 tests (protocol 9, compare-visual 11, github-client 5, llm-stream 9, dev-fakes 15).
- A git worktree checked out with `core.autocrlf=true` gives CRLF line endings; vite-node then throws `SyntaxError: Invalid or unexpected token` on `.mjs` scripts imported by tests. Keep repo script/test files LF when running vitest in a worktree.
- `tests/README.md` lists the run commands, suites and script entry points; no old hashed CSS names are referenced by tests or scripts.
