# features/myWork

My work（`/mywork`）与 Needs you（`/inbox`）的前端实现，数据全部来自真实 GitHub REST（经后端 `backend/src/commands/inbox.ts`），无演示数据。

- `myWorkStore.ts` / `useMyWork.ts`：My work 全局 store（`idle | loading | ready | error`，登录态、聚合条目、分组计数、按来源错误）与命令调用 `mywork_list`、`inbox_mark_read`。
- `useInbox.ts`：转发 `stores/inboxStore.ts` 的 `inbox_list` / `inbox_mark_read` / `inbox_mark_all_read` / `inbox_respond`，监听服务端 `inbox_updated` 事件刷新。
- `myWorkViews.ts`：内置视图（All / Assigned to me / Review requested / Authored by me / Notifications）与 localStorage `github-my-work-views` 自定义视图。
- `WorkViewTabs.tsx`：原版风格视图标签条（`data-testid="my-work-filter-bar"`、`role="tab"`、`New view` + `Filter name` 输入），导出 `WorkViewTab` 结构类型。
- `MyWorkList.tsx`：按组分区（`MY_WORK_GROUPS`）或平铺展示过滤后的条目。
- `MyWorkDetailPane.tsx`：原版详情窗格（`data-testid="my-work-detail-pane"`、`data-my-work-detail-pane`、`role="region"`，`aria-label` 按类型取 `Issue details` / `Pull request details` / `Security alert details` / `Item details`）。
- `MyWorkItemRow.tsx`：单行渲染（未读点、状态图标、仓库/编号/类型/分组/原因/相对时间、内部或外部标题链接、标签 chip、评论数、作者头像、Open on GitHub、通知项 Mark as read），`data-inbox-item-key` 按原版取 `${repoFullName}#${number}`。
- `InboxNotificationCard.tsx`：通知卡片（类型/原因徽章、标题跳转、Open on GitHub、Mark as read、回复表单 `inbox_respond`、已回复状态与评论链接）。
- `GitHubSignInPrompt.tsx`：未登录 GitHub 的统一引导（跳转 `/onboarding`）。
- `format.ts`：相对时间、错误文本、状态文案、标签颜色映射。

契约与命令细节见 `docs/subsystems/15-inbox-mywork.md`。
