# Research: Issues, My Work & Inbox (T15)

Source material: minified chunks in `github-app-no-soure/files/github-exe-extracted/assets/`.
All files under `github-app-no-soure/` were treated as read-only data.

## Source slices reviewed

| Chunk | Role in the original app |
|---|---|
| `IssueOverviewContent-C8wABWmj.js`, `IssueOverviewContent-ZG5FTdvG.js` | Embedded issue overview inside a session/workspace; resolves the issue detail key and renders the shared issue/PR detail view. Shows `Issue details are unavailable.` when the key cannot be resolved. |
| `RepositoryWorkItemsRoute-BLRVUaFG.js` | Route wrapper for `/:owner/:repo/issues` and `/:owner/:repo/pulls`. Checks repository capabilities, resolves the repository target/account, builds detail paths, and renders the work items inbox view or dashboard layout. |
| `RepositoryWorkItemDetailRoute-6nFBP7K2.js` | Route wrapper for a single repository issue/PR detail; reads `:number`, validates it, renders `PullRequestDetailView` with `detailType: 'issue'` or `'pr'`. |
| `RepositoryNewIssueAction-DXMSeXXo.js` | `New issue` button bound to the `issue.create` command and the create-issue dialog; respects palette intent `openCreateIssue`. |
| `create-issue-dialog-DHeI9mYu.js` | Create issue dialog: repository select, title, description, assignee lookup, labels, attachment upload, `Create` / `Create more`, discard-unsaved-changes confirmation, error banner. |
| `MyWorkInboxView-rOcP-uXx.js` | The large combined work-items surface: list of issues/PRs/security alerts with saved views, filters (`state`, `label`, `repo`, `search`, unread), columns, selection toolbar, empty/loading/error states (`Waiting for connection`, `Loading repositories…`, `No items match "…"`). |
| `MyWorkSectionRoute-Ct_R_1Kq.js` | Route wrapper for global `/mywork` and dashboard-backed my-work detail routes; legacy redirect to the section list. |
| `MyWorkDashboardLayout-CCMNPqlh.js` | List + detail split layout with `data-testid="my-work-detail-pane"` and accessible region labels (`Issue details`, `Pull request details`, `Security alert details`). |
| `MyWorkDetailPane-D4ieOzy5.js` | Detail pane wrapper with focus redirect and landmark region. |
| `MyWorkDashboardActions-C-liUtmH.js` | Delete-view confirmation dialog (`Delete view?`, `Don't ask again when deleting views`) and list header with saved-view switcher. |
| `MyWorkSelectionToolbar-BoUVZrSX.js` | Floating selection action bar showing `N items selected` with `Actions` / `Clear`. |
| `SelectionActionBar-Ciu8sRxV.js`, `useSelectionActionBar-CEWV_DeZ.js` | Selection bar animation, announcement of selected count, Escape-to-clear and focus restore. |
| `SharedItemActionsMenu-BtY5U6as.js` | Shared context/dropdown actions menu with separators, disabled states and `onMenuOpen` hooks. |
| `cloudProjectInbox-JCAY9VLq.js` | Cloud-project inbox: normalizes blockers, input requests, permissions and links into inbox entries with urgency, source and reply/done actions. |
| `sessionInboxStore-34lQR2Z5.js` | Persisted inbox nudge store (resolved items, presentations, reported runs, last interaction time) with versioned migration. |
| `OwnerPage-2ZCw1pyX.js` | GitHub owner/profile page (not part of this slice's write scope, reviewed for shared patterns only). |
| `ActivityTicker-gwpex6Wx.js` | Compact list rows for issues and pull requests (state icon, repo, assignees, comments, additions/deletions) with loading and error handling. |

## Behavioral findings

- Issue list filtering is multi-dimensional: state, label, repository, free-text search. Selected repository is pinned when the route is repository-scoped.
- Issue detail is a shared view for issues and PRs; issue state can toggle between open and closed and comments append in-place.
- The create dialog validates that a repository and title exist, keeps an unsaved-changes guard, supports `Create` (navigate) and `Create more` (reset and stay).
- My Work is a grouped board/list of heterogeneous work items (issues, pull requests, review requests, security alerts) with filters and a detail pane; the detail pane is editable.
- Inbox aggregates mentions, review requests, assignments, comments, failing checks and security alerts, tracks unread state and offers mark-read / mark-all-read.
- Activity ticker rows summarize recent items with kind, title, source and relative time.
- Every surface distinguishes loading, empty and error states and never fabricates data while loading.

## Renamed domain vocabulary

| Original symbol / concept | Reconstructed identifier |
|---|---|
| `IssueOverviewContent` | `IssueDetailPage` + `IssueDetail` contract |
| `RepositoryWorkItemsRoute` | `IssuesPage` (scope-aware via route params) |
| `RepositoryWorkItemDetailRoute` | `IssueDetailPage` |
| `RepositoryNewIssueAction` | `New issue` action in `IssuesPage` + `CreateIssueDialog` |
| `create-issue-dialog` | `CreateIssueDialog` (feature `workItems`) |
| `MyWorkInboxView` | `IssuesPage`, `MyWorkPage`, `InboxPage` + `WorkItemBoard` |
| `MyWorkDashboardLayout` / `MyWorkDetailPane` | `WorkItemDetailPane` |
| `MyWorkDashboardActions` | Header/dashboard actions merged into `WorkItemBoard` columns |
| `MyWorkSelectionToolbar` | `WorkItemCard` selection state in `WorkItemBoard` |
| `ActivityTicker` | `ActivityTicker` (inbox sidebar) |
| `cloudProjectInbox` helpers | `InboxKind` / `InboxItem` domain model |
| `sessionInboxStore` | `inboxStore` (`features/workItems`) |
| RPC `issue.create` | `issues.create` (registered in `backend/src/commands/workItems.ts`) |
