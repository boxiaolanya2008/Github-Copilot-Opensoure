# Pull Requests feature

Pull Requests domain UI for the Copilot desktop app, backed by real GitHub data through `backend/src/commands/pullRequests.ts`.

- `api.ts` — WebSocket command wrappers (`wsInvoke`) for list, detail, create, update, merge, review and comment commands.
- `store.ts` — `pullRequestsStore` with list/detail state, error codes, detail cache and broadcasts bridge.
- `SignInPrompt.tsx` — signed-out guidance (`Connect your GitHub account` / `Sign in to GitHub to continue.`) that opens Settings → Account.
- `PullRequestListView.tsx` — list view with search, state tabs, presets, checks pills, three states (signed-out / empty / error with rate-limit hint) and create dialog.
- `PullRequestDetailView.tsx` — detail view with header actions (edit title/body, draft toggle, close/reopen), Overview/Files/Tour tabs, timeline, checks, merge box and sidebar.
- `MergeDialog.tsx`, `ReviewComposer.tsx`, `PullRequestCommentThread.tsx`, `PullRequestSidebar.tsx`, `PullRequestFiles.tsx` — detail subviews.
- `ChecksPill.tsx`, `PullRequestStatusIcon.tsx`, `icons.tsx` — original checks pill / PR state icon primitives.

Header layout: both views tag the root with `data-content-leading-inset` and pad the header with
`pl-[max(var(--content-leading-inset),16px)]`, matching the original layout shell so the floating sidebar toggle
(rendered in the collapsed 44px column) never overlaps the "Pull requests" heading or breadcrumb.

User-visible strings follow the English strings extracted from `github-app-no-soure/files/github-exe-extracted/assets`
(`PullRequestDetailView-*`, `checks-pill-*`, `pull-request-status-icon-*`, `MyWorkInboxView-*`, `useWebSocketTransport-*`).
