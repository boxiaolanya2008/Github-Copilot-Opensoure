# 15 — Inbox / My Work 子系统（真实 GitHub 数据）

负责成员：feat-06。范围：`/mywork`（My work 聚合视图）与 `/inbox`（Needs you / GitHub Notifications）的真实 GitHub 实现。
旧的演示实现见 `docs/subsystems/15-work-items.md`（Issues 列表/详情由 feat-05 负责）；本子系统不再使用任何种子、演示数据或假计数。

## 1. 模块地图

| 路径 | 职责 |
|---|---|
| `shared/src/domain/inbox.ts` | 命令常量 `INBOX_COMMANDS` / 旧别名 `INBOX_LEGACY_COMMANDS`、事件 `INBOX_EVENTS`、类型（`MyWorkItem` / `MyWorkListResult` / `InboxNotification` / `InboxListResult` / `InboxRespondResult` 等）、原因与类型标签、`filterAndSortMyWorkItems` / `parseMyWorkQuery` / `matchesMyWorkItem` / `sortMyWorkItems`、`myWorkItemRoutePath` / `inboxNotificationRoutePath`、`GITHUB_SIGN_IN_MESSAGE` |
| `backend/src/commands/inbox.ts` | 自动加载的命令模块：导出 `registerCommands(registry, { db, broadcast })`，全部注册经 `registry.has` 守卫；经 `backend/src/github/client.ts` 的 `getGithubClient` / `getActiveAccount` 调真实 GitHub REST |
| `frontend/src/features/myWork/myWorkStore.ts` | My work 状态（`status` / `signedIn` / `login` / `items` / `counts` / `groups` / `errors` / `message` / `error`），`loadMyWork`、`markMyWorkNotificationRead` |
| `frontend/src/features/myWork/useMyWork.ts` | hook：首次挂载加载、订阅 `inbox_updated` 刷新、暴露 `reload` / `markNotificationRead` |
| `frontend/src/features/myWork/myWorkViews.ts` | 内置视图 + localStorage `github-my-work-views` 自定义视图（`useMyWorkViews`） |
| `frontend/src/features/myWork/WorkViewTabs.tsx` | 原版视图标签条（`data-testid="my-work-filter-bar"`、`role="tab"`、`data-unsaved`、`New view`/`data-new-view`/`Filter name`），导出结构类型 `WorkViewTab { id, name, query, builtIn? }`（`IssuesPage` 的 `SavedWorkView[]` 结构兼容） |
| `frontend/src/features/myWork/MyWorkDetailPane.tsx` | 原版详情窗格：`data-testid="my-work-detail-pane"`、`data-my-work-detail-pane`、`role="region"`，`aria-label` 取 `Issue details` / `Pull request details` / `Security alert details` / `Item details` |
| `frontend/src/features/myWork/MyWorkList.tsx` | 分组/平铺列表，`role="region" aria-label="My work items"` |
| `frontend/src/features/myWork/MyWorkItemRow.tsx` | 条目行（`data-inbox-item-row` / `data-inbox-item-kind` / `data-inbox-item-key` / `data-github-read-tracking`、`_listRow_cnftv_1`） |
| `frontend/src/features/myWork/InboxNotificationCard.tsx` | 通知卡片（Mark as read、回复表单、已回复链接） |
| `frontend/src/features/myWork/GitHubSignInPrompt.tsx` | 未登录引导（`Connect your GitHub account` → `/onboarding`） |
| `frontend/src/features/myWork/useInbox.ts` | Inbox hook：转发 `stores/inboxStore.ts` 并订阅 `inbox_updated` |
| `frontend/src/features/myWork/format.ts` | 相对时间、错误文本、状态文案、标签调色映射 |
| `frontend/src/stores/inboxStore.ts` | Inbox 全局 store：`loadInbox({ all })`、`markInboxRead`、`markAllInboxRead`、`respondToInbox`、`resetInboxStore` |
| `frontend/src/pages/MyWorkPage.tsx` | `/mywork/*`：视图标签 + 搜索框（`Search my work…`）+ 计数摘要 + Refresh + 分组列表 + 未登录/加载/错误/空态 + 来源错误提示 |
| `frontend/src/pages/InboxPage.tsx` | `/inbox/*`：`Needs you` + 未读数 + Unread/All 筛选 + Refresh + `Mark all as read` + 回复结果提示 + 卡片列表 + 三态 + 未登录引导 |

## 2. 后端命令契约

命令统一走 `registry.has` 防重；`inbox.ts` 在自动加载顺序中先于 `workItems.ts`，旧命令若仍存在则被跳过。

