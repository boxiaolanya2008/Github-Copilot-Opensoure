# 32 — Activity, Security, Pulse: Source Research

## Source slice

Read-only inputs under `github-app-no-soure/files/github-exe-extracted/assets/`:

| Asset | Size | What it actually is |
| --- | --- | --- |
| `ActivityTicker-gwpex6Wx.js` | 42 KB | Compact activity strip used in work-item / repository surfaces. Contains the ticker enter/exit animation classes (`animate-activity-ticker-enter`, `…-exit`, `…-soft-exit`, `…-fade-enter`) and work-item row helpers (issue/PR status, repo picker). It renders a single-line, auto-marquee item that rotates through recent events. |
| `ActivityTicker-DW8PNh-p.css` | 1.5 KB | Read-state / unread dot styling for list, table, and board rows (shared inbox row styles bundled with the ticker chunk). |
| `SecurityView-vc4MKZ_e.js` | 11.6 KB | Security surface built on the "spaces / views" widget system. Defines alert sources `All`, `@me`, `code-scanning` ("Code scanning"), `dependabot` ("Dependabot"), `secret-scanning` ("Secret scanning"), severity filter (`securityAlertSeverity`), assignee filter (`securityAlertAssignees`), a builtin view named `Security`, widget id prefix `security-alerts` / `security_alerts`, and the loading label `Loading Security…` / empty message `This security view is not available.` |
| `RepositoryPulseRoute-Dr44RH8s.js` | 12.8 KB | Route shell for repository dashboards. The Pulse tab is the built-in view (`id: 'pulse'`, display name `Pulse`); other tabs are user-created dashboard views with rename / duplicate / delete / add-widget menu actions (`Latest view copied. Enter a name for the new view.`, `View duplicated…`, `Delete "${name}" and all its widgets? This cannot be undone.`). It also wires repository dashboard tab navigation (`[role="tab"][aria-selected="true"]`). |
| `RepositoryHeader-HvdQFXY4.js` | — | Repository header navigation lists `Code`, `Pull requests`, `Issues`, and `Pulse` (`pulsePath`) as top-level tabs, plus a dashboard tab switcher when dashboards are enabled. |
| `SpaceView-BQC4dodj.js` | 905 KB | Cross-referenced for the pulse and security data vocabulary: `repository-pulse:`, pulse notes (`PRs opened by local creation day and merged by local merge day, regardless of who merged them.`, `Issues opened by local creation day and currently closed issues by their latest local close day.`), `Current open issues`, `Weekly`, and `get_space_security_alerts`. |
| `DashboardViewTab-CsOgsK8M.js`, `OwnerPage-2ZCw1pyX.js`, `RepositoryBreadcrumbNavigation-D___0dWj.js` | — | Reference only for tab navigation and owner/repository context patterns. |

## Extracted product vocabulary

- Activity kinds: sessions, pull requests, issues, commits; timeline rows carry an actor, a type badge, a repository, and a relative timestamp.
- Security alert sources: **Dependabot**, **Code scanning**, **Secret scanning** — with source-level enable switches, per-severity badges (critical / high / medium / low / note), and filters by source, severity, and state.
- Pulse periods: **Weekly** (7 days) and **Monthly** (30 days); metrics are merged pull requests, opened/closed issues, commits, and contributors; the repository header exposes `Pulse` as a tab.

## Gaps in the source and reconstruction choices

- The original Pulse dashboard widgets are composed through the spaces/widget registry kept inside the 905 KB `SpaceView` chunk; no standalone pulse-widget chunk exists. The reconstructed Pulse page therefore renders the aggregated metrics directly instead of reproducing the dashboard-view crud shell (duplicate/delete views), which belongs to the dashboard/spaces worker slice.
- The original Security view reads alerts through the spaces widget bridge (`get_space_security_alerts`), not through a standalone RPC command. There is no `security.*` command in the shared/backend contract, so the reconstructed Security page generates deterministic demo alerts locally and persists source enable switches in `localStorage`.
- The original `ActivityTicker` is an exit/enter rotating strip tied to work items; the reconstruction keeps the name and marquee behavior as a horizontally scrolling recent-activity strip fed by the same aggregated feed as the Activity page.
