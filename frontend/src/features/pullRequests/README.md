# Pull Requests feature

Reconstructed Pull Requests domain UI for the Copilot desktop app.

- `api.ts` — WebSocket command wrappers (`wsInvoke`) for list, detail, create, update, merge, review and comment commands.
- `store.ts` — shared `pullRequestsStore` with list/detail state, broadcasts bridge and detail cache.
- `PullRequestListView.tsx` — list view with presets, state tabs, search, checks pills and create dialog.
- `PullRequestDetailView.tsx` — detail view with header actions, Overview/Files/Tour tabs, timeline, checks, merge box and sidebar.
- `MergeDialog.tsx`, `ReviewComposer.tsx`, `PullRequestCommentThread.tsx`, `PullRequestSidebar.tsx`, `PullRequestFiles.tsx` — detail subviews.
- `ChecksPill.tsx`, `PullRequestStatusIcon.tsx`, `icons.tsx` — original checks pill / PR state icon primitives.

User-visible strings follow the English strings extracted from `github-app-no-soure/files/github-exe-extracted/assets`
(`PullRequestDetailView-*`, `checks-pill-*`, `pull-request-status-icon-*`, `MyWorkInboxView-*`, `useWebSocketTransport-*`).
