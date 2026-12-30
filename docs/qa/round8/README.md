# docs/qa/round8 — Round 8 visual QA captures (tool groups, connector line, tool cards, streaming diff, SSE)

Screenshots, the CDP capture script, the seed script and the raw DOM report for R8-15. The checklist, bundle-sourced
expectations, per-item results and remaining gaps live in `docs/research/85-visual-qa-round8.md`; the subsystem entry is
`docs/subsystems/85-visual-qa-round8.md`.

All PNGs are 1600×1000 Edge headless captures served by Vite on port 5458, backed by a QA backend on port 7926 with a
temporary seeded SQLite database (`C:/Users/31702/AppData/Local/Temp/r8qa/qa.db`, placeholder OAuth env only, no model
provider). Captures were taken on master `8cfa6b5` (round-8 branches R8-01..R8-20 and the R8-21 fixes merged).

## Screenshots

| File | Route / action | Notes |
|---|---|---|
| `groups-collapsed.png` | `/chats/sess_r8_groups` | Collapsed groups: `List dir: workspace root and 4 other tool calls +12`, `Edit app.ts and 2 other tool calls +3 -2`; `Thought for 1s` (seed 20 s, backend drops timing) |
| `group-expanded.png` | expanded first group | Panel with left connector line (`border-l border-muted`, 1px solid `rgba(0,0,0,0.13)`); 5 child cards (`List dir path: .`, `View app.ts`, `Run the test suite npm test -- --run`, `List workspace files Get-ChildItem -Recurse`, `Create index.html +12`) |
| `tool-bash-expanded.png` | expanded `Run the test suite` (`bash`) | `$ npm test -- --run` + colored output + copy icon + `Started Dec 31, 2026 · 3:11 AM  Output 46 B`; no Duration |
| `tool-powershell-expanded.png` | expanded `List workspace files` (`powershell`) | PowerShell table output + copy icon + `Started … Output 227 B`; same `bash-tool-call` card |
| `tool-view-expanded.png` | expanded `View app.ts` | `src/app.ts` header, line numbers 1–5, syntax-colored code, copy icon, `Started 2026年12月31日 3:11:24  Output 85 B` (Chinese locale, no Duration) |
| `tool-create-expanded.png` | expanded `Create index.html` | 12 green rows (`bg-diffBlob-addLine`, `text-diffBlob-addSign`, `bg-diffBlob-additionNum`), line-number gutter 1–12, HTML syntax colors, meta `Started … / Lines 12 / Output 179 B`; no copy button |
| `streaming-frame-0.png` | `/chats/sess_r8_streaming` initial mid-stream frame | Running group header `Create index.html and 1 other tool call +7` (collapsed), `Thinking · …`, streaming assistant text, Stop button |
| `streaming-frame-0-expanded.png` | clicked the streaming group header | Expanded running `Create index.html …` card with 7 green diff rows (line numbers 1–7, syntax colors, meta `Lines 7 Output 116 B`); bash `Install dependencies npm install · 30s` |
| `streaming-frame-1.png` | after simulated frames (`tool.arguments_delta` 8→11→12 lines, bash partial output, assistant delta) | 12 green diff rows, line numbers 1–12, meta `Lines 12 Output 179 B`, bash `· 1m`, assistant text `… now — streaming smoothly.` with streaming cursor |

## Reports

| File | Content |
|---|---|
| `report.json` | DOM measurements per phase (`groups`, `streaming`), per-frame results (`diffAddLines` 8→11→12, store peek, simulated event kinds), SSE probes (`sse` for backend/frontend `/events` & `/sse`), observed SSE network requests (`networkSse`), console errors (empty) |

## Capture commands

```bash
# 1) Seed temp DB + workspace (writes only under <tmp>; never touches backend/data/app.db)
node docs/qa/round8/seed-round8.mjs "C:/Users/<user>/AppData/Local/Temp/r8qa"

# 2) QA backend (placeholder OAuth env only; random port)
PORT=7926 DB_PATH="C:/Users/<user>/AppData/Local/Temp/r8qa/qa.db" \
  GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id GITHUB_OAUTH_CLIENT_SECRET=qa-placeholder-secret \
  npx tsx backend/src/index.ts

# 3) Vite dev server (frontend/ directory, random non-5173 port)
cd frontend && BACKEND_PORT=7926 npx vite --port 5458 --strictPort

# 4) Capture (headless Edge via CDP; third argument is the backend port for SSE probes)
node docs/qa/round8/capture-round8.mjs http://localhost:5458 docs/qa/round8 7926
```

`seed-round8.mjs` inserts one fake GitHub account, one workspace (`ws_r8_1t` → `<tmp>/1t-code`, containing `README.md`
and `src/app.ts`) and two sessions:
- `sess_r8_groups`: user message, thought (20 s), a 5-tool contiguous group (`list_dir .`, `view src/app.ts`, `bash npm test -- --run`, `powershell Get-ChildItem -Recurse`, `write index.html` with 12 lines), assistant text, then a 3-tool group (`edit src/app.ts`, `view README.md`, `list_dir src`) and final assistant text.
- `sess_r8_streaming`: `status: 'working'` + `isRunning: true` session with a streaming thought, a running `write index.html` holding only the first 7 lines, a running `bash npm install` with partial output, and a streaming assistant message.

The frontend reads them through the real `list_general_chat_sessions` / `list_session_messages` / `get_session_state` RPCs;
the capture script simulates later streaming frames through `sessionActions.applyChatEventToSession` (resolving the store
module URL the app actually loaded, so HMR query strings do not create a second store instance) and records whether the
DOM changed. No frontend or backend source files are modified by this QA slice.
