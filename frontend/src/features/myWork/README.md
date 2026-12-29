# features/myWork

My Work board pieces used by `MyWorkPage`.

- `api.ts` — RPC wrappers for `mywork.list` and `mywork.update`.
- `myWorkStore.ts` — work items state and optimistic-free patch updates from server responses.
- `MyWorkToolbar.tsx` — search, kind, priority, grouping and hide-done controls.
- `WorkItemBoard.tsx` — status/priority columns built from filtered items.
- `WorkItemCard.tsx` — work item card with kind, priority, repo and due date.
- `WorkItemDetailPane.tsx` — editable detail pane saving only changed fields.
- `format.ts` — re-exports due-date and relative-time helpers.
- `myWork.css` — board, card, detail pane and toolbar styles.
