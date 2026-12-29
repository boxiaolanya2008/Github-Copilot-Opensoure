# security

Security overview for `/security` and `/:owner/:repo/security`: Dependabot, code scanning, and secret scanning status cards with enable switches, severity summary, alert list with severity badges, source/severity/state/search filters, and dismiss/reopen actions.

- `index.ts` exports `SecurityPageView`, `SecuritySourceCard`, `SecurityAlertList`, `createDemoSecurityAlerts`, `filterAlerts`, and types.
- Alerts are deterministic local demo data (no `security.*` backend command exists); source switches persist in `localStorage['copilot-rebuild.security.sources']`.
- Styling: `security.css` (uses shared tokens only).
