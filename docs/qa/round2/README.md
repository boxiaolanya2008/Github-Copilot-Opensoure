# docs/qa/round2 — Round 2 visual QA captures

Screenshots and an interactive CDP capture script for R2-27. The checklist, expected results and the list
of remaining gaps live in `docs/research/47-visual-qa-round2.md`; the subsystem entry is
`docs/subsystems/47-visual-qa-round2.md`.

All PNGs are 1600×1000 Edge headless captures from `http://localhost:5173` (repo `master` dev server).

## Route captures (`node scripts/screenshot.mjs <url> <out.png> "" <waitMs>`)

| File | Route | Notes |
|---|---|---|
| `home.png` | `/` | Home with composer, provider hint, Get started card |
| `new.png` | `/new` | New session page |
| `chat.png` | `/chats/sess_001` | Conversation detail with composer |
| `settings.png` | `/settings` | Settings dialog first paint |
| `sign-in.png` | `/sign-in` | Currently renders NotFoundPage |
| `onboarding.png` | `/onboarding` | Captured with 9000ms wait (6000ms stops mid-fade) |
| `get-started.png` | `/get-started` | Standalone Get started checklist |
| `cloud-projects.png` | `/cloud-projects` | Not connected empty state |
| `takeoff.png` | `/takeoff` | Not connected empty state |
| `dreaming.png` | `/dreaming/demo/account/run1` | Not connected empty state |
| `software-factories.png` | `/software-factories` | Not connected empty state |

## Interactive captures (`node docs/qa/round2/capture-interactive.mjs http://localhost:5173 docs/qa/round2`)

| File | Action |
|---|---|
| `composer-model-menu.png` | `/new`, click `Model` button |
| `composer-mode-menu.png` | `/new`, click `Mode` button |
| `composer-add-menu.png` | `/new`, click `+` (`Add context & more`) |
| `composer-workspace-menu.png` | `/new`, click workspace picker |
| `settings-general-scrolled.png` | `/settings`, scroll the content pane to the bottom |
| `settings-model-providers.png` | `/settings`, open `Model providers` tab |
