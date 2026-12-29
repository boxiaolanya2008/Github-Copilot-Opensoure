# 15 — Work Items 子系统（Issues / My Work / Inbox）

原负责成员：redo-15（初始还原）；v3 功能补全：feat-05（Issues 接真实 GitHub）。

范围：Issue 列表与详情、新建、评论、关闭/重开、标签/指派人编辑；My work 视图与 Inbox 待办的后端命令在 v3 中迁至 feat-06 的 `backend/src/commands/inbox.ts`。

## 1. 模块地图

| 路径 | 职责 |
|---|---|
| `shared/src/domain/workItems.ts` | 共享类型、命令常量 `WORK_ITEM_COMMANDS`（含 `list_issues` / `update_issue` / `update_issue_labels` / `list_repo_labels` 与既有别名）、query 解析/过滤/排序（`parseIssueQuery` / `matchesIssueFilter` / `filterAndSortIssues`）、内置视图 `BUILT_IN_MY_WORK_VIEWS` / `REPOSITORY_BUILT_IN_ISSUE_VIEWS`、Inbox 类型与标签表 `INBOX_KIND_LABELS`、`githubAvatarUrl` / `issueKey` / `issueHtmlUrl` |
| `backend/src/commands/workItems.ts` | 自动加载的命令模块：导出 `registerCommands(registry, { db, broadcast })`；全部命令经 `getGithubClient({ db })`（`backend/src/github/client.ts`）走真实 GitHub REST，不含任何本地 Issue 种子/演示数据；`mywork`/`inbox_*` 命令已移除（归 feat-06） |
| `frontend/src/features/workItems/workItemsStore.ts` | `createStore` 列表状态（`status` / `issues` / `total` / `hasMore` / `error` / `errorCode` / `views` / `query` / `counts`），`loadIssues`（调 `list_issues`）/ `loadWorkViews`（`my_work_list` 失败时回退内置视图定义）/ `loadRepositoryNames`（调 `list_repositories`） |
| `frontend/src/features/workItems/useIssues.ts` | `useIssueList(query, repos?)`（自动加载 + 监听 `issue_created|issue_updated|issue_closed|issue_reopened|issue_comment_created` 刷新）；`useIssueDetail(owner, repo, number)`（返回 `errorCode`） |
| `frontend/src/features/workItems/IssueListView.tsx` | 三态列表（Loading… / Couldn't load items + Try again / Nothing here）+ 未登录时渲染 `SignInPrompt` |
| `frontend/src/features/workItems/SignInPrompt.tsx` | 未登录引导：`Sign in to GitHub to continue`、`Connect your GitHub account`（打开设置 Account 分区）、`Try again` |
| `frontend/src/features/workItems/IssueRow.tsx` | 原版行属性 `data-inbox-item-row` / `data-inbox-item-kind="issue"` / `data-inbox-item-key` / `data-github-read-tracking`、`_listRow_cnftv_1`、状态图标 aria、标签、评论数、作者头像、可选选择框 |
| `frontend/src/features/workItems/IssueDetailView.tsx` | Issue 详情：面包屑、标题、状态 pill、`Close issue` / `Reopen issue`、`Labels` 下拉（加载真实仓库标签、勾选/移除 → `set_issue_labels`）、`Assignees` 下拉（真实 `get_repo_assignees` 搜索、勾选/移除 → `set_issue_assignees`）、正文、评论列表（空态 `No comments yet`，每条可 `Delete` → `delete_issue_comment`）、评论 composer（当前账户头像、`Add a comment` / `Comment` / `Commenting...`，`mod+enter` 提交）、错误重试、未登录引导、不可用态 `Issue details are unavailable.` |
| `frontend/src/features/workItems/CreateIssueDialog.tsx` | 原版新建 Issue 对话框：`Create new issue [in repo]`、Repository（来自 `list_repositories`，无仓库时提示连接 GitHub/创建仓库并禁用提交）/ Add a title / Add a description / Assignee（`Search assignees...`，仅真实仓库可指派人，无假用户）/ `Create more`、`Cancel`、`Create` / `Creating...`、失败 banner、放弃确认、记住 `create-issue-last-repo` |
| `frontend/src/features/workItems/IssueLabelChip.tsx` + `labelColors.ts` | 原版 20 色标签调色板最近色映射，`bg-label-{color}-rest text-label-{color}-rest` chip |
| `frontend/src/features/workItems/format.ts` | 相对时间、状态文案 `Open`/`Closed`、aria 模板、错误文本 `errorText`、错误码提取 `errorCodeOf`、未登录判定 `isSignInRequired` |
| `frontend/src/features/myWork/**` | My work 视图标签与 Inbox 状态封装（后端命令由 feat-06 提供） |
| `frontend/src/pages/IssuesPage.tsx` | `/issues`（含 `/:owner/:repo/issues` 嵌套路由）：标题 `Issues`（原版 `span` + `min-w-0 flex-1 truncate text-body-ui font-medium`）、`New issue`、视图标签（Open issues / Assigned to me / Closed issues）、搜索 `Search issues…`、列表（嵌套路由时带 `repos` 过滤）、新建成功后跳转详情 |
| `frontend/src/pages/IssueDetailPage.tsx` | `/issues/:number?repo=owner/repo` 或 `/:owner/:repo/issues/:number`：优先读取嵌套路由 `owner/repo`，否则读 query `repo`，用 `MyWorkDetailPane itemType="issue"`（`data-testid="my-work-detail-pane"`、`aria-label="Issue details"`）包裹 `IssueDetailView` |
| `frontend/src/features/myWork/MyWorkDetailPane.tsx` | 原版详情窗格区域标签（`Issue details` / `Pull request details` / `Security alert details` / `Item details`），与 `MyWorkDetailPane-D4ieOzy5.js` 一致 |
| `frontend/src/pages/MyWorkPage.tsx` / `InboxPage.tsx` | 由 feat-06 负责真实化，仍在 `/mywork/*`、`/inbox/*` |

