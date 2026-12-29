# S24 — Year in review, product updates, diagnostics & dashboards

Slice T24 (`worker-24`). Shared domain types, backend RPC commands, and frontend features for the yearly recap,
product update slides, health check / diagnostics report, update status, and dashboard views.

## Files

| Layer | Path | Purpose |
|---|---|---|
| Shared | `shared/src/domain/diagnostics.ts` | Contracts, constants, `PRODUCT_UPDATE_SLIDES`, `DASHBOARD_TABS` |
| Backend | `backend/src/commands/diagnostics.ts` | Registers `diagnostics.health`, `diagnostics.report`, `updates.check`, `yearInReview.get`, `productUpdates.list` |
| Frontend | `frontend/src/features/diagnostics/` | `useRpcQuery`, `DiagnosticsSummaryCard`, `HealthComponentsGrid`, `HealthChecksList`, `DiagnosticsReportPanel`, `UpdateStatusCard`, CSS |
| Frontend | `frontend/src/features/yearInReview/` | `YearInReviewDialog`, `YearInReviewView`, `YearInReviewSnow`, CSS |
| Frontend | `frontend/src/features/productUpdates/` | `ProductUpdateSlides`, CSS |
| Frontend | `frontend/src/pages/HealthPage.tsx` | `/health` health check page |
| Frontend | `frontend/src/pages/DashboardPage.tsx` | `/dashboard`, `/dashboards/:dashboardTabId` |
| Docs | `docs/research/24-misc-features.md` | Source research report |

## Backend RPC contract

All commands are registered in `backend/src/commands/diagnostics.ts` via `registerCommands(registry, deps)` where
`deps.db` is a `node:sqlite` `DatabaseSync`.

### `diagnostics.health`

Result `HealthSnapshot`:

```ts
{
  status: 'ok' | 'degraded',
  version: string,
  uptimeSec: number,
  generatedAt: string,
  components: { id, name, status: 'ok'|'degraded'|'error'|'disabled', detail, latencyMs? }[],
  checks: { id, label, status: 'pass'|'warn'|'fail', detail, hint? }[]
}
```

Components: SQLite database (`PRAGMA quick_check`), WebSocket RPC server, event bus, workspace storage directory,
accounts. Checks: Node runtime, database integrity, schema tables, database storage, GitHub account. Status is
`degraded` when any component is degraded/error or any check is warn/fail.

### `diagnostics.report`

Result `DiagnosticsReport`:

```ts
{
  generatedAt, version, uptimeSec,
  health: HealthSnapshot,
  sections: { id: 'health'|'runtime'|'database', title, content }[],
  text: string,        // "=== TITLE ===\n<content>" sections joined by blank lines
  truncated: boolean   // true when text exceeded 60,000 chars
}
```

### `updates.check`

Params: none. Result `UpdateCheckResult`:

```ts
{ currentVersion, latestVersion, available, checkedAt, releaseUrl, notes: string[] }
```

`currentVersion` is `APP_VERSION` (`0.1.0`). `latestVersion` defaults to `APP_VERSION` and can be overridden with
`APP_LATEST_VERSION`; `available` is true when the latest version is newer.

### `yearInReview.get`

Params: `{ year?: number }` (integer 2000–2100, otherwise the current year). Result `YearInReviewStats`:

```ts
{
  year, sessions, daysWithSessions, longestStreak, repositoryCount,
  pullRequestCount, mergedPullRequestCount, issueCount, commitCount, messageCount,
  sessionsByMonth: { month: 1..12, count }[],   // always 12 entries
  repositories: { name, sessions }[],          // top 5 by sessions
  models: { name, sessions }[],                // top 5 by sessions
  busiestDay: { date, sessions } | null,
  favoriteHour: { hour, tied } | null,
  favoriteWeekday: { weekday, tied } | null,
  generatedAt
}
```

Counts are scoped by `substr(created_at, 1, 4) = year` on the corresponding table. `commitCount` uses a `commits`
table when present, otherwise counts `events` whose `name` starts with `commit`. Every query tolerates missing tables
and returns zero/empty values instead of failing.

### `productUpdates.list`

Params: none. Result: `ProductUpdateSlide[]` (4 entries, `PRODUCT_UPDATE_SLIDES` in shared).

## Frontend

### `features/diagnostics`

- `useRpcQuery(method, params?, enabled?)` — loading/refresh/error state built on `invoke`; ignores stale responses
  and clears the error when a new request starts.
- `DiagnosticsSummaryCard` / `DiagnosticsSummaryRow` — grouped label/value card reconstructed from
  `DiagnosticsSummaryCard-*.js`.
- `HealthComponentsGrid` — component status cards with badges and latency.
- `HealthChecksList` — pass/warn/fail check list with hints.
- `DiagnosticsReportPanel` — loads, copies, and downloads the plain-text report.
- `UpdateStatusCard` — installed vs latest version, availability badge, release notes, release link.

### `features/yearInReview`

- `YearInReviewDialog({ open, onOpenChange, year? })` — modal with chapter sidebar ("Your story", "Big ideas",
  "Your regular haunts", "Your lineup", "Your habits", "Share your recap"), Back/Next/Done footer, keyboard
  Left/Right/Escape, snow overlay, share summary/X/LinkedIn, loading ("Cooking up your recap…"), error with retry,
  and empty state with a New session link.
- `YearInReviewView({ year?, onOpenRecap?, className? })` — inline recap dashboard section: stat tiles, 12-month bar
  chart, top repositories/models, busiest day / favorite hour / favorite weekday; manages its own dialog unless
  `onOpenRecap` is supplied.
- `YearInReviewSnow` — deterministic 20-flake two-layer snow with reduced-motion and visibility gating.

### `features/productUpdates`

- `ProductUpdateSlides({ open, onOpenChange, slides?, onComplete? })` — full-screen deck with prev/next/done,
  dot navigation, per-slide artwork, keyboard navigation, primary action navigating to the slide route, loading,
  error, and empty ("You're all caught up") states.

### Pages

- `HealthPage` (`/health`) — tabs: Overview (snapshot summary, components, checks), Diagnostics report, Updates.
  "Check again" refreshes all three queries; a warning banner keeps previous results visible when a refresh fails.
- `DashboardPage` (`/dashboard`, `/dashboards/:dashboardTabId`) — tabs `overview`, `recap`, `health`
  (`DASHBOARD_TABS`); invalid tab ids redirect to `/dashboards/overview`. Overview shows stat cards, monthly chart,
  top repositories/models, and health summary; recap embeds `YearInReviewView`; health embeds component/check panels
  and update status; "What's new" opens `ProductUpdateSlides`.

## Verification

```bash
cd shared && ../../github-copilot-opensoure/node_modules/.bin/tsc --noEmit
cd backend && ../node_modules/.bin/tsc --noEmit
cd frontend && ../node_modules/.bin/tsc --noEmit
```

RPC smoke test (in-memory SQLite + seeded rows) confirmed: `diagnostics.health` returns `status: 'ok'` with 5
components/5 checks, `diagnostics.report` produces 3 sections, `updates.check` returns versions/notes,
`yearInReview.get` aggregates sessions/days/streak/repo/PR rankings, and `productUpdates.list` returns 4 slides.