| 命令 | 入参 | GitHub 调用 | 返回 |
|---|---|---|---|
| `mywork_list`（别名 `my_work_list`） | `{ per_page?, limit? }` | `GET /issues?filter=assigned&state=open&sort=updated`（仅 issue，跳过 PR）、`GET /search/issues?q=is:pr is:open review-requested:@me`、`GET /search/issues?q=is:pr is:open author:@me`、`GET /notifications?all=false` | `MyWorkListResult`：`{ signedIn, login, avatarUrl, items, counts, groups, errors, message, fetchedAt }` |
| `inbox_list` | `{ all?, participating?, since?, per_page? }` | `GET /notifications?all=false\|true&per_page=50` | `InboxListResult`：`{ signedIn, login, items, unread, total, all, message, fetchedAt }` |
| `inbox_mark_read` | `{ id }`（无 `id` 时等价于全部已读） | `PATCH /notifications/threads/{id}`（无 body；`205` 视为成功） | `{ ok: true, id }`；广播 `inbox_updated` |
| `inbox_mark_all_read` | `{ last_read_at? }` | `PUT /notifications` body `{ last_read_at }` | `{ ok: true, lastReadAt }`；广播 `inbox_updated` |
| `inbox_respond` | `{ id?, repoFullName?, number?, body }`（兼容 `text`/`comment` 与 `id` 形如 `owner/repo#12`） | `POST /repos/{o}/{r}/issues/{n}/comments` body `{ body }`；若 `id` 为纯数字线程 id 再尽力 `PATCH /notifications/threads/{id}` | `{ ok: true, itemId, comment: { id, htmlUrl, body, authorLogin, authorAvatarUrl, createdAt } }`；广播 `inbox_updated` |

### 2.1 数据结构

- `MyWorkItem`：`id`（`issue:repo#n` / `pull_request:repo#n` / `notification:<threadId>`）、`kind`（`issue | pull_request | discussion | release | commit | check_suite | notification`）、`kindLabel`、`group`（`assigned | review_requested | authored | notifications`）、`number | null`、`title`、`state`（`open | closed | merged | draft`）、`repoFullName`、`authorLogin`、`authorAvatarUrl`、`labels[{name,color}]`、`assignees[]`、`commentCount`、`createdAt`、`updatedAt`、`htmlUrl`、`isDraft`、`unread`、`notificationId | null`、`reason | null`、`reasonLabel | null`。
- 同名通知合并：通知的主题（`subject.url` 中 `/issues/{n}` 或 `/pulls/{n}`）与已聚合的 issue/PR 同仓库同编号同族（`issue` / `pr`）时，不新增条目，而是把 `unread: true`、`notificationId`、`reason`/`reasonLabel` 合并进已有条目；其余通知（Release / Commit / CheckSuite / 未匹配编号）作为 `group: 'notifications'` 条目加入。
- `MyWorkCounts`：`total`（去重后条目数）、`unread`（含合并后未读）、`assigned`、`reviewRequested`、`authored`、`notifications`；`groups` 给出每组 `{ group, label, count, unread }`。
- `InboxNotification`：`id`（线程 id）、`kind`、`kindLabel`、`title`、`repoFullName`、`owner`、`repo`、`number | null`、`reason`、`reasonLabel`、`unread`、`updatedAt`、`htmlUrl`（由仓库 web URL + subject 类型/编号构造）、`apiUrl`、`subjectType`。
- 标签：`INBOX_REASON_LABELS`（`mention` → Mentioned、`review_requested` → Review requested、`ci_activity` → CI activity、`security_alert` → Security alert 等；未知 reason 按下划线分词首字母大写）；`workItemKindLabel` / `myWorkGroupLabel`。

### 2.2 未登录与错误语义

- 无 active GitHub token（或 4 个来源全部 401）：`mywork_list` / `inbox_list` 返回空集 + `signedIn: false` + `message: 'Sign in to GitHub to continue'`（`GITHUB_SIGN_IN_MESSAGE`）；前端展示登录引导。
- 写命令（`inbox_mark_read` / `inbox_mark_all_read` / `inbox_respond`）无 token 抛错 code `github_unauthorized`，message `Sign in to GitHub to continue`；GitHub API 错误按 `GithubApiError.code` 透传（`github_forbidden` / `github_rate_limited` / `github_not_found` / `github_validation_failed` / `github_error`）。
- `mywork_list` 单源失败（如 PAT 缺 `notifications` scope 导致 403、Search API 限流）不拖垮其它来源：结果照常返回该来源数据，失败原因写入 `errors[group]`，前端顶部 `role="alert"` 逐组展示 `"{分组}: {错误}"`。
- `inbox_list` 失败（非 401）抛错，前端进入 `Couldn't load items` + 错误信息 + `Try again` 错误态。
- `inbox_respond` 空正文抛 `bad_request`（`Add a comment before replying.`）；缺仓库或编号抛 `bad_request`；回复成功后才尽力标记线程已读，已读失败不影响已发布评论。

