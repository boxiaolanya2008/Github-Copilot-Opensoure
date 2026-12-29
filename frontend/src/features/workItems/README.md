# features/workItems

Issue and inbox building blocks used by `IssuesPage`, `IssueDetailPage` and `InboxPage`.

- `api.ts` — RPC wrappers for `issues.*` and `inbox.*`.
- `issueStore.ts` — issue list state (`filters`, `result`, `loading`, `error`) with stale-response protection.
- `inboxStore.ts` — inbox items, unread count and read mutations.
- `IssueFilters.tsx` — state / repository / label / search controls.
- `IssueRow.tsx`, `IssueStateBadge.tsx`, `LabelChip.tsx` — issue list presentation.
- `CreateIssueDialog.tsx` — create issue dialog with validation, `Create more` and discard guard.
- `IssueComments.tsx` — comment thread and composer.
- `ActivityTicker.tsx` — recent inbox activity summary.
- `format.ts` — initials, label tones, comma-list parsing and date helpers.
- `workItems.css` — styles for issues, inbox and activity ticker.
