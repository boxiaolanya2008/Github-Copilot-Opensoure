# Security feature

Faithful reconstruction of the original `SecurityView` chunk.

- `SecurityView.tsx` — `Security` header, `Security views` tab row (`All`, `@me`, `Code scanning`, `Dependabot`,
  `Secret scanning`), `New view`, tab option menus (`Rename`, `Duplicate`, `Reorder views`, `Delete`) and delete dialog.
- `SecurityAlertsWidget.tsx` — security alerts widget with `Source` / `Severity` filters, alert rows, empty states,
  error banner and loading states (`Loading security alerts…`).
- `securityData.ts` — `get_space_security_alerts` loader with demo alerts fallback.
- `types.ts` — view presets, alert types, filter/sort helpers.
- `ReorderViewsDialog.tsx`, `FilterSelect.tsx`, `SecurityIcons.tsx` — shared UI primitives used by security and pulse.
- Page: `frontend/src/pages/SecurityPage.tsx` (`/security`, optional `/:owner/:repo` nesting).