## 3. 前端交互

### 3.1 My work（`/mywork/*`）

- 视图标签来自 `myWorkViews.ts`：`All`（空 query，按 `MY_WORK_GROUPS` 分区展示）、`Assigned to me`（`group:assigned`）、`Review requested`（`group:review_requested`）、`Authored by me`（`group:authored`）、`Notifications`（`group:notifications`）+ 自定义视图（`New view` 输入 `Filter name`，保存当前 query 到 localStorage，删除后从标签消失）。
- 顶部搜索框与视图 query 拼接后由 `filterAndSortMyWorkItems` 本地过滤排序；支持 query 记号：`group:`、`kind:` / `is:issue|is:pr|is:unread|is:read|is:open|is:closed|is:draft|is:merged`、`state:`、`repo:owner/repo`、`author:`、`assignee:`（`@me`/`me` 解析为当前登录名）、`label:`、`reason:`、`unread:true|false`、`sort:updated|created`、`order:asc|desc`，其余词作全文匹配（title / repo / #number / kindLabel / reasonLabel / labels / author）。
- 行主链接：issue → `/issues/{n}?repo=owner%2Frepo`，pull_request → `/owner/repo/pulls/{n}`（`myWorkItemRoutePath`）；其它类型（release/commit/discussion 等）或无编号 → 外部 `htmlUrl` 新标签打开；行尾始终提供 `Open on GitHub` 外链。
- 通知来源条目（`notificationId && unread`）提供行内 `Mark as read`（调 `inbox_mark_read` 后重新 `mywork_list`）。
- 三态：首次加载 `Loading…`；失败 `Couldn't load items` + 错误 + `Try again`；已登录但无数据 `Nothing here` + `No items match "<当前视图名>".`（原版文案，带视图名）；未登录显示 `GitHubSignInPrompt`。
- 页面容器采用原版 `data-testid="my-work-inbox-view"`（`relative flex ... overflow-hidden`）+ `data-testid="my-work-list-pane"`（`relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden`）；顶栏标题为 `<span class="min-w-0 flex-1 truncate text-body-ui font-medium">My work</span>`，动作容器 `flex shrink-0 items-center justify-end gap-1`（与 `MyWorkDashboardActions` 一致）。
- 对照 T19：`MyWorkItemRow` 的 `data-inbox-item-key` 改为原版 `${repoFullName}#${number}` 格式（无编号通知保留 `item.id`）。

### 3.2 Needs you（`/inbox/*`）

- 头部：`Needs you` + `{unread} unread`（`status==='ready' && signedIn && total>0`），筛选切换 `Unread`（`inbox_list { all:false }`）/ `All`（`{ all:true }`），`Refresh`，`Mark all as read`（`unread===0 || !signedIn` 时禁用）。
- 卡片：未读点、`kindLabel` / `reasonLabel` 徽章、`repo#number`、相对时间、标题（issue/PR 走内部路由，其余外链）、`Open on GitHub`、`Mark as read`。
- 回复：仅 issue/PR 且已知 `owner`/`repo`/`number` 的条目显示 textarea（`Reply on GitHub`）+ `Reply` 按钮；提交调 `inbox_respond({ id, repoFullName, number, body })`，成功后卡片显示 `Reply posted` + `View comment`（评论 `htmlUrl`），页面顶部 `role="status"` 提示并带 `View comment` / `Dismiss`；失败在卡片内 `role="alert"` 展示错误。
- 三态与未登录引导同上；空态 `Nothing here` + `No notifications need your attention.`（Unread）或 `No GitHub notifications for this account.`（All）。

## 4. 无假数据约定

- 已删除旧 `workItems.ts` 种子驱动的 My work / Inbox 演示实现（`InboxItem`、`inbox_items` 种子、假 `SavedWorkView` 服务端视图、假计数）。
- 页面计数全部来自后端真实聚合结果；未登录不展示任何示例条目；来源部分失败时展示真实错误文本而非回退假数据。
- 服务端事件 `inbox_updated`（`mark_read` / `mark_all_read` / `respond`）在变更后广播，两个 hook 收到后静默重新拉取（保留现有列表避免闪烁）。

## 5. 验证记录（feat-06）

