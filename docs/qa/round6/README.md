# docs/qa/round6 — Round 6 visual QA captures (tool cards, workspace grouping, composer controls, mode, context, SSE)

Screenshots, the CDP capture script, the seed script and the raw DOM report for R6-18. The checklist, bundle-sourced
expectations, per-item results and remaining gaps live in `docs/research/64-visual-qa-round6.md`; the subsystem entry is
`docs/subsystems/64-visual-qa-round6.md`.

All PNGs are 1600×1000 Edge headless captures served by Vite on port 5449, backed by a QA backend on port 7916 with a
temporary seeded SQLite database (`C:/Users/31702/AppData/Local/Temp/r6qa/qa.db`, placeholder OAuth env only, no model
provider). The branch was rebased onto `origin/master` at `3999643` (after the round-6 merges R6-01..R6-16, R6-20) before
capturing, so the captures show the merged round-6 code.

## Screenshots

| File | Route / action | Notes |
|---|---|---|
| `chat-cards-collapsed.png` | `/chats/sess_r6_cards` | Collapsed tool list: `Create index.html +12`, `Edit app.ts -2 +3`, `Delete old.ts`, `Bash npm test -- --run`, `List dir path: .`; sidebar groups `1t-code` / `chinese-ghapp`; chat composer has no footer (only status line `sess_r6_cards/claude-sonnet-4.5 Interactive`) |
| `sidebar-workspaces.png` | sidebar `chinese-ghapp` group expanded | Sessions nested under both workspace folders; per-group `New session in <workspace>` buttons |
| `new-from-sidebar-workspace.png` | clicked `New session in chinese-ghapp` | URL becomes `/new?workspace=ws_r6_ghapp` but the composer workspace trigger still reads `New session` (query param ignored) |
| `tool-create-expanded.png` | expanded `Create index.html` | Clean diff panel only (`index.html`, 12 `+` rows, copy button); no `Show input`, no JSON, no meta |
| `tool-edit-expanded.png` | expanded `Edit app.ts` | Clean diff panel only: 2 removed (`bg-diffBlob-delLine`), 3 added (`bg-diffBlob-addLine`) |
| `tool-bash-expanded.png` | expanded `Bash` | `$ npm test -- --run` + output + original `tool-call-meta` (`Started … Output 46 B`) |
| `tool-list-dir-expanded.png` | expanded `List dir` | `List dir path: .` + directory listing (`README.md`, `src/`, `index.html`) + `Output 26 B`; no raw `{ "path": "." }` JSON |
| `new-composer-footer.png` | `/new` | Footer: `New session` workspace picker, `No models configured`, `Interactive` mode; no context indicator |
| `new-workspace-menu.png` | `/new`, workspace picker opened | `Where to work` → `Recent workspaces` (`1t-code`, `chinese-ghapp` with paths + per-row `New session`), `Workspace folders` (`Open folder`, `Browse folders...`), `Clone repository`, `Create new workspace` |
| `new-mode-menu.png` | `/new`, mode menu opened | `Interactive` (Step-by-step collaboration), `Plan` (Plan first, execute when ready), `Autopilot` (End-to-end execution without interruption) |
| `new-mode-autopilot.png` | `/new`, picked Autopilot | Trigger reads `Autopilot`; input label changes to `Delegate a task or paste a URL. Use / for commands, & sessions, # issues…` |
| `new-workspace-selected.png` | `/new`, picked `1t-code` | Trigger changes to `Workspace: 1t-code` |
| `new-workspace-new-session-action.png` | `/new`, clicked per-row `New session` on `chinese-ghapp` | Trigger changes to `Workspace: chinese-ghapp` (workspace selected for the next session; session is created on send) |

## Reports

| File | Content |
|---|---|
| `report.json` | DOM measurements / checks per phase (`chat`, `newComposer`), SSE probe (`sse`), observed SSE network requests (`networkSse`), console errors (all empty) |

## Capture commands

```bash
# 1) Seed temp DB + workspaces (writes only under <tmp>; never touches backend/data/app.db)
node docs/qa/round6/seed-round6.mjs "C:/Users/<user>/AppData/Local/Temp/r6qa"

# 2) QA backend (placeholder OAuth env only; random port)
PORT=7916 DB_PATH="C:/Users/<user>/AppData/Local/Temp/r6qa/qa.db" \
  GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id GITHUB_OAUTH_CLIENT_SECRET=qa-placeholder-secret \
  npx tsx backend/src/index.ts

# 3) Vite dev server (frontend/ directory, random non-5173 port)
cd frontend && BACKEND_PORT=7916 npx vite --port 5449 --strictPort

# 4) Capture (headless Edge via CDP; third argument is the backend port for the SSE probe)
node docs/qa/round6/capture-round6.mjs http://localhost:5449 docs/qa/round6 7916
```

`seed-round6.mjs` inserts one fake GitHub account, two workspaces (`ws_r6_ghapp` → `<tmp>/chinese-ghapp`, `ws_r6_1t` →
`<tmp>/1t-code`) and four sessions (`sess_r6_cards` with create/edit/delete/bash/list_dir tool messages, plus three plain
sessions split across both workspaces) into the backend's `records` table; the frontend reads them through the real
`list_general_chat_sessions` / `list_session_messages` / `get_session_state` RPCs. No frontend or backend source files
are modified by this QA slice.
