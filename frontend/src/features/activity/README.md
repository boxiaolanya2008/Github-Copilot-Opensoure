# Activity feature

Faithful reconstruction of the original ActivityTicker chunk and the repository Activity section.

- `ActivityTicker.tsx` — animated text ticker with `slide` / `soft` / `fade` transitions and the original
  `animate-activity-ticker-*` classes, plus the read-tracking CSS module class names.
- `RepositoryActivityChart.tsx` — repository commit activity chart (`Repository activity`, `N commits in the last 6 months`).
- `activityData.ts` — `get_repository_metadata` / `list_activity` loaders with demo fallback.
- `ActivityKindIcon.tsx`, `formatRelativeTime.ts` — presentation helpers shared with other features.
- Page: `frontend/src/pages/ActivityPage.tsx` (`/activity`, optional `/:owner/:repo` nesting).
