# Subsystem 52 — Round 3 Visual QA & Screenshot Evidence

Owner: w3-visual-qa (R3-18)
Scope: `docs/research/52-visual-qa-round3.md`, `docs/subsystems/52-visual-qa-round3.md`, `docs/qa/round3/**`.
No source code under `frontend/`, `backend/`, `shared/` is owned or modified by this subsystem.

## Purpose

Audit the round-3 UI changes against the user's screenshot reports (#6 hardcoded OAuth Client ID in settings,
#9 pull requests heading overlapping a leading icon, #10 invisible composer `New session` menu) and the round-3
requirements: login gate with redirect to a standalone `/sign-in`, OAuth settings without a hardcoded client ID,
`/pulls` title layout without overlap, visible `New session` workspace menu, and `Open folder` using the native
folder picker. Deliver an executable QA checklist, real screenshots from the current master build, and an honest
list of passing points and gaps.

## Artifacts

| Path | Content |
|---|---|
| `docs/research/52-visual-qa-round3.md` | Capture environment, screenshot inventory with observations, per-requirement checklist (steps / expected / screenshot), comparison with user screenshots #6/#9/#10, closed/remaining gaps |
| `docs/qa/round3/README.md` | Screenshot index and capture commands |
| `docs/qa/round3/*.png` | 1600×1000 Edge headless captures (auth gate, sign-in, OAuth settings, pulls header, new-session menu, native picker result) |
| `docs/qa/round3/capture-round3.mjs` | CDP driver (Node 24 global WebSocket, `node:sqlite`, no extra deps): unauth/auth phases, fake account seeding, `pick_local_folder` frame interception, DOM geometry/style measurements, console error collection |
| `docs/qa/round3/report.json` | Raw DOM measurements of the configured-OAuth run |
| `docs/qa/round3/report-unconfigured.json` | Raw DOM measurements of the not-configured OAuth run |

## Capture procedure

1. Backend on `7802` with a temporary `DB_PATH` and placeholder `GITHUB_OAUTH_CLIENT_ID/SECRET` (never real credentials).
2. Vite dev server on `5181` (`BACKEND_PORT=7802`), avoiding the regular `5173`/`7801` pair.
3. `node docs/qa/round3/capture-round3.mjs http://localhost:5181 docs/qa/round3 --db=<tmp>/qa.db --marker=qa-placeholder-client-id --qa-folder=<qaFolder> --phase=all`.
4. Repeat the auth phase without `GITHUB_OAUTH_*` env into a temp directory and copy `settings-github-oauth.png` as
   `settings-github-oauth-unconfigured.png`.

## Results summary (origin/master 56c35e7)

- Pass: unauthenticated `/`, `/new`, `/settings` redirect to `/sign-in`; `/sign-in` is a standalone bare page with no
  sidebar/settings nav and no client ID; signed-in `/sign-in` returns to `/`; `/onboarding` stays reachable signed out.
- Pass: Settings → GitHub shows `Configured by the app` / `Not configured` with no client ID in text or inputs; the
  optional custom OAuth App override is collapsed and starts empty.
- Pass: `/pulls` header has no icon overlapping the title (`overlaps=[]`), only the right-side Create button icon exists.
- Pass: clicking `New session` on `/new` shows the workspace picker popover (white, opaque, topmost); clicking
  `Open folder` sends `pick_local_folder` and opens the returned folder as a workspace.
- Zero console errors / exceptions across both capture runs.
- Gaps: the `/new` `New session` trigger opens the `WorkspacePicker` popover rather than the modal
  `WorkspacePickerDialog` (dialog is only wired on the composer fallback path); real native Windows dialog, real
  GitHub OAuth sign-in and PR data were not exercised in headless QA.

See `docs/research/52-visual-qa-round3.md` §6 for the complete gap list and §4 for the screenshot-by-screenshot verdicts.
