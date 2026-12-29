# Subsystem 47 — Round 2 Visual QA & Screenshot Evidence

Owner: wx-visual-qa (R2-27)
Scope: `docs/research/47-visual-qa-round2.md`, `docs/subsystems/47-visual-qa-round2.md`, `docs/qa/round2/**`.
No source code under `frontend/`, `backend/`, `shared/` is owned or modified by this subsystem.

## Purpose

Audit the round-2 UI fixes and cloud-facing routes against the user's screenshot reports (#1 composer
bottom row / upward popover, #3 settings dialog scroll, #4 Active model native dropdown) and the routes
`/sign-in`, `/onboarding`, `/get-started`, `/cloud-projects`, `/takeoff`, `/dreaming`, `/software-factories`.
Deliver an executable QA checklist, real screenshots captured from the current master dev server, and an
honest list of fixed points and remaining gaps.

## Artifacts

| Path | Content |
|---|---|
| `docs/research/47-visual-qa-round2.md` | Capture environment, screenshot inventory with observations, per-route executable checklist (route / steps / expected / screenshot), fixed points, remaining gaps |
| `docs/qa/round2/README.md` | Screenshot index and capture commands |
| `docs/qa/round2/*.png` | 1600×1000 Edge headless captures (routes + interactive composer/settings states) |
| `docs/qa/round2/capture-interactive.mjs` | CDP driver (Node 24 global WebSocket, no extra deps) for clicking composer bottom-row buttons, scrolling settings, switching settings tabs and collecting console errors |

## Capture procedure

1. Dev server on `http://localhost:5173` with backend on `127.0.0.1:7801` (`npm run dev` in the repo root).
2. Route captures: `node scripts/screenshot.mjs <url> <out.png> "" <waitMs>` (`/onboarding` needs ≥9000ms).
3. Interactive captures: `node docs/qa/round2/capture-interactive.mjs http://localhost:5173 docs/qa/round2`.

## Results summary (master 1fc4cc8)

- Pass: `/` home, `/new`, `/chats/sess_001`, `/settings` (first paint + scroll to bottom), `/onboarding`
  (with 9000ms wait), `/get-started`, `/cloud-projects`, `/takeoff`, `/dreaming`, `/software-factories`
  (Not connected empty state), zero console errors / exceptions during interactive run.
- Gaps: composer menus always open upward and overlap the input on `/` and `/new`, workspace menu is
  invisible in home state; Active model is still a native `<select>`; `/sign-in` is a 404 route;
  `/onboarding` fades in too slowly for 6000ms captures; settings sidebar bottom item clipped on first paint.

See `docs/research/47-visual-qa-round2.md` §4 for the full gap list with owners-to-be and evidence files.
