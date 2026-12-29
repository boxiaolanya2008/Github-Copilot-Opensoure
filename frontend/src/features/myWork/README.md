# features/myWork

My work 视图标签条与 Needs you（Inbox）hook。

- `myWorkViews.ts`：合并后端 `my_work_list` 视图与 localStorage `github-my-work-views` 自定义视图。
- `WorkViewTabs.tsx`：原版风格视图标签条（`data-testid="my-work-filter-bar"`、`role="tab"`、`New view` + `Filter name` 输入）。
- `useInbox.ts`：`inbox_list` / `inbox_respond` / `inbox_mark_read` 封装与事件刷新。

契约见 `docs/subsystems/15-work-items.md`。
