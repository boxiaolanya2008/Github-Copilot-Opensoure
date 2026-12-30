# docs/qa/round4 — Round 4 conversation visual QA captures

Screenshots, the CDP capture script, the seed script and the raw DOM report for R4-26. The checklist, expected
results, per-component restoration table and remaining gaps live in `docs/research/55-visual-qa-round4.md`; the
subsystem entry is `docs/subsystems/55-visual-qa-round4.md`.

All PNGs are 1600×1000 Edge headless captures from the `feat/r4-26-conv-qa` build (base `4f1041f`) served by Vite on
port 5182, backed by a QA backend on port 7803 with a temporary seeded SQLite database (no model provider, placeholder
OAuth env only).

## Screenshots

| File | Route / action | Notes |
|---|---|---|
| `model-change-and-user-bubble.png` | `/chats/sess_r4_demo`, scrolled to top | `Model changed from Claude Sonnet 4.5 to Claude Opus 5.5` system row; right-aligned user bubble with inline code; collapsed thought row |
| `thought-collapsed.png` | same, thought row default state | `aria-expanded=false`, `Thought for 1s`, no reasoning body |
| `thought-expanded.png` | clicked reasoning toggle | `aria-expanded=true`, reasoning body with left border, second line visible |
| `tool-bash-expanded.png` | expanded `Run unit tests` bash card | Header `bash / Completed`, `$ npm test`, `Output` with 42 files / 318 tests |
| `tool-read-expanded.png` | expanded `View index.ts` read card | Argument JSON `{ "path": "backend/src/index.ts" }` + `Output` |
| `tool-generic-mcp-expanded.png` | expanded MCP tool call | Generic `Mcp github search issues` card with argument JSON + output |
| `tool-failed-expanded.png` | failed `Build frontend` bash card | Auto-expanded on failure, `Failed` status, red `error TS2322...` |
| `markdown-code-block.png` | assistant markdown message | `Summary` heading, bold, inline code, link, list, fenced code block; no copy button on the code block |
| `system-error-row.png` | system error row | Red `Rate limit reached for model claude-opus-5-5. Retry in 30s.` |
| `attachments-not-rendered.png` | user message seeded with two attachments | DB record carries `review-notes.pdf` / `screenshot.png`; UI renders text only, no attachment chips |
| `incomplete-response.png` | interrupted assistant message | `Incomplete response` caption under the message |
| `status-bar-and-composer.png` | scrolled to bottom | Composer, `No model provider configured` notice, status line `sess_r4_demo/claude-sonnet-4.5 Interactive` + dot |
| `empty-state-hint-1.png` | `/chats/sess_r4_empty` | Copilot mark + hint `This session is your scratch pad. Try things here.` |
| `empty-state-hint-2.png` | same, 6.5s later | Rotated hint with inline `code` (`Type / to explore session commands.`) |
| `loading-row.png` | `/chats/sess_r4_empty?qaDelay=1` | `Resuming session` spinner while `list_session_messages` is delayed |
| `streaming-thinking-working.png` | `/chats/sess_r4_stream` | Active `Thinking · …`, `Running` tool chip with `…`, `Working` placeholder, stop button |
| `file-preview-markdown.png` | right panel → `Files` → `README.md` | Markdown file preview rendered in the `File preview` section |
| `file-preview-code.png` | right panel → `Files` → `src/app.ts` | Code viewer with line numbers |
| `right-panel-context.png` | right panel → `Context` | Session / Workspace / Model / Environment / Account; no token usage or cost section |
| `new-page.png` | `/new` | Composer-only page; no conversation body and no empty-state carousel |

## Reports

| File | Content |
|---|---|
| `report.json` | DOM measurements / checks per phase plus console error logs (all empty) |

## Capture commands

```bash
# 1) Seed temp DB + workspace (writes only under <tmp>; never touches backend/data/app.db)
node docs/qa/round4/seed-round4.mjs "C:/Users/<user>/AppData/Local/Temp/r4qa"

# 2) QA backend (placeholder OAuth env only)
PORT=7803 DB_PATH="C:/Users/<user>/AppData/Local/Temp/r4qa/qa.db" \
  GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id GITHUB_OAUTH_CLIENT_SECRET=qa-placeholder-secret \
  npx tsx backend/src/index.ts

# 3) Vite dev server (frontend/ directory, avoids 5173/7801)
cd frontend && BACKEND_PORT=7803 npx vite --port 5182 --strictPort

# 4) Capture (headless Edge via CDP)
node docs/qa/round4/capture-round4.mjs http://localhost:5182 docs/qa/round4
```

`seed-round4.mjs` inserts one fake GitHub account, one workspace (`ws_r4_qa` pointing at `<tmp>/workspace`), three
sessions (`sess_r4_demo`, `sess_r4_empty`, `sess_r4_stream`) and 22 message records into the backend's `records`
table; the frontend reads them through the real `get_session_state` / `list_session_messages` RPCs. No frontend or
backend source files are modified. The loading-row capture uses a CDP page-script override that delays outgoing
`list_session_messages` WebSocket frames by 4.5s only when the URL has `?qaDelay`.
