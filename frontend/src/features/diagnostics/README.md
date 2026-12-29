# Diagnostics feature

Shared building blocks for the `/health` page and the dashboard health tab, plus the generic RPC query hook used by
the year-in-review and product-update features.

## Modules

- `useRpcQuery.ts` — `useRpcQuery<T>(method, params?, enabled?)`: returns `{ data, loading, refreshing, error, refresh }`
  over `@/lib/transport` `invoke`. Ignores stale responses and clears `error` when a new request starts.
- `DiagnosticsSummaryCard.tsx` — `DiagnosticsSummaryCard` (title + description + `<dl>`) and `DiagnosticsSummaryRow`.
- `HealthComponentsGrid.tsx` — renders `HealthComponentState[]` as status cards with badges and latency.
- `HealthChecksList.tsx` — renders `HealthCheckResult[]` with pass/warn/fail badges and hints.
- `DiagnosticsReportPanel.tsx` — shows the plain-text `DiagnosticsReport`, with copy and download actions,
  loading skeletons, and an error state.
- `UpdateStatusCard.tsx` — shows installed/latest version, availability badge, pending update button, and release notes.
- `diagnostics.css` — health page and diagnostics component styles.
- `dashboard.css` — dashboard page styles (`DashboardPage`).

## Data sources

| Hook call | Backend command |
|---|---|
| `useRpcQuery('diagnostics.health')` | `diagnostics.health` |
| `useRpcQuery('diagnostics.report')` | `diagnostics.report` |
| `useRpcQuery('updates.check')` | `updates.check` |

Contracts live in `shared/src/domain/diagnostics.ts`; handlers live in `backend/src/commands/diagnostics.ts`.
