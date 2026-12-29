# Pulse feature

Repository Pulse dashboard backed by real GitHub data.

- `PulseDashboard.tsx` — repository header + `Repository dashboards` tab row, `New view`, `Add widget`, view options
  (`Rename`, `Duplicate` → `${name} copy` with inline rename, `Reorder views`, `Delete`), reorder dialog, delete dialog,
  loading / error (`Retry`) / signed-out prompt / `Select a repository` / `No widgets yet` states, and dashboard widget grid.
- `PulseRepositoryHeader.tsx` — repository title and `Code` / `Issues` / `Pull requests` / `Pulse` navigation.
- `PulseWidgets.tsx` — `Issues`, `Pull requests` and `Repository activity` widget cards with empty states.
- `pulseData.ts` — view/widget persistence and `repo_pulse` (period `30d`) loader; maps issues, pull requests,
  commit buckets and reasons from the real GitHub aggregation; no demo fallback.
- `SecurityAlertsWidget` (from `features/security`) backs the `Code scanning` widget via `security_alerts`.
- Page: `frontend/src/pages/PulsePage.tsx` (`/pulse` with `?owner=&repo=`; nested `/:owner/:repo/pulse`).
