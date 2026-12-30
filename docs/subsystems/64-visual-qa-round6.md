# Subsystem 64 — Round 6 Visual QA (Tool Cards, Workspace Grouping, Composer Controls, Mode, Context, SSE)

Owner: w6-visual-qa (R6-18)
Scope: `docs/research/64-visual-qa-round6.md`, `docs/subsystems/64-visual-qa-round6.md`, `docs/qa/round6/**`.
No source code under `frontend/`, `backend/`, `shared/` is owned or modified by this subsystem.

## Purpose

Verify the round-6 user-reported issues against the merged round-6 code (branch rebased onto `origin/master` @ `3999643`):
screenshot #13 (tool cards showing raw JSON/arguments), #14 (sidebar Sessions grouped by workspace, new session in a
specific workspace), #15 (switching mode during a conversation, where context usage can be viewed), plus the new SSE
requirement. Each checklist item records steps, bundle-sourced expectations, a headless Edge capture, DOM/network
measurements, and an honest pass/fail/gap verdict.

## Artifacts

| Path | Content |
|---|---|
| `docs/research/64-visual-qa-round6.md` | Bundle evidence, capture environment, QA checklist QA-1..QA-7 with results, unreachable items, prioritized gap list |
| `docs/subsystems/64-visual-qa-round6.md` | This registry entry |
| `docs/qa/round6/README.md` | Screenshot index, report index and reproduction commands |
| `docs/qa/round6/seed-round6.mjs` | Seeds a temporary SQLite DB (fake account, workspaces `chinese-ghapp` / `1t-code`, sessions `sess_r6_cards` + 3 plain sessions) and sample workspace folders under the temp dir |
| `docs/qa/round6/capture-round6.mjs` | CDP driver (Node 24 global WebSocket): tool-card expand/measure, sidebar grouping + new-session-in-workspace, `/new` workspace picker / mode menu, context RPC probe, SSE HTTP probe, CDP Network capture of `/events`, console error collection |
| `docs/qa/round6/report.json` | Raw DOM measurements, SSE probe results, observed SSE network requests, console error logs |
| `docs/qa/round6/*.png` | 13 Edge headless 1600×1000 captures |

## Capture procedure

1. `node docs/qa/round6/seed-round6.mjs "C:/Users/<user>/AppData/Local/Temp/r6qa"` — writes only inside the temp dir.
2. Backend on a random port (`PORT=7916`) with `DB_PATH=<tmp>/r6qa/qa.db` and placeholder `GITHUB_OAUTH_CLIENT_ID/SECRET`.
3. Vite dev server on a random non-5173 port (`BACKEND_PORT=7916 npx vite --port 5449 --strictPort`).
4. `node docs/qa/round6/capture-round6.mjs http://localhost:5449 docs/qa/round6 7916`.

## Results summary (`feat/r6-18-visual-qa` rebased onto `3999643`)

- Pass — QA-1/QA-2 tool cards: create/edit/delete cards render diff-only bodies (no `Show input`, no raw `arguments`
  JSON, no meta on file cards); `Bash` and `List dir` show clean output with the original `tool-call-meta` only.
- Pass — QA-3 sidebar: Sessions grouped under `1t-code` and `chinese-ghapp` folders with nested session rows and
  `New session in <workspace>` buttons; no context/usage in the sidebar.
- Pass (partial) — QA-4 workspace picker on `/new`: `Where to work`, recent workspaces with paths and per-row
  `New session`, `Workspace folders`, `Open folder`, `Browse folders...`, `Clone repository`, `Create new workspace`;
  selecting a workspace updates the trigger.
- Pass — QA-5 mode menu on `/new` (`Interactive` / `Plan` / `Autopilot`, placeholder follows mode).
- Pass — QA-6 backend `get_session_usage` (used 840 / limit 200000, 0.42%, breakdown, compact threshold).
- Pass — QA-7 backend SSE (`/events`, `/sse` → `200 text/event-stream`, `retry: 3000`, `: connected`; no token → 401).
- Fail (P0) — Composer footer is unreachable in real pages: `ChatDetailPage.tsx` renders `MessageComposer` with
  `showFooter={false}` and keeps mode in local state (no `currentMode` read, no `set_session_mode`); `ComposerFooter`
  and `ComposerContextMenu` are imported by no page, so mode switching during a conversation and context usage UI
  cannot be reached. The chat page also has no workspace switcher.
- Fail (P1) — Sidebar `New session in chinese-ghapp` navigates to `/new?workspace=ws_r6_ghapp`, but the page ignores
  the query param and the workspace trigger remains `New session`.
- Fail (P1) — In Vite dev the frontend opens `GET /events` on the Vite origin; only `/ws` is proxied, so Vite answers
  with `index.html` (`text/html`). `sseClient.ts` only falls back to `127.0.0.1:<port>` when the page port is `5173`.
- Minor (P2) — inconsistent timestamp formats in tool meta; picker `New session` only preselects the workspace.
- Zero console errors across both capture phases.

See `docs/research/64-visual-qa-round6.md` §5 for the prioritized gap table and §4 for unreachable/uncovered items.
