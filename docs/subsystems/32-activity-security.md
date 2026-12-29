# 32 — Activity, Security, Pulse Subsystem

Frontend-only subsystem (no backend commands of its own). All three pages work both at the global routes (`/activity`, `/security`, `/pulse`) and under repository routes (`/:owner/:repo/security`, `/:owner/:repo/pulse`) by reading optional `owner` / `repo` params via `useParams`.

## File map

| Path | Responsibility |
| --- | --- |
| `frontend/src/features/activity/types.ts` | `ActivityKind`, `ActivityFilter`, `ActivityEntry`, `ActivityDayGroup`, kind metadata (labels, glyphs) |
| `frontend/src/features/activity/activityData.ts` | Aggregates `sessions.list`, `pulls.list`, `issues.list`, `repos.commits` via `invoke` with per-source fault tolerance; deterministic demo feed when no live entries exist; `groupActivityByDay` |
| `frontend/src/features/activity/ActivityTicker.tsx` | Horizontal auto-scrolling recent activity strip (pauses on hover/focus, respects `prefers-reduced-motion`, self-loads when `entries` is omitted) |
| `frontend/src/features/activity/ActivityTimeline.tsx` | Day-grouped timeline with type glyphs, tone badges, actor, and relative time; `ActivityFilterTabs` (All / Sessions / Pull requests / Issues / Commits with counts) |
| `frontend/src/features/activity/ActivityPageView.tsx` | Page shell: loading skeletons, error + retry, sample-data notice, empty state |
| `frontend/src/features/security/types.ts` | `SecuritySourceId`, `SecuritySeverity`, `SecurityAlertState`, source definitions, severity metadata |
| `frontend/src/features/security/securityData.ts` | Deterministic demo alerts (14 seeded across Dependabot, code scanning, secret scanning), localStorage-persisted source toggles, filtering/sorting helpers |
| `frontend/src/features/security/SecuritySourceCard.tsx` | Per-source status card with enable/disable switch and open-alert severity pills |
| `frontend/src/features/security/SecurityAlertList.tsx` | Alert rows with severity badge, location/package/secret metadata, dismiss/reopen actions, empty state |
| `frontend/src/features/security/SecurityPageView.tsx` | Overview cards, clickable severity summary, source tabs, severity/state selects, search, source toggle persistence |
| `frontend/src/features/pulse/types.ts` | `PulsePeriod`, `PulseSummary`, `PulseStats`, contributor/merged-pull shapes, period options |
| `frontend/src/features/pulse/pulseData.ts` | Aggregates `pulls.list`, `issues.list`, `repos.commits` into a 7/30-day window; seeded demo summary fallback; contributor grouping |
| `frontend/src/features/pulse/PulseOverview.tsx` | Stat cards (merged PRs, opened issues, closed issues, commits, contributors), contributor bar chart, recently merged list, loading skeletons |
| `frontend/src/features/pulse/PulsePageView.tsx` | Period switcher (Weekly/Monthly), range label, refresh, sample/partial-data notices |
| `frontend/src/pages/ActivityPage.tsx` | Route `/activity` wrapper |
| `frontend/src/pages/SecurityPage.tsx` | Routes `/security`, `/:owner/:repo/security` wrapper |
| `frontend/src/pages/PulsePage.tsx` | Routes `/pulse`, `/:owner/:repo/pulse` wrapper |

Each feature folder also carries its own `README.md`.

## Data contracts

All live data is read through `@/lib/transport` `invoke` with defensive shape normalization (`{ items | pulls | pullRequests | results | commits | sessions }` or bare arrays), because command modules are implemented by other workers.

### Activity (`loadActivityFeed(scope)`)

Calls in parallel and tolerates individual failures:

- `sessions.list` → session entries (`updatedAt` fallback `createdAt`)
- `pulls.list({ repo? })` → merged / closed / opened pull request entries
- `issues.list({ repo? })` → opened / closed issue entries
- `repos.commits({ owner?, name?, limit: 30 })` → commit entries from first line of message and short sha

Result: `{ entries sorted desc by timestamp, source: 'live' | 'demo', failedSources: ActivityKind[] }`. When no live entries are collected, the demo feed (14 entries across 7 days) is returned with `source: 'demo'`; the page shows a notice listing failed sources.

### Security (`createDemoSecurityAlerts(repo)`, `filterAlerts`)

No backend command exists in the contract; alerts are generated deterministically with ages relative to `Date.now()`. Source toggles are stored under `localStorage['copilot-rebuild.security.sources']`. Filters: source tab, severity select, state select (`open` default / dismissed / fixed / all), free-text search. Dismissing/reopening updates session state and the open counts; disabled sources are excluded from open counts, severity summary, and the list.

### Pulse (`loadPulseSummary(scope, period)`)

Calls `pulls.list`, `issues.list`, `repos.commits` in parallel (repo-scoped params when `owner`/`repo` are present). Aggregates within the last 7 (`week`) or 30 (`month`) days:

- merged pull requests (merged timestamp in window) and up to 5 most recent
- opened pull requests (created in window)
- opened issues (created in window) and closed issues (closed timestamp in window)
- commits in window, grouped into contributors sorted by commit count (top 8)

If total activity in the window is zero (or all calls fail), a seeded demo summary for the period/repo is returned with `source: 'demo'`; partial failures show a partial-data notice.

## Styling

CSS lives beside each feature (`activity.css`, `security.css`, `pulse.css`), scoped under `.activity-*`, `.security-*`, `.pulse-*` prefixes and built only from the shared tokens in `frontend/src/styles/tokens.css` plus a few shared `ui-*` utility classes from `components.css`. Dark/light themes follow the `[data-theme]` variables.

## Verification

- `npx tsc --noEmit -p frontend` — no errors in the activity/security/pulse feature folders or the three page wrappers (other files in the workspace were still being built by peer workers during this run).
- No git operations were run and no backend/other-worker files were modified.
