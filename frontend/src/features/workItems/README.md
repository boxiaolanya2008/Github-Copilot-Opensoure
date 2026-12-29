# features/workItems

Issue 列表、详情、新建对话框与标签/格式工具。数据来自后端 `list_inbox_issues` / `get_issue` / `create_issue` 等命令，状态由 `workItemsStore` 维护。

- `workItemsStore.ts`：列表状态（三态 + 视图 + 计数）与加载函数。
- `useIssues.ts`：`useIssueList`（含事件刷新）、`useIssueDetail`。
- `IssueListView.tsx` / `IssueRow.tsx`：列表三态与行 DOM（原版 `data-inbox-item-*` 属性与 class）。
- `IssueDetailView.tsx`：详情、关闭/重开、评论。
- `CreateIssueDialog.tsx`：原版新建 Issue 对话框。
- `IssueLabelChip.tsx` / `labelColors.ts`：原版 20 色标签映射。
- `format.ts`：相对时间、状态文案、错误文本。

契约与调研见 `docs/subsystems/15-work-items.md`、`docs/research/15-work-items.md`。
