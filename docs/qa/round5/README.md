# docs/qa/round5 — Round 5 visual QA captures (slash menu, tool cards, composer)

Screenshots, the CDP capture script, the seed script and the raw DOM report for R5-19. The checklist, bundle-sourced
expectations, per-item results and remaining gaps live in `docs/research/58-visual-qa-round5.md`; the subsystem entry
is `docs/subsystems/58-visual-qa-round5.md`.

All PNGs are 1600×1000 Edge headless captures from the `feat/r5-19-visual-qa5` worktree (base `acd8f38`) served by
Vite on port 5183, backed by a QA backend on port 7804 with a temporary seeded SQLite database (no model provider,
placeholder OAuth env only).

## Screenshots

| File | Route / action | Notes |
|---|---|---|
| `slash-menu-new.png` | `/new`, typed `/` | 42 filtered commands; rows compressed to 28px vs 42px content — command names and descriptions overlap (reproduces #11) |
| `slash-menu-filter-mo.png` | `/new`, typed `/mo` | 6 commands; 50px rows, no overlap (menu not height-constrained) |
| `slash-menu-chat.png` | `/chats/sess_r5_tools`, typed `/` | 59 commands; menu 754×916 covering the viewport, 59 overflowing rows and 58 adjacent overlaps (reproduces #11) |
| `tools-collapsed-bottom.png` | `/chats/sess_r5_tools`, scrolled to bottom, collapsed | `View .`, `View .`, `Create index.html +12`; last card bottom y=707 vs composer area top y=873 (no overlap) |
| `tool-view-dot-expanded.png` | expanded first `View .` (`view` tool) | Path `.`, `2 lines`, `README.md` / `src/`, meta; card y=647..831, no overlap |
| `tool-create-expanded.png` | expanded `Create index.html` at bottom without scrolling | Card y=851..1286; composer area y=873..1000 → 127px overlap, 413px behind the notice/composer/status line (reproduces #12) |
| `tool-create-expanded-bottom.png` | same card after manually scrolling to bottom | Card y=272..707, fully visible; 12-line HTML with `+` prefixes and `Output Created index.html` |
| `tool-list-dir-expanded.png` | expanded `list_dir` card, scrolled into view | Rendered as a second `View .` (`view-tool-call`) with the same contents; expanded `Create index.html` below is still covered by the composer |

## Reports

| File | Content |
|---|---|
| `report.json` | DOM measurements / checks per phase (`newSlash`, `chat`) plus console error logs (all empty) |

## Capture commands

```bash
# 1) Seed temp DB + workspace (writes only under <tmp>; never touches backend/data/app.db)
node docs/qa/round5/seed-round5.mjs "C:/Users/<user>/AppData/Local/Temp/r5qa"

# 2) QA backend (placeholder OAuth env only)
PORT=7804 DB_PATH="C:/Users/<user>/AppData/Local/Temp/r5qa/qa.db" \
  GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id GITHUB_OAUTH_CLIENT_SECRET=qa-placeholder-secret \
  npx tsx backend/src/index.ts

# 3) Vite dev server (frontend/ directory, avoids 5173/7801)
cd frontend && BACKEND_PORT=7804 npx vite --port 5183 --strictPort

# 4) Capture (headless Edge via CDP)
node docs/qa/round5/capture-round5.mjs http://localhost:5183 docs/qa/round5
```

`seed-round5.mjs` inserts one fake GitHub account, one workspace (`ws_r5_qa` pointing at `<tmp>/workspace`) and the
session `sess_r5_tools` (6 filler question/answer turns, a thought message, `view { path: "." }`, `list_dir { path: "." }`,
`write { file_path: "index.html", content }`, and a final assistant summary) into the backend's `records` table; the
frontend reads them through the real `get_session_state` / `list_session_messages` RPCs. No frontend or backend source
files are modified.
