# features/workItems

Issue 列表、详情、新建对话框与标签/格式工具。数据来自后端真实 GitHub REST 命令（`list_issues` / `get_issue` / `create_issue` / `set_issue_labels` / `set_issue_assignees` 等），无演示数据与假回退；状态由 `workItemsStore` 维护。

- `workItemsStore.ts`：列表状态（三态 + `errorCode` + 视图 + 计数）与加载函数；`loadRepositoryNames` 调 `list_repositories`。
- `useIssues.ts`：`useIssueList(query, repos?)`（含事件刷新）、`useIssueDetail`（返回 `errorCode`）。
- `IssueListView.tsx` / `IssueRow.tsx`：列表三态、未登录引导与行 DOM（原版 `data-inbox-item-*` 属性与 class）。
- `SignInPrompt.tsx`：未登录引导（`Sign in to GitHub to continue` / `Connect your GitHub account`）。
- `IssueDetailView.tsx`：详情、关闭/重开、标签与指派人编辑、评论新增/删除。
- `CreateIssueDialog.tsx`：原版新建 Issue 对话框（仓库来自真实仓库列表，指派人为真实仓库 assignees）。
- `IssueLabelChip.tsx` / `labelColors.ts`：原版 20 色标签映射。
- `format.ts`：相对时间、状态文案、错误文本/错误码、未登录判定。

契约见 `docs/subsystems/15-work-items.md`、`docs/research/15-work-items.md`。
