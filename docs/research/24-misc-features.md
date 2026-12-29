# 24 — Year in review, product updates, diagnostics & dashboards (research)

Source of truth: `github-app-no-soure/files/github-exe-extracted/assets/` (read-only data). This report records what
was observed in the minified chunks for slice T24 and how it maps to the reconstructed modules.

## Source chunks inspected

| Chunk | Raw bytes | Role |
|---|---:|---|
| `YearInReviewDialog-B4L8nVgT.js` | 427,646 | Year recap dialog: chapters, stat grid, share text/image, empty/error states |
| `YearInReviewSnow-Cp-6J0zf.css` | 996 | Snow overlay keyframes (fall, sway) and layer mask |
| `YearInReviewSnow-BE9_ojK3.js` | 2,681 | Deterministic 20-flake snow overlay with behind/front layers |
| `ProductUpdateSlides-CeqGdesQ.js` | 10,370 | Slide deck shell: Back/Next/Done, artwork/copy transitions, feature counter |
| `useAppFeatureHighlightCampaigns-DGc67UNh.js` | 30,126 | Campaign content for the update slides ("GitHub App'd", "Make Copilot yours", "Auto tiers", "Voice control") |
| `about-dialog-CiWJNGa0.js` | 2,708 | About dialog: version, PR label, license notices link |
| `CopilotHealthcheckDialog-bracL6rd.js` | 1,785 | Health-check prompt dialog (Open health check / Dismiss) |
| `healthCheckReport-CreENWfe.js` | 4,143 | Report text assembly: HEALTHCHECK / APP STATE / REMOTE / SELECTED SESSION / NETWORK / EXPERIMENTS / APP LOGS, 60,000-char cap |
| `healthCheckView-DdKQYo6V.js` | 59,394 | Full health check view: checks, raw data, copy, export, app logs |
| `DiagnosticsSummaryCard-q4KY-_GX.js` | 564 | Reusable `section` + `h3` + `dl` summary card |
| `ProcessDiagnosticsView-C3OVfhbL.js` | 3,851 | Process diagnostics page header actions (copy/save JSON, refresh) |
| `ProcessDiagnosticsPanel-CJXR5D9D.js` | 32,326 | CLI process snapshot, platform cache stats, lifecycle events |
| `PlatformDataDiagnosticsView-DHS5uxDg.js` | 43,542 | Platform data store, auth, mutation queue diagnostics |
| `WebViewDiagnosticsView-BXVaSXn_.js` | 43,148 | WebView memory, DOM, storage, event-loop and long-task diagnostics |
| `webViewDiagnosticsActivity-DlgqV9HW.js` | 2,856 | Subscription/workspace-change counters sampled into diagnostics |
| `webViewDiagnosticsSnapshot-KMzoWPD5.js` | 3,861 | Snapshot sampler (memory, storage, DOM, viewport, store counts) |
| `DevInstanceBanner-CjTB772J.js` | 46,660 | Dev-only floating banner (FPS, React Scan, subscription/channel/process diagnostics) |
| `DashboardViewTab-CsOgsK8M.js` | 7,764 | Dashboard view tabs: rename view, new view, reset to default, reorder views |
| `useDashboardsFlagState-DGBt_lEv.js` | 447 | Dashboard feature flag state hook (`dashboards`, snapshot settling) |

## Observed behavior and data shapes

### Year in review

- Dialog copy: "Your year chapters", "GitHub Copilot app", "IN REVIEW", "Cooking up your recap…", "Your recap couldn't
  load", "Try again", "Your recap isn't ready.", "Your next idea starts the story".
- Chapter names observed: "Your story", "Big ideas" ("You made space for ideas"), "Your regular haunts" /
  "Most-used repositories", "Your lineup" / "Your model lineup", "Your habits", "Your best day" ("Big day energy",
  "You were on a roll"), share sheet ("Copy image", "Share on X", "Share on LinkedIn", "You've been GitHub App'd").
- Summary stats: `sessions`, `days_with_sessions`, `longest_streak`, `repository_count`; labels "Sessions started",
  "Active days", "Longest streak", "Repositories".
- Rankings/observations: `models: [{name, sessions}]`, `repositories: [{name, sessions}]`,
  `busiest_day: {name, sessions}`, `favorite_hour: {value, tied}`, `favorite_weekday: {value, tied}`.
- Favorite-hour copy: tied → "You kept your own hours"; `<5` or `>=21` → "Night owl energy"; `<12` → "Early bird
  energy"; otherwise "You found your rhythm".
- Share text: `I got GitHub App'd! {sessions} session(s) across {days} day(s) in {year}. Get your year in the GitHub
  Copilot app:` + link `https://gh.io/app`; X and LinkedIn URLs built with query params.
- Snow overlay (`YearInReviewSnow`): 20 flakes from an LCG seeded 2026, 1/3 in the front layer with full scale,
  palette `#ff4ac0 #fe4c25 #b870ff #3094ff #0fbf3e #6a7df0 #23ea57 #3c8538`, `IntersectionObserver` + visibility
  gating via `data-started` / `data-running`, CSS animations `fall`/`sway`, reduced-motion aware.

### Product updates

`ProductUpdateSlides` is a generic deck component (back/next/done, artwork + copy cross-fade, feature counter). The
content lives in the campaign module:

