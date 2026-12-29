# Subsystem 15: Issues, My Work & Inbox

Reconstruction of the work-item surfaces extracted from `IssueOverviewContent-*`, `MyWork*`, `RepositoryWorkItemsRoute-*`,
`RepositoryWorkItemDetailRoute-*`, `RepositoryNewIssueAction-*`, `create-issue-dialog-*`, `cloudProjectInbox-*`,
`sessionInboxStore-*` and `ActivityTicker-*`. See [research/15-work-items.md](../research/15-work-items.md) for the
source analysis.

## Files

| Layer | File | Responsibility |
|---|---|---|
| Shared | `shared/src/domain/workItems.ts` | Issue / WorkItem / Inbox item contracts, RPC method names (`WORK_ITEM_RPC`), event names (`WORK_ITEM_EVENTS`), label and ordering constants. |
| Backend | `backend/src/commands/workItems.ts` | `registerCommands(registry, deps)` registering `issues.*`, `mywork.*`, `inbox.*`; SQLite reads/writes, validation, event broadcasts and demo seed data. |
| Frontend feature | `frontend/src/features/workItems/` | Issue API wrappers, issue list store, filters, row, labels, state badge, create dialog, comment thread, inbox store, activity ticker, shared formatting helpers and CSS. |
| Frontend feature | `frontend/src/features/myWork/` | My Work API wrappers, store, toolbar, grouped board, cards, detail pane and CSS. |
| Frontend pages | `frontend/src/pages/IssuesPage.tsx` | Global `/issues` and repository-scoped `/:owner/:repo/issues`: filters, list, empty/loading/error states, create dialog. |
| Frontend pages | `frontend/src/pages/IssueDetailPage.tsx` | `/issues/:number` and `/:owner/:repo/issues/:number`: issue body, edit form, state toggle, comments, metadata sidebar. |
| Frontend pages | `frontend/src/pages/MyWorkPage.tsx` | `/mywork`: grouped board (status or priority), filters, summary stats, editable detail pane (`?item=<id>`). |
| Frontend pages | `frontend/src/pages/InboxPage.tsx` | `/inbox`: kind tabs, source filter, unread handling, detail card, activity ticker (`?item=<id>`). |

## Data model

SQLite tables are defined in `backend/src/db.ts`: `issues`, `work_items`, `inbox_items` (plus `notifications`, untouched
by this slice). `backend/src/commands/workItems.ts` additionally ensures `issue_comments`:

| Table | Columns used |
|---|---|
| `issues` | `id, repo_id, number, title, body, author, state, labels (JSON array), assignees (JSON array), created_at, updated_at` |
| `issue_comments` | `id, repo_id, issue_number, author, body, created_at` |
| `work_items` | `id, kind, title, subtitle, repo_id, status, priority, due_at, updated_at` |
| `inbox_items` | `id, kind, title, source, read, created_at` |

`repo_id` and inbox `source` use `owner/name` repository identifiers. Issue numbers use a single global sequence so
`/issues/:number` resolves without a repository; `repo` narrows the lookup when supplied.

Domain enumerations:

- `IssueState`: `open | closed`
- `WorkItemKind`: `issue | pull_request | review_request | security_alert`
- `WorkItemStatus`: `todo | in_progress | in_review | done`
- `WorkItemPriority`: `urgent | high | medium | low`
- `InboxKind`: `mention | review_request | assignment | comment | ci_failure | security_alert`

## RPC contract

All methods are registered by `registerCommands(registry, deps)` where `deps.db` is a `node:sqlite` `DatabaseSync`.

| Method | Params | Result |
|---|---|---|
| `issues.list` | `{ repo?, state?: 'open'\|'closed'\|'all', label?, search? }` (`state` defaults to `all` on the backend; the frontend sends `open`) | `{ items: Issue[], repositories: { id, openCount, totalCount }[], labels: string[] }` sorted by `updated_at` desc |
| `issues.get` | `{ number, repo? }` | `{ issue: Issue, comments: IssueComment[] }`; `NOT_FOUND` when missing |
| `issues.create` | `{ repo, title, body?, labels?, assignees? }` | created `Issue`; assigns next global number, author = current default account login; broadcasts `issues.changed` |
| `issues.update` | `{ number, repo?, patch: { title?, body?, state?, labels?, assignees? } }` | updated `Issue`; broadcasts `issues.changed` |
| `issues.close` | `{ number, repo? }` | closed `Issue`; broadcasts `issues.changed` |
| `issues.comment` | `{ number, repo?, body }` | created `IssueComment`; bumps issue `updated_at`; broadcasts `issues.changed` |
| `mywork.list` | none | `{ items: WorkItem[] }` |
| `mywork.update` | `{ id, patch: { title?, subtitle?, status?, priority?, dueAt?, kind? } }` | updated `WorkItem`; broadcasts `mywork.changed` |
| `inbox.list` | `{ kind? }` (`all` or omitted returns everything) | `{ items: InboxItem[], unreadCount }` ordered unread first, then newest |
| `inbox.markRead` | `{ id, read?: boolean }` (defaults to read=true) | `{ item, unreadCount }`; broadcasts `inbox.changed` |
| `inbox.markAllRead` | none | `{ markedCount, unreadCount }`; broadcasts `inbox.changed` |

