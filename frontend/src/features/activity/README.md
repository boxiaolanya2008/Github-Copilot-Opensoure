# Activity feature

Activity ticker, repository activity chart, real activity feed loader, and shared GitHub scope helpers.

- `ActivityTicker.tsx` — animated text ticker with `slide` / `soft` / `fade` transitions and the original
  `animate-activity-ticker-*` classes, plus the read-tracking CSS module class names.
- `RepositoryActivityChart.tsx` — repository commit activity chart (`Repository activity`, `N commits in the last 6 months`).
- `activityData.ts` — real RPC loaders: `loadActivityFeed` calls `activity_feed`; `loadRepositoryActivity` calls
  `repo_pulse` (period `6m`) and maps `stats.commitBuckets` to chart points. No demo fallback or fake numbers.
- `GithubSignInPrompt.tsx` — sign-in guidance card used when GitHub is not connected (`Sign in to GitHub to continue`),
  opens Settings → Accounts.
- `RepoTargetPicker.tsx` — `owner/repo` input + repository select populated from `list_repositories`; used by
  top-level Activity / Security / Pulse pages (route params take precedence under `/:owner/:repo/*`).
- `ActivityKindIcon.tsx`, `formatRelativeTime.ts` — presentation helpers shared with other features.
- Page: `frontend/src/pages/ActivityPage.tsx` (`/activity` with `?owner=&repo=`; nested `/:owner/:repo/activity` not routed).
  Shows loading / error (Retry) / signed-out prompt / empty (`No activity in the past 6 months.`, `No recent activity.`) states.