## 2. 后端命令契约（真实 GitHub REST，经 `getGithubClient`）

所有命令通过 `registry.register` 注册并使用 `registry.has` 守卫；参数/返回为 snake_case 命令面。未登录（无 active GitHub token）或 token 失效时，`getGithubClient` 抛出 `GithubApiError`（`code: github_unauthorized`，文案 `Sign in to GitHub to continue`），经 WS 错误帧 `error_code` 传给前端。

| 命令 | 入参 | GitHub 调用与返回 |
|---|---|---|
| `list_issues` / `list_inbox_issues` / `issues_list` | `{ query?, owner?, repo?, repos?, include_closed?, page?, per_page? }` | 有 `owner+repo` 或 `repos` 时：`GET /repos/{o}/{r}/issues?state&assignee&labels&sort&direction&per_page=100&page`，剔除 `pull_request` 项并应用 `matchesIssueFilter`；否则 `GET /search/issues?q=is:issue ...&sort&order&per_page=50&page`（`@me` 解析为当前账户 login）。返回 `{ issues: IssueSummary[], total, hasMore }` |
| `get_issue` / `issues_get` | `{ owner, repo, number }` | `GET /repos/{o}/{r}/issues/{n}` + `GET .../issues/{n}/comments?per_page=100`（翻页最多 10 页）；返回 `IssueDetail`。404 映射为 `code: not_found`、文案 `Couldn't load this issue. Please try again.` |
| `create_issue` / `issues_create` | `{ owner, repo, title, body?, assignees?, labels? }` | `POST /repos/{o}/{r}/issues`；返回 `{ issue: IssueSummary & { htmlUrl, body } }`，广播 `issue_created` |
| `update_issue_title` | `{ owner, repo, number, title, expected_title? }` | 带 `expected_title` 时先 GET 当前 issue 比较，冲突抛 `code: conflict`；`PATCH /repos/{o}/{r}/issues/{n}`；返回 `{ issue }`（完整详情），广播 `issue_updated` |
| `update_issue_body` | `{ owner, repo, number, body, expected_body? }` | 同上（冲突文案 `This issue changed after you started editing. Refresh it before re-applying your edit.`） |
| `update_issue` / `issues_update` | `{ owner, repo, number, title?, body?, labels?, assignees?, state?, state_reason? }` | 单次 `PATCH /repos/{o}/{r}/issues/{n}` 部分更新；返回 `{ issue }`，广播 `issue_updated` |
| `set_issue_labels` / `update_issue_labels` | `{ owner, repo, number, labels: string[] | {name}[] }` | `PUT /repos/{o}/{r}/issues/{n}/labels` body `{ labels: names }`；返回 `{ issue }`，广播 `issue_updated` |
| `set_issue_assignees` | `{ owner, repo, number, assignees: string[] }` | `PATCH /repos/{o}/{r}/issues/{n}` body `{ assignees }`；返回 `{ issue }`，广播 `issue_updated` |
| `close_issue` / `issues_close` | `{ owner, repo, number, state_reason? }` | `PATCH` body `{ state: 'closed', state_reason: 'completed' | 'not_planned' }`；返回 `{ issue }`，广播 `issue_closed` |
| `reopen_issue` | `{ owner, repo, number }` | `PATCH` body `{ state: 'open' }`；返回 `{ issue }`，广播 `issue_reopened` |
| `create_issue_comment` | `{ owner, repo, number, body }` | `POST /repos/{o}/{r}/issues/{n}/comments`；返回 `{ comment, issue }`，广播 `issue_comment_created` |
| `delete_issue_comment` | `{ owner, repo, number, comment_id }` | `DELETE /repos/{o}/{r}/issues/comments/{comment_id}`；返回 `{ issue }`，广播 `issue_updated` |
| `get_repo_assignees` | `{ owner, repo, query? }` | `GET /repos/{o}/{r}/assignees?per_page=100`，按 `query` 过滤 login；返回 `RepoAssignee[]`；404/403 返回 `[]` |
| `list_repo_labels` | `{ owner, repo }` | `GET /repos/{o}/{r}/labels?per_page=100`；返回 `IssueLabel[]`；404/403 返回 `[]` |