| Campaign id | Eyebrow | Title | Description | Action |
|---|---|---|---|---|
| `year-in-review-2026-v1` | GitHub App'd | Your 2026 had range | Look back on your year, revisit your favorite models, and share your results. | Get GitHub App'd |
| `customize-launch-v1` | Make Copilot yours | Make Copilot yours | Add MCP servers, skills, plugins, and canvases for the way you work. | Customize |
| `auto-tiers-launch-v1` | Auto tiers | New Auto tiers | Steer how Auto balances cost and quality for your task, without switching models manually. | Choose a tier |
| `voice-control-intro-v1` | Voice control | Control the app by voice | Hold the shortcut and say a button's name or a command. | Try it |

### Diagnostics & health check

- `healthCheckReport` assembles a plain-text report with `=== SECTION ===` headers, caps at 60,000 chars (older log
  lines replaced with `[... older log lines omitted to stay within the size limit ...]`, report tail replaced with
  `[... report truncated to stay within the size limit ...]`).
- `healthCheckView` surface copy: "Health check", "Checking diagnostics", "Check again", "Copy all", "Save
  diagnostics", "Failed to load diagnostics", "Last successful check:", "Couldn't refresh diagnostics. Showing the
  previous results while checking again.", "Application logs", "Raw data", "Debug build", "Schema version".
- Health areas observed: platform/runtime versions, GitHub auth, SQLite schema version + startup index repair,
  Copilot Runtime / Git / GitHub CLI binaries, file ownership, PATH entries, repository storage (repos root
  writable, path length, Windows long-path risk), selected-session transport/backend/recorded state, remote versions.
- `DiagnosticsSummaryCard`: `section.rounded-medium > h3 + dl` card used for grouped label/value pairs.
- `DevInstanceBanner` and the three diagnostics views (process/platform/webview) are dev-only deep inspectors; their
  layout concepts (snapshot cards, status rows, copy/save JSON, periodic refresh) informed the reconstructed panels.

### Dashboards

- `DashboardViewTab` implements named dashboard views with inline rename ("View name", "New view", "Reset to default",
  "Reorder views") gated by the `dashboards` feature flag (`useDashboardsFlagState` exposes `enabled`,
  `snapshotReceived`, `settling`).

## Mapping to reconstructed workspace

| Source concept | Reconstructed location |
|---|---|
| Year recap dialog + snow | `frontend/src/features/yearInReview/YearInReviewDialog.tsx`, `YearInReviewSnow.tsx` |
| Year recap data | `shared/src/domain/diagnostics.ts` (`YearInReviewStats`) + `backend/src/commands/diagnostics.ts` (`yearInReview.get`) |
| Product update deck | `frontend/src/features/productUpdates/ProductUpdateSlides.tsx` + `PRODUCT_UPDATE_SLIDES` |
| Health check + report | `backend/src/commands/diagnostics.ts` (`diagnostics.health`, `diagnostics.report`) + `frontend/src/pages/HealthPage.tsx` |
| Summary card | `frontend/src/features/diagnostics/DiagnosticsSummaryCard.tsx` |
| Update status | `backend/src/commands/diagnostics.ts` (`updates.check`) + `UpdateStatusCard.tsx` |
| Dashboard views | `frontend/src/pages/DashboardPage.tsx` (`/dashboard`, `/dashboards/:dashboardTabId`) |

## Renamed identifiers

- Source `Nn`, `Pn`, `yn`, `wn`, `An`, `Mn`, `vt`, `yt` → `formatBusiestDay`, `buildShareText`, `buildShareUrl`,
  `pluralizeSessions`, `describeFavoriteHour`, `describeFavoriteWeekday`, `CHAPTER_LABELS`.
- Source `_n`, `un`, `h`, `k`, `S` (snow internals) → `SNOW_PALETTE`, `createRandom`, `buildFlakes`, `SnowFlake`,
  `SnowFlakeMark`, `YearInReviewSnow`.
- Source CSS module hashes (`_snow_a4omp_13`, `_track_a4omp_8`, ...) → `yir-snow`, `yir-snow__track`,
  `yir-snow__flake`, `yir-snow__layer--behind`.
- Source slide code `D`, `j`, `N`, `M`, `P` → `ProductUpdateSlides`, `SlideArtwork`, `pup-*` classes.
- Source report helpers `l`, `u`, `_`, `v`, `y` → `buildDiagnosticsReport`, `buildHealthSnapshot`,
  `readDatabasePath`, `readDatabaseSizeBytes`.

## Gaps and limitations

- The original health check depended on the Tauri host (binaries, PATH, file ownership, schema repair). The
  reconstruction ports these to in-process Node/SQLite checks with the same report structure and wording where it
  applies; Tauri-only probes are not reproduced.
- The original recap generated a client-side share image via SVG serialization and avatar fetch. The reconstruction
  provides the share text/URL and clipboard summary; image generation is not reproduced.
- The original process/platform/webview dev diagnostics views rely on Electron/Tauri internals. Their reusable
  presentation ideas are folded into `features/diagnostics`; dedicated routes for them are out of scope for this
  slice.
- `about-dialog` and `DevInstanceBanner` are noted as partners of this slice; the about dialog/store integration
  belongs to the shell/settings slices and is not implemented here.