- `npx tsc --noEmit -p shared`：0 错误。
- `npx tsc --noEmit -p backend`：仅剩他人文件 `backend/src/commands/workflows.ts` 既有错误（`PROJECT_TEMPLATES` 未导出）；`backend/src/commands/inbox.ts` 无错误。
- `npx tsc --noEmit -p frontend`：本子系统全部文件（`features/myWork/**`、`pages/MyWorkPage.tsx`、`pages/InboxPage.tsx`、`stores/inboxStore.ts`）0 错误；全项目其余错误来自并发中的 `features/canvas`、`features/experiments` 等他人文件。
- `esbuild` 单独打包 `pages/MyWorkPage.tsx` + `pages/InboxPage.tsx` 成功（验证模块解析与语法）。
- 后端命令冒烟（`tsx` + 内存 SQLite + 打桩 `globalThis.fetch`，GHES host `ghes.local` → `/api/v3`）：
  - 无 token：`mywork_list` / `inbox_list` 返回 `signedIn:false` + `Sign in to GitHub to continue` 空结果；`inbox_respond` 抛 `github_unauthorized`。
  - 有 token：`mywork_list` 聚合 4 组并去重合并通知（assigned issue 合并 `notificationId=1001`、`unread:true`；review_requested PR 合并 `1002`；authored 草稿 PR `state:'draft'`；独立 Release 通知 `group:'notifications'`），`counts = { total:4, unread:3, assigned:1, reviewRequested:1, authored:1, notifications:1 }`；assigned 来源中的 PR 被跳过。
  - `inbox_list`（默认与 `all:true`）请求参数分别为 `all=false` / `all=true`；`inbox_mark_read {id}` → `PATCH /notifications/threads/1001`；`inbox_mark_read {}` 与 `inbox_mark_all_read` → `PUT /notifications`；`inbox_respond` → `POST /repos/acme/app/issues/7/comments` body `{"body":"Reply body"}` + `PATCH` 线程已读；空正文/缺引用返回 `bad_request`。
  - 部分失败：Search 限流 + Notifications 403 时返回已成功的 assigned 条目，`errors` 记录 `review_requested` / `authored` / `notifications` 原因；全部 401 时 `mywork_list` / `inbox_list` 返回 `signedIn:false`，`inbox_mark_read` 抛 `github_unauthorized`；`inbox_list` 限流抛 `github_rate_limited`。
  - 事件序列：`inbox_updated`（`mark_read` / `mark_all_read` / `respond`）。
  - 重复注册（`registry.has` 守卫）不抛错。
- 共享过滤辅助冒烟：12 组 query（分组、`is:pr`/`is:issue`/`is:unread`、`repo:`、`author:@me`、`label:`、`reason:`、全文）结果符合预期；`myWorkItemRoutePath` 输出 `/issues/7?repo=acme%2Fapp`、`/acme/app/pulls/12`、`null`。

## 6. 已知差距

- 原版 bundle 中 `/mywork` 通过 `list_inbox_issues` / `list_inbox_prs` + 本地 inbox store 聚合，且没有 `mywork_list` / `inbox_list` / `inbox_mark_read` / `inbox_respond` 命令；本还原保留这些重建侧聚合/写命令（`backend/src/commands/inbox.ts`）以提供真实 GitHub 数据，命令面与原版不同。
- 原版视图标签条为 Tabs + 下拉菜单（`Edit` / `Duplicate` / `Reorder views` / `Delete`、`Delete view?` 确认对话框、`Views` 下拉切换），本还原为可横向滚动的 `role="tab"` 标签条 + `New view` 输入，尚未实现重排/复制/删除确认对话框及筛选编辑器（`Filter` / `Filters` / `Columns`）。
- 原版 "Needs you" 页面属于 Cloud Projects 的 project inbox（`cloudProjectInbox`），不是 GitHub notifications；本还原的 `/inbox` 页面只是 GitHub notifications 的待办视图。
- 通知列表一次最多 50 条（`per_page=50`），未实现分页/`Link` 头续页与“Load more”。
- `GET /issues?filter=assigned` 不含被指派但非本人的团队指派（GitHub 行为）；未实现 `mentions:@me` 视图（search API 额度有限）与仓库级 `mywork` 视图。
- 通知线程详情（`GET /notifications/threads/{id}`）与订阅管理、单个通知静音/退订未实现；回复仅支持 issue/PR 评论，不支持 review comment 线程定向回复或 discussion 回复。
- 多选批量操作条（旧实现里的 Copy link）在本轮真实数据重构中移除。
- 服务端未做结果缓存（依赖 GitHub 客户端 ETag 条件请求）；`inbox_updated` 事件导致重复拉取一次。
