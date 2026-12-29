# Security feature

Security views view with real GitHub security alert data.

- `SecurityView.tsx` — `Security` header, repository scope picker (unless under `/:owner/:repo/security`), `Security views`
  tab row (`All`, `@me`, `Code scanning`, `Dependabot`, `Secret scanning`), `New view`, tab option menus (`Rename`,
  `Duplicate` with inline rename of `${name} (copy)`, `Reset to default` for modified presets, `Reorder views`, `Delete`)
  and delete dialog.
- `SecurityOverviewBar.tsx` — account/owner-wide summary strip backed by `security_overview` (repository count, alert
  counts by severity and source, per-repository breakdown), shown when no single repository is selected.
- `SecurityAlertsWidget.tsx` — security alerts widget backed by `security_alerts`: `Source` / `Severity` filters,
  alert rows, loading / error (`Retry`) / signed-out prompt / empty states.
- `securityData.ts` — `security_alerts` and `security_overview` loaders and response parsers; no demo fallback.
- `types.ts` — view presets, alert types, filter/sort helpers.
- `ReorderViewsDialog.tsx` (up/down reorder, `At least two ... are required to reorder`, `aria-live` move announcements), `FilterSelect.tsx`, `SecurityIcons.tsx` — shared UI primitives used by security and pulse.
- Page: `frontend/src/pages/SecurityPage.tsx` (`/security` with `?owner=&repo=`; nested `/:owner/:repo/security`).
