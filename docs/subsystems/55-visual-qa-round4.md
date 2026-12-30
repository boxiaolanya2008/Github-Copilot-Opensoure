# Subsystem 55 — Round 4 Conversation Visual QA & Screenshot Evidence

Owner: w4-conv-qa (R4-26)
Scope: `docs/research/55-visual-qa-round4.md`, `docs/subsystems/55-visual-qa-round4.md`, `docs/qa/round4/**`.
No source code under `frontend/`, `backend/`, `shared/` is owned or modified by this subsystem.

## Purpose

Audit the round-4 conversation components against the user's requirements: empty-state hint carousel, user/assistant
message bubbles, collapsible thinking process, tool-call cards (read / write / edit / bash / search / mcp / diff / plan
/ approval / question / error), attachment/resource chips, markdown code copy, model-change row, status bar/usage,
file preview and loading row. Deliver an executable QA checklist, real screenshots captured through the real backend
RPCs, and an honest per-component restoration status table with remaining gaps.

## Artifacts

| Path | Content |
|---|---|
| `docs/research/55-visual-qa-round4.md` | Capture environment, screenshot inventory with observations, per-requirement checklist (steps / expected / actual / screenshot), restoration status table, remaining gaps |
| `docs/qa/round4/README.md` | Screenshot index and capture commands |
| `docs/qa/round4/*.png` | 20 Edge headless 1600×1000 captures (conversation timeline, thinking, tool cards, markdown, errors, attachments gap, empty-state carousel, loading row, streaming, file preview, `/new`) |
| `docs/qa/round4/seed-round4.mjs` | Seeds a temporary SQLite DB (fake account, workspace, 3 sessions, 22 message records) and a sample workspace folder under the temp directory |
| `docs/qa/round4/capture-round4.mjs` | CDP driver (Node 24 global WebSocket, no extra deps): conversation, empty, loading (delayed `list_session_messages` frame via `?qaDelay`), streaming, file-preview and `/new` phases plus console error collection |
| `docs/qa/round4/report.json` | Raw DOM measurements / checks and console error logs (all empty) |

## Capture procedure

1. `node docs/qa/round4/seed-round4.mjs "C:/Users/<user>/AppData/Local/Temp/r4qa"` — writes only inside the temp directory.
2. Backend on `7803` with `DB_PATH=<tmp>/r4qa/qa.db` and placeholder `GITHUB_OAUTH_CLIENT_ID/SECRET` (never real credentials).
3. Vite dev server on `5182` (`BACKEND_PORT=7803`), avoiding the regular `5173`/`7801` pair.
4. `node docs/qa/round4/capture-round4.mjs http://localhost:5182 docs/qa/round4`.

## Results summary (feat/r4-26-conv-qa @ 4f1041f)

- Pass: empty-state carousel on `/chats/:id` (Copilot mark + rotating hints, 6s interval, inline-code hint); user and
  assistant bubbles with markdown; thinking row collapsed/expanded and active `Thinking · summary`; bash / read / search
  / write / edit tool cards with labels, expanded arguments/output, running and failed states; model-change row;
  system error row; `Incomplete response`; status line; `Resuming session` loading row; streaming `Thinking` / `Running`
  / `Working`; right-panel file preview (markdown and code with line numbers).
- Partial: mcp / diff / plan / approval / question tools fall back to generic cards (JSON args + text output, no
  dedicated UI); `Thought for Ns` duration is lost through backend message normalization; `/new` has no conversation
  empty-state carousel.
- Missing: message attachment/resource chips; markdown code-block copy button; token usage / cost in status bar and
  Context tab; live reasoning events (frontend has no thought/reasoning event branch and no provider was configured).
- Zero console errors / exceptions across all capture phases.

See `docs/research/55-visual-qa-round4.md` §4 for the restoration table and §5 for the complete gap list.