My Work / Inbox 命令（`my_work_list`、`inbox_*`）不再由本模块实现，迁至 `backend/src/commands/inbox.ts`（feat-06）；`WORK_ITEM_COMMANDS` 中对应常量保留供前端引用。

## 3. 数据

- 无任何本地 Issue / workItem / inbox 种子或演示数据；首次启动空库即可用。
- 所有读写实时调用 GitHub REST（经 feat-02 的 `backend/src/github/client.ts`，自动带 active account token、Accept/User-Agent 头、ETag 缓存、错误码映射）。
- 当前用户（`@me`）取 `client.getActiveAccount()?.login`；没有真实 viewer 时 `@me` 不解析为任何占位用户（`parseIssueQuery` 的 `viewerLogin` 默认空串，`DEFAULT_VIEWER_LOGIN` 已删除），未登录时由 `getGithubClient` 直接抛 `github_unauthorized`。
- 写操作成功后广播事件，前端订阅后刷新列表/详情。

## 4. 前端状态与三态

- 列表：`workItemsStore.status` ∈ `idle | loading | ready | error`。`loading` 显示 `Loading…`；未登录错误（`errorCode === 'github_unauthorized'` 或消息含 `Sign in to GitHub`）显示 `SignInPrompt`；其它 `error` 显示 `Couldn't load items` + 错误信息 + `Try again`；`ready` 空集显示 `Nothing here` + `No items match "<view name>".`。
- 详情：`useIssueDetail` 本地状态；`loading` → `Loading…`；未登录 → `SignInPrompt`；`error` → `Couldn't load this issue. Please try again.` + `Back to issues` / `Try again`；缺参数 → `Issue details are unavailable.`；变更/评论失败在 header 的 `role="alert"` 中显示。
- 所有 `wsInvoke` 调用设置 `timeoutMs: 15000`。

## 5. 视图与路由约定