Validation errors use `RpcError('BAD_REQUEST' | 'NOT_FOUND', message)`; the WebSocket server maps them to
`RpcErrorFrame`.

Events broadcast through `ctx.broadcast`: `issues.changed` (`{ repoId, number }`), `mywork.changed` (`WorkItem`),
`inbox.changed` (`{ id, read }` or `{ all: true }`). Pages subscribe on mount and reload, so multiple clients stay in
sync and local mutations refresh dependent views.

## Demo seed data

`registerCommands` seeds when each table is empty:

- 9 issues across `octocat/hello-world`, `octocat/linguist`, `octocat/copilot-chat` with labels, assignees and 6 comments.
- 8 work items spanning all kinds, statuses and priorities, with due dates (some overdue) and one completed item.
- 8 inbox items spanning all kinds with 5 unread and 3 read.

Seeding is per-table and idempotent; existing data is never overwritten.

## Frontend

### Issues

- `IssuesPage` derives repository scope from `:owner/:repo` route params. The list store (`issueStore.ts`) tracks
  `filters`, `result`, `loading`, `error`; requests are sequence-guarded so stale responses are dropped.
- `IssueFilters` provides state segmented control, repository select (global only), label select and debounced search.
- `CreateIssueDialog` validates repository/title, supports `Create` (navigate to the detail, or repository-scoped
  path) and `Create more` (reset title/body/labels/assignees and stay open), surfaces `Failed to create issue …`,
  and guards unsaved changes with `Discard unsaved changes?`.
- `IssueDetailPage` loads `{ issue, comments }` by number + repo, supports inline edit of title/body/labels/assignees,
  Close / Reopen state toggle, comment composer, retry and not-found states, and reloads on `issues.changed`.
- Labels render through `LabelChip` with deterministic tones; state renders through `IssueStateBadge`.

### My Work

- `MyWorkPage` loads `mywork.list` into `myWorkStore`, subscribes to `mywork.changed`, and derives summary stats
  (active, in review, overdue, done).
- `MyWorkToolbar` filters by search text, kind, priority and `Hide done`; grouping switches between status columns and
  priority columns via `buildBoardColumns`.
- Selecting a card sets `?item=<id>` and opens `WorkItemDetailPane`, which edits title, context subtitle, status,
  priority and due date, sends only changed fields through `mywork.update`, and shows save errors inline.

### Inbox

- `inboxStore` holds all items, `unreadCount`, loading/error/loaded and a `mutating` flag. Pages load once and reload
  on `inbox.changed`.
- `InboxPage` exposes kind tabs with per-kind unread badges, a source (repository) filter, per-row and detail-pane
  mark-read/mark-unread toggles, `Mark all as read`, and states for loading, error, empty inbox and empty filters.
- `ActivityTicker` shows the six most recent items with kind, title and relative time and selects them in the inbox.

## States and accessibility

- Loading: skeleton placeholders (`ui-skeleton`) on first load; non-blocking "Refreshing…" indicator on reloads.
- Empty: `ui-empty` for no data and for filtered-to-zero with a reset action.
- Error: `ui-error` for first-load failure with Retry; `ui-banner--danger` for refresh/mutation failures.
- Dialogs use `role="dialog" aria-modal="true"`, Escape closes with the discard guard.
- Board columns, inbox tabs, detail panes and list regions carry ARIA labels; buttons expose `aria-pressed`/`aria-selected`.

## Verification

```bash
npm run typecheck -w shared
npm run typecheck -w backend
npm run typecheck -w frontend
# smoke the RPC surface with the backend running:
npm run dev:backend
```

Manual flow: open `/issues` (filter/create/detail/comment/close), `/mywork` (filter, group, edit and save an item),
`/inbox` (filter by kind/source, mark read, mark all read).
