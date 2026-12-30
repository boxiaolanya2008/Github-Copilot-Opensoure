# Subsystem 58 — Round 5 Visual QA (Slash Menu, Tool Cards, Composer Overlap)

Owner: w5-visual-qa5 (R5-19)
Scope: `docs/research/58-visual-qa-round5.md`, `docs/subsystems/58-visual-qa-round5.md`, `docs/qa/round5/**`.
No source code under `frontend/`, `backend/`, `shared/` is owned or modified by this subsystem.

## Purpose

Verify the round-5 visual issues reported by the user: screenshot #11 (`/` command menu rows overlapping) and
screenshot #12 (`View .` / `list_dir` / `Create index.html` tool cards occluded by the bottom composer). Produce an
executable QA checklist with expected behavior sourced from the original bundle, real Edge headless captures driven by
the real backend RPCs, raw DOM measurements, and an honest pass/fail/gap report.

## Artifacts

| Path | Content |
|---|---|
| `docs/research/58-visual-qa-round5.md` | Bundle evidence and expectations, capture environment, screenshot inventory, QA checklist, remaining gaps and reproduction commands |
| `docs/subsystems/58-visual-qa-round5.md` | This registry entry |
| `docs/qa/round5/README.md` | Screenshot index and capture commands |
| `docs/qa/round5/seed-round5.mjs` | Seeds a temporary SQLite DB (fake account, workspace, `sess_r5_tools` with filler turns and `view` / `list_dir` / `write` tool calls) and a sample workspace folder under the temp directory |
| `docs/qa/round5/capture-round5.mjs` | CDP driver (Node 24 global WebSocket, no extra deps): `/new` slash menu, filtered `/mo`, keyboard select, chat slash menu, tool-card expand/measure phases, console error collection |
| `docs/qa/round5/report.json` | Raw DOM measurements / checks and console error logs |
| `docs/qa/round5/*.png` | 8 Edge headless 1600×1000 captures (slash menu on `/new`, filtered `/mo`, chat slash menu, collapsed tool cards at bottom, expanded `View .`, expanded `Create index.html` before/after scrolling, expanded `list_dir` card) |

## Capture procedure

1. `node docs/qa/round5/seed-round5.mjs "C:/Users/<user>/AppData/Local/Temp/r5qa"` — writes only inside the temp directory.
2. Backend on `7804` with `DB_PATH=<tmp>/r5qa/qa.db` and placeholder `GITHUB_OAUTH_CLIENT_ID/SECRET` (never real credentials).
3. Vite dev server on `5183` (`BACKEND_PORT=7804`), avoiding the regular `5173`/`7801` pair.
4. `node docs/qa/round5/capture-round5.mjs http://localhost:5183 docs/qa/round5`.

## Results summary (feat/r5-19-visual-qa5 @ acd8f38)

- Reproduced #11 (fail): with `/` on `/new` (42 items, menu 764×457) and on a chat page (59 items, menu 754×916), all
  option rows are compressed to 28px while their content is 42px tall (22px command + 20px description), producing 41 /
  58 adjacent-row overlaps. With `/mo` (6 items, row height 50px) there is no overlap, which ties the defect to
  height-constrained shrinking inside the menu list. Menu position (fixed, z-index 80, 3–4px above composer) and
  keyboard Enter selection (`/rev` → `/review `) pass.
- Reproduced #12 (fail): collapsed cards at the bottom and an expanded `View .` card do not overlap the composer
  (0px), but expanding `Create index.html` while at the bottom grows the card from y=851 to y=1286 without scrolling
  (scrollTop stays 432); the composer area starts at y=873, so 127px (full overlay height) overlaps and 413px of the
  card sits behind the no-provider notice / composer / status line. Manually scrolling to the bottom makes the card
  fully visible (y=272..707).
- Deviation: `list_dir` renders as a second `view-tool-call` labeled `View .` (via the ReadFileTool alias) instead of the
  original generic `List dir` title or the raw `list_dir` shown in the user screenshot.
- Not covered: Electron shell (absent in this base; no `scripts/desktop.mjs`, no electron dependency), ArrowUp/ArrowDown
  and Escape in the menu, dark theme, narrow viewport, other tool card types.
- Zero console errors / exceptions across both capture phases.

See `docs/research/58-visual-qa-round5.md` §4 for the checklist and §5 for the complete gap list.
