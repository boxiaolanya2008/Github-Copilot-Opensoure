# activity

Activity feed for `/activity`: aggregates sessions, pull requests, issues, and commits into a day-grouped timeline with type filters, plus the `ActivityTicker` horizontal recent-activity strip.

- `index.ts` exports `ActivityPageView`, `ActivityTicker`, `ActivityTimeline`, `ActivityFilterTabs`, `loadActivityFeed`, and types.
- `activityData.ts` calls `sessions.list`, `pulls.list`, `issues.list`, and `repos.commits` through `invoke`, tolerating individual failures and falling back to a deterministic demo feed.
- Styling: `activity.css` (uses shared tokens only).
