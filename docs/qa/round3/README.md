# docs/qa/round3 — Round 3 visual QA captures

Screenshots, the CDP capture script and raw DOM reports for R3-18. The checklist, expected results, verdicts for
user screenshots #6/#9/#10 and remaining gaps live in `docs/research/52-visual-qa-round3.md`; the subsystem entry is
`docs/subsystems/52-visual-qa-round3.md`.

All PNGs are 1600×1000 Edge headless captures from the master (`56c35e7`) build served by Vite on port 5181 with a
QA backend on port 7802 (temporary DB, placeholder `GITHUB_OAUTH_CLIENT_ID/SECRET`).

## Screenshots

| File | Route / action | Notes |
|---|---|---|
| `unauth-home-redirect.png` | signed out, `/` | Address bar ends at `/sign-in` |
| `unauth-new-redirect.png` | signed out, `/new` | Address bar ends at `/sign-in` |
| `unauth-settings-redirect.png` | signed out, `/settings` | Address bar ends at `/sign-in`, settings modal not mounted |
| `sign-in.png` | signed out, `/sign-in` | Standalone sign-in page: browser OAuth primary CTA, `Other sign-in options` collapsed, no client ID |
| `onboarding-unauth.png` | signed out, `/onboarding` | Onboarding remains accessible; captured with 9000ms wait |
| `sign-in-signed-in-redirect.png` | signed in, `/sign-in` | Redirected to `/` |
| `settings-github-oauth.png` | `/settings` → `GitHub` | `Configured by the app`; placeholder client ID absent from page text and input values |
| `settings-github-oauth-override.png` | same, expanded `Use a custom GitHub OAuth App` | Empty client ID / password inputs |
| `settings-github-oauth-unconfigured.png` | backend without `GITHUB_OAUTH_*` | `Not configured`, `Client ID: not set · Client secret: not set` |
| `pulls.png` | `/pulls` | `Pull requests 0` header, no icon overlapping the title |
| `new-session-menu.png` | `/new`, clicked `New session` | Workspace picker popover visible (`Where to work` / `Open folder` / `Browse folders` / `GitHub repositories`) |
| `open-folder-picked.png` | clicked `Open folder` (pick response intercepted) | `pick_local_folder` sent; folder `r3qa` opened as workspace |

## Reports

| File | Content |
|---|---|
| `report.json` | DOM measurements / checks of the configured-OAuth run |
| `report-unconfigured.json` | DOM measurements / checks of the not-configured-OAuth run |

## Capture commands

```bash
# QA backend (placeholder env only; never real OAuth credentials)
PORT=7802 DB_PATH=C:/Users/<user>/AppData/Local/Temp/r3qa/qa.db \
  GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id GITHUB_OAUTH_CLIENT_SECRET=qa-placeholder-secret \
  npx tsx backend/src/index.ts

# Vite dev server
cd frontend && BACKEND_PORT=7802 npx vite --port 5181 --strictPort

# Full run (signed out -> seeds fake account -> signed in)
node docs/qa/round3/capture-round3.mjs http://localhost:5181 docs/qa/round3 \
  --db=C:/Users/<user>/AppData/Local/Temp/r3qa/qa.db \
  --marker=qa-placeholder-client-id \
  --qa-folder=C:/Users/<user>/AppData/Local/Temp/r3qa --phase=all
```

The script never opens the real Windows folder dialog: `pick_local_folder` WebSocket frames are intercepted and
answered with the `--qa-folder` path. The real dialog appearance is therefore not captured (see research §6).
