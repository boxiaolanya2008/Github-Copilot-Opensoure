# Research 37 — Verification approach in the extraction tooling

Source directory: `github-app-no-soure/files/` (read-only data). The extraction session left a small set of Node
scripts used to unpack the Copilot desktop executable and drive its extracted web bundle. They are not part of the
product; this note records what they did and which ideas were kept for the reconstruction's test infrastructure.

## Probe scripts observed

| File | Role |
|---|---|
| `scan_assets.js` | Reads `D:\GitHub Copilot\github.exe` in 16 MB chunks with 1 KB overlap, matches path-like strings ending in known extensions (`html/js/css/json/svg/png/woff2/glb/mp4/...`) and records `{st, en, p}` byte offsets. Produced the asset offset table. |
| `unpack_assets.js` | Parses the PE header to map RVA to file offset, walks an array of entry records (`addr/keylen/cap/len`) starting near `0x13eea698`, verifies each entry's pointer fields and decompresses payloads into `github-exe-extracted/`. |
| `assets_list.json` | Output of the scan: JSON array of `{st, en, p}` offsets and paths such as `/index.html` and `/assets/<chunk>.js`. |
| `package.json` | Scratch package with a single dependency: `ws` (`^8.23.4`). |
| `serve_extracted.js` | Static file server for `github-exe-extracted/` with an extension→MIME table (html, js, css, json, svg, png, fonts, glb, mp4, ico); decodes pathname, maps `/` to `/index.html`, guards against path escape (`file.startsWith(ROOT)`), 404 otherwise. |
| `render_test.js` | Runs the static server on port 8765, launches headless Edge (`--headless=new --screenshot=... --virtual-time-budget=10000 --user-data-dir=edge-profile`), logs request count, 404s, screenshot size and `CONSOLE` lines from stderr. |
| `render_test_ws.js` | Same static server on 8766, but injects `/bootstrap.html` which writes `localStorage['copilot-onboarding'] = {"state":{"hasCompletedOnboarding":true},"version":2}` and redirects to `/?ws_port=<port>&ws_token=<token>`. The backend port/token were read from `~/.copilot/run/ws.port` and `ws.token`. Used to render the app with a live backend connection. |
| `render_test_ws_proxy.js` | Adds a `ws` WebSocket proxy on 8767 that bridges browser connections to the real backend at `127.0.0.1:<realPort>?token=<realToken>` with `Origin: http://tauri.localhost`, counting frames in both directions. Used to inspect the real app's WebSocket conversation. |

## Observed backend protocol hints

- The original frontend reads `ws_port` and `ws_token` query parameters (and/or persisted config) to connect to a
  backend WebSocket; onboarding completion was pre-seeded in `localStorage` key `copilot-onboarding` with a versioned
  Zustand-like envelope `{state, version}`.
- The real backend required an `Origin: http://tauri.localhost` header in some paths and exposed a token in
  `~/.copilot/run/ws.token`; the proxy redacted `ws_token=` in console logs.
- The extracted bundle's `index.html` is a SPA entry served with MIME types above; assets are flat under `/assets/`.

## Reuse decisions for this workspace

- Kept: plain `ws` client testing, extension→MIME mapping assumptions for static serving, versioned persist
  envelopes (`{state, version}`) and the onboarding completion flag.
- Replaced: headless Edge screenshot probes and local-path/`~/.copilot/run` dependencies. They are brittle and tied
  to the original binary's runtime state. The reconstruction uses:
  - `scripts/smoke-backend.mjs` — spawns our backend on a free port with `WS_TOKEN=test-token`, verifies the token
    rejection path (`4401`) and auth-frame/query-token handshakes, then runs `app.bootstrap`, session CRUD and
    optional domain commands, tolerating `NOT_FOUND` for commands not yet registered.
  - `tests/smoke.test.ts` — in-process protocol logic and `startServer` integration tests (no child process).
  - `tests/app-bootstrap.test.ts` — pure `createStore` persistence/migration tests and session domain helpers.
- Not reproduced: browser screenshot automation, PE unpacking scripts, and the proxy bridge (no need against our
  own backend, which accepts connections directly with a query token or `auth` frame).
