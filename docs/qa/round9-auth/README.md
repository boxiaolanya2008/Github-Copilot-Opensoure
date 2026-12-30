# docs/qa/round9-auth — Round 9 A-domain visual QA (sign-in / device code / model providers / settings sidebar / status bar)

Screenshots, seed/capture scripts and the raw DOM report for R9-A-12. Checklist, expectations, measurements and gaps live
in `docs/research/94-visual-qa.md`; the subsystem entry is `docs/subsystems/94-visual-qa.md`.

Captures are 1600×1000 Edge headless (CDP, `--headless=new`) shots served by Vite on port 5458, backed by a QA backend on
port 7926 with temp SQLite databases under `C:/Users/31702/AppData/Local/Temp/` (`r9auth-fresh`, `r9auth-app`), a local fake
GitHub OAuth server (`scripts/dev-github-fake.mjs`, port 4690) wired through `GITHUB_WEB_BASE_URL` / `GITHUB_API_BASE_URL`,
and an in-script fake model-list endpoint on `127.0.0.1:<providerPort>` (`GET /v1/models`). No real GitHub/OpenAI network
access is used. The main repository's `backend/data/app.db` and `.env` are never touched.

## Screenshots

| File | Route / action | Notes |
|---|---|---|
| `signin-light.png` | `/sign-in`, light prefers-color-scheme, fresh DB (no accounts) | `auth-shell` card 440×324.5 centered (580,337.8)–(1020,662.3), `auth-wave-backdrop`, `auth-octocat-mark`, primary CTA `sign-in-primary-device` "Sign in with device code", `<details data-testid="sign-in-more-options">` collapsed |
| `signin-dark.png` | `/sign-in`, dark prefers-color-scheme | `data-theme-tone=dark`, root bg `rgb(16,17,18)`, card bg `rgb(25,26,28)`; same layout/CTA |
| `device-code.png` | clicked `sign-in-primary-device` | 3-step visual (`device-code-step-1..3`: Copy code ✓ / Open GitHub / Authorize), code `E5DF-1B58` from fake GitHub device flow, stage status "Couldn't copy the code automatically" (headless clipboard denied) + "Opening GitHub.com in your browser…" |
| `settings-sidebar.png` | `/settings` (General tab) | Settings modal with sidebar: 22 rows, every row h-8 (32px), icon 16px in `size-4` slot, icon→label gap 8px, row gaps 2px in group / 8px between groups |
| `model-provider-form.png` | `/settings` → Model providers → Add provider | Add model provider form; Display name input and provider Select trigger side-by-side: top diff 0px, height diff 0px, horizontal gap 16px; description below grid |
| `model-catalog-dialog.png` | Add provider with Base URL `http://127.0.0.1:7936/v1` → Refresh catalog | "Browse catalog" dialog, default 5 of 5 selected, `Search models…`, Select all / Clear all, Cancel / Add selected models |
| `model-catalog-cleared.png` | dialog → Clear all | 0 of 5 selected, Clear all disabled, Select all enabled |
| `model-catalog-search.png` | dialog → search `gpt` | filter shows `gpt-4o`, `gpt-4o-mini`; count stays `0 of 5 selected` |
| `status-bar-context.png` | `/chats/sess_r9_status` → click `status-context-ring` | ConversationStatusBar `Idle gpt-4o Interactive`; popover "Context 0% 200K" (320×65.7) |
| `status-bar-model-menu.png` | click `conversation-status-model-button` | menu lists `gpt-4o QA Provider` (✓) and `gpt-4o-mini QA Provider` |
| `status-bar-model-selected.png` | select `gpt-4o-mini` in the menu | label switches `gpt-4o` → `gpt-4o-mini`, menu closes |

## Reports

| File | Content |
|---|---|
| `report.json` | `checks.signin` (light/dark DOM + CTA/testid + device-code state) and `checks.app` (sidebar rows, form field rect diffs, catalog dialog flow, status bar ring/popover/model menu/selection), `consoleErrors` per phase (all empty) |

## Scripts

| File | Purpose |
|---|---|
| `seed-round9-auth.mjs <qaDir> [--fresh]` | Creates temp SQLite DB + workspace (`1t-code`, `README.md`, `src/app.ts`) and one session `sess_r9_status`. Without `--fresh` also inserts a default GitHub account `acct_r9_qa` (needed for `/settings` and `/chats`). `--fresh` leaves accounts empty for the zero-account `/sign-in` capture. |
| `capture-round9-auth.mjs <baseUrl> <outDir> [backendPort=7926] [phase=all|signin|app] [providerPort=7931]` | Edge headless CDP capture. `signin` expects the fresh DB backend; `app` expects the account-seeded backend. The script starts its own fake model-list HTTP server on `providerPort`. `report.json` is merged across phases. |

## Capture commands

```bash
# 0) Worktree scripts live in the QA worktree; servers run in the main repo checkout (which has node_modules).
QA_WT="D:/31702/github-copilot-opensoure-feat-r9a-12-visual-qa"
REPO="D:/31702/github-copilot-opensoure"
TMP="C:/Users/31702/AppData/Local/Temp"

# 1) Fake GitHub OAuth/device server (test-only credentials, offline)
cd "$REPO" && node scripts/dev-github-fake.mjs --port 4690 --quiet &

# 2) Vite dev server backed by backend port 7926
cd "$REPO/frontend" && BACKEND_PORT=7926 npx vite --port 5458 --strictPort &

# 3) Phase signin: fresh DB (no accounts)
node "$QA_WT/docs/qa/round9-auth/seed-round9-auth.mjs" "$TMP/r9auth-fresh" --fresh
cd "$REPO" && PORT=7926 DB_PATH="$TMP/r9auth-fresh/qa.db" \
  GITHUB_OAUTH_CLIENT_ID=test-client GITHUB_OAUTH_CLIENT_SECRET=test-secret \
  GITHUB_WEB_BASE_URL=http://127.0.0.1:4690 GITHUB_API_BASE_URL=http://127.0.0.1:4690 \
  COPILOT_HOME="$TMP/r9auth-fresh/home" npx tsx backend/src/index.ts &
node "$QA_WT/docs/qa/round9-auth/capture-round9-auth.mjs" http://localhost:5458 "$QA_WT/docs/qa/round9-auth" 7926 signin 7931
# stop backend on 7926 before phase app

# 4) Phase app: account-seeded DB (settings, model providers, status bar)
node "$QA_WT/docs/qa/round9-auth/seed-round9-auth.mjs" "$TMP/r9auth-app"
cd "$REPO" && PORT=7926 DB_PATH="$TMP/r9auth-app/qa.db" \
  GITHUB_OAUTH_CLIENT_ID=test-client GITHUB_OAUTH_CLIENT_SECRET=test-secret \
  GITHUB_WEB_BASE_URL=http://127.0.0.1:4690 GITHUB_API_BASE_URL=http://127.0.0.1:4690 \
  COPILOT_HOME="$TMP/r9auth-app/home" npx tsx backend/src/index.ts &
node "$QA_WT/docs/qa/round9-auth/capture-round9-auth.mjs" http://localhost:5458 "$QA_WT/docs/qa/round9-auth" 7926 app 7931
```

On Windows, stop background node processes by PID (`netstat -ano | grep :7926`, `taskkill //PID <pid> //F`); stopping only
the shell wrapper leaves the node child bound to the port. A stale process on `providerPort` makes the capture exit with
`EADDRINUSE`.
