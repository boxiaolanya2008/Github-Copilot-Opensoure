# Pulse feature

Faithful reconstruction of the original `RepositoryPulseRoute` chunk.

- `PulseDashboard.tsx` — repository header + `Repository dashboards` tab row, `New view`, `Add widget`, view options,
  reorder dialog, delete dialog and dashboard widget grid / `No widgets yet` empty state.
- `PulseRepositoryHeader.tsx` — repository title and `Code` / `Issues` / `Pull requests` / `Pulse` navigation.
- `PulseWidgets.tsx` — `Issues`, `Pull requests` and `Repository activity` widget cards.
- `pulseData.ts` — view/widget persistence and `issues_list` / `list_pull_requests` loaders with demo fallback.
- Page: `frontend/src/pages/PulsePage.tsx` (`/pulse`, optional `/:owner/:repo` nesting).