- `/issues` → `IssuesPage`：视图标签来自 `REPOSITORY_BUILT_IN_ISSUE_VIEWS`；搜索词拼接为 query 文本；`New issue` 打开对话框（仓库列表来自 `list_repositories`），创建成功跳转 `/issues/:number?repo=owner/repo`。
- `/:owner/:repo/issues` → `IssuesPage`：带 `repos=[owner/repo]` 过滤，`initialRepoFullName` 预选仓库；视图标签同样适用。
- `/issues/:number` → `IssueDetailPage`：`repo` 从 query string 读取（`?repo=acme%2Fdesktop`）；`/:owner/:repo/issues/:number` 时从嵌套路由参数读取，返回路径分别为 `/issues` 或 `/{owner}/{repo}/issues`。
- `/mywork/*`、`/inbox/*` 的页面与命令契约见 feat-06 更新后的文档。

## 6. 验证

```bash
npx tsc --noEmit -p shared
npx tsc --noEmit -p backend
npx tsc --noEmit -p frontend
```

> 并发工作区中其它成员文件可能存在独立 tsc 报错；本子系统文件（`backend/src/commands/workItems.ts`、`shared/src/domain/workItems.ts`、`frontend/src/features/workItems/**`、`frontend/src/pages/IssuesPage.tsx`、`frontend/src/pages/IssueDetailPage.tsx`）0 错误。

后端命令冒烟（内存库 + mock `globalThis.fetch` 模拟 GitHub REST，`tsx` 直接注册模块）已验证：无 token 时 `list_issues`/`get_issue` 抛 `github_unauthorized`；有 token 时 `list_issues` 全局搜索（q 为 `is:issue state:open assignee:tester label:"good first issue" crash`，过滤 PR 项、解析 `repository_url`、`total`/`hasMore`）、按仓库列表（state/assignee/labels/sort/direction 参数、剔除 PR、客户端过滤、Link next）、`get_issue`（issue + comments，404 → `not_found`）、`create_issue`、`update_issue_title`（冲突与成功）、`update_issue_body`、`issues_update`、`set_issue_labels`/`update_issue_labels`（PUT body）、`set_issue_assignees`、`close_issue`/`reopen_issue`、`create_issue_comment`/`delete_issue_comment`、`get_repo_assignees`（query 过滤）、`list_repo_labels`、别名 `issues_list`/`issues_get`/`issues_create`/`close_issue`、参数校验与事件广播；已确认不注册 `my_work_list`/`inbox_*`。

## 7. 已知差距

- 原版 bundle 的 issue 命令面还包括 `list_inbox_prs`、`list_inbox_issues`、`update_issue_comment`、`minimize_issue_comment`/`unminimize_issue_comment`、`set_issue_type`、`set_issue_milestone`、`set_issue_dependency`、`add_sub_issue`/`remove_sub_issue`/`reprioritize_sub_issue`、`set_close_issue_references`、`sub_issues_list`、`repo_issue_types`；本还原只实现 `list_inbox_issues`（含别名）及上表命令，`list_issues` 为重建侧别名。`list_repo_labels`、`update_issue`、`issues_*` 为重建侧扩展，不在原版 bundle 中。
- `list_issues` 单次只取一页（搜索 50 条 / 仓库 100 条），返回 `hasMore`，前端暂未做“加载更多”翻页。
- GitHub Search API 限流较严（30 req/min）；限流时返回 `github_rate_limited` 错误文案，前端显示在错误态，无自动降级。
- 详情页正文与评论按纯文本 `whitespace-pre-wrap` 显示，未接入 Markdown 渲染。
- 评论删除对所有评论显示 `Delete` 按钮（GitHub 会校验权限，非本人/维护者会返回 403 并显示错误）。
- 原版 issue 详情还包含 subtasks/dependencies、milestone、issue type、reactions、edit history 等未还原；标题/正文内联编辑未提供 UI（后端 `update_issue_title` / `update_issue_body` / `update_issue` 已可用）。
- Inbox 后端由 feat-06 改为真实通知驱动，原演示 `inbox_items` 种子已弃用。
