# pulse

Repository pulse for `/pulse` and `/:owner/:repo/pulse`: weekly/monthly period switching, stat cards (merged pull requests, opened/closed issues, commits, contributors), contributor bar chart, and recently merged pull requests.

- `index.ts` exports `PulsePageView`, `PulseOverview`, `loadPulseSummary`, `createDemoPulseSummary`, and types.
- `pulseData.ts` aggregates `pulls.list`, `issues.list`, and `repos.commits` inside a 7- or 30-day window and falls back to a seeded demo summary when no live activity is available.
- Styling: `pulse.css` (uses shared tokens only).
