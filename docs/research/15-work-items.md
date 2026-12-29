# 15 — Issues / My Work / Inbox 调研（redo-15）

来源：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。以下结论均来自原版 chunk 的字符串、JSX 产物和已复制的原版 CSS。

## 1. 分析的原版 chunk

| Chunk | 作用 | 关键结论 |
|---|---|---|
| `IssueOverviewContent-*.js` | 嵌入式 Issue 概览 | 空态文案 `Issue details are unavailable.`；订阅键 `issue-overview:${scopeId}:${number}`；刷新事件 `refresh_resource` (`resource_type: "issue"`) |
| `MyWorkInboxView-rOcP-uXx.js` | My work / 仓库 work items 列表（核心） | 视图标签 `My work filters`、`New view`、视图菜单 `Edit` / `Duplicate` / `Reorder views` / `Delete`；`data-testid="my-work-filter-bar"`、`aria-label="My work filters"`；行属性 `data-inbox-item-row`、`data-inbox-item-kind=issue|pr`、`data-inbox-item-key="${repoFullName}#${number}"`、`data-github-read-tracking`；空态/错误/加载文案；`data-inbox-item-row, tbody > tr[data-row-link]` 键盘导航选择器 |
| `MyWorkDashboardLayout-CCMNPqlh.js` | 列表 + 详情分栏 | 容器 `relative flex min-h-0 min-w-0 flex-1 overflow-hidden`；列表 `flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden`；详情 `data-testid="my-work-detail-pane"` |
| `MyWorkDetailPane-D4ieOzy5.js` | 详情窗格 | 区域标签：`Issue details` / `Pull request details` / `Security alert details` / `Item details` |
| `MyWorkDashboardActions-C-liUtmH.js` | My work 顶栏 / 视图切换 / 删除确认 | 顶栏 `flex shrink-0 items-center gap-2 px-3 py-1` + `min-w-0 flex-1 truncate text-body-ui font-medium`；动作容器 `flex shrink-0 items-center justify-end gap-1`；删除确认 `Delete view?` / `Permanently deletes <name>. This can't be undone.` / `Don't ask again when deleting views` / `Cancel` / `Delete view` |
| `MyWorkSectionRoute-Ct_R_1Kq.js` | `/mywork/*` 路由 | 无路由映射时重定向；`My work requires app services.` |
| `MyWorkSelectionToolbar-BoUVZrSX.js` + `SelectionActionBar-Ciu8sRxV.js` + `useSelectionActionBar-CEWV_DeZ.js` | 多选操作条 | `role="group" aria-label="Selection actions"`；`${n} item(s) selected`；按钮 `Actions` / `Clear`；容器 `rounded-large border border-default surface-floating py-1.5 pr-1.5 pl-4 shadow-floating-medium`；外层 `pointer-events-none absolute bottom-6 left-1/2 z-50 -translate-x-1/2`；Esc 清空选择 |
| `RepositoryWorkItemsRoute-BLRVUaFG.js` | 仓库内 issues/pulls 列表 | `Loading repository...`；`New issue` 按钮；scope `{kind:'repository', projectId, accountId, itemType}` |
| `RepositoryWorkItemDetailRoute-6nFBP7K2.js` | 仓库内详情 | `Loading Dashboards...`；返回标签 `Issues` / `Pull requests` |
| `RepositoryNewIssueAction-DXMSeXXo.js` | `New issue` 动作 | 按钮 `size: small variant: default`，文案 `New issue`，打开 `create-issue-dialog` |
| `create-issue-dialog-DHeI9mYu.js` | 新建 Issue 对话框 | 标题 `Create new issue in ${repo}`；字段 `Repository` / `Add a title` / `Add a description`（optional）/ `Assignee`（optional）；占位 `Title`、`Type your description here...`、`Search assignees...`；状态 `Loading assignees...`、`Searching assignees...`、`No assignees found`；`@me` 解析失败 `Unable to resolve "@me" to your GitHub login.`；错误 `Failed to create issue` + `Something went wrong.`；底部 `Start Copilot session`、`Create more`、`Cancel`、`Create` / `Creating...`（`mod+enter`）；放弃确认 `Discard unsaved changes?` / `Your issue draft will be lost.` / `Keep editing` / `Discard`；本地记住上次仓库 key `create-issue-last-repo` |
| `SharedItemActionsMenu-BtY5U6as.js` | 通用操作菜单 | 菜单项 `Title` / separator / icon |
| `sessionInboxStore-34lQR2Z5.js` | 会话 Inbox 本地持久化 | 存储键 `github-inbox-nudge` v3；保留 `resolvedItems`、`presentations`、`reportedRunIds`；上限 50 条 |
| `cloudProjectInbox-JCAY9VLq.js` | Needs you / Inbox 行模型 | 类型标签：`Approval needed`、`Failing check`、`Question`、`Missing secret`、`Waiting on a dependency`；按钮 `Approve` / `Deny`；`display.kindLabel`（`Approval`、`Question`、`Permission`、`Blocked`...）；来源 `An automation` / `An API token` / `You` / `GitHub` |
| `ActivityTicker-gwpex6Wx.js` | 行 aria 模板与行 CSS 命名 | `Select ${title} #${number}`、`${title} #${number}, ${status} issue.`；`data-inbox-compact-author-description`；`_listRow_cnftv_1`、`_boardCard_cnftv_43`、`_boardTimestamp_cnftv_3`（`ActivityTicker-DW8PNh-p.css`）；`Couldn't load items`、`Recheck access`、`Loading…`、`Load more`、`The work item is no longer available.`、`Copy link`、`View session`、`New session`、`Set status` |
| `issue-label-46BJytEa.js` | Label 标签 | 20 色命名调色板（auburn/blue/brown/coral/cyan/gray/green/indigo/lemon/lime/olive/orange/pine/pink/plum/purple/red/teal/yellow），按 RGB 最近距离映射；chip 基础类 `inline-flex min-h-5 items-center rounded-full px-2 py-0 whitespace-nowrap align-middle text-body-small font-semibold` + `bg-label-{color}-rest text-label-{color}-rest` |
| `inboxItemStatus-BTYGJ_Jr.js` | PR/Issue 状态 | 状态键 open/closed/merged/queued/draft；检查 `Passed`/`Failed`/`Running`/`Unavailable` |
| `RepositoryHeader-HvdQFXY4.js` | 仓库内置视图 | issue 内置：`Open issues`（`state:open`）、`Assigned to me`（`state:open assignee:@me`）、`Closed issues`（`state:closed`）；PR 内置：`Open pull requests`、`Review requested`、`Merged pull requests` |
| `useWebSocketTransport-B_zITPWP.js` / `store-BUnuLOjE.js` / `PullRequestDetailView-Bat20_JB.js` | My work 内置视图与 Issue 详情命令 | 内置视图：`Assigned to me`（`state:open assignee:@me`）、`Created by me`（`state:open author:@me`）、`Mentioning me`（`state:open mentions:@me`）、`Done`（`state:closed assignee:@me`）；详情文案 `Close issue` / `Reopen issue` / `Close with comment` / `Add a comment` / `Leave a comment` / `Comment` / `Commenting...` / `Post comment` / `No comments yet` / `Couldn't load this issue. Please try again.` / `This title changed after you started editing. Refresh it before re-applying your edit.` / `Failed to update labels` / `Failed to update assignees` |
| `OwnerPage-2ZCw1pyX.js` | Owner/用户页（仅参考） | 不在 R15 页面路由内，未实现 |

## 2. 原版 WS 命令（snake_case，逐字来自 bundle）

| 命令 | 参数（原版） | 响应/事件 |
|---|---|---|
| `list_inbox_issues` | `repos`, `query`, `quick_open`, `request_id`, `account_id`, `global_search`, `include_closed` | issue 列表（含 `repoFullName` / `number` / `title` / `state` / `authorLogin` / `labels` / `assignees` / `commentCount` / `updatedAt` 等） |
| `get_issue` | `owner`, `repo`, `number`, `account_id`, `request_id`, `include_dependencies` | issue 详情（body、comments、htmlUrl...） |
| `create_issue` | `owner`, `repo`, `account_id`, `title`, `body`, `assignees`, `labels`, `is_sub_issue`, `request_id` | `{ issue }` + 事件 `issue_created`（`issue.htmlUrl`、`issue.number`） |
| `update_issue_title` | `owner`, `repo`, `number`, `title`, `expected_title`, `account_id` | `{ issue }` |
| `update_issue_body` | `owner`, `repo`, `number`, `body`, `expected_body`, `account_id` | `{ issue }` |
| `set_issue_labels` | `owner`, `repo`, `number`, `labels`, `entity_type` | `{ issue }` |
| `set_issue_assignees` | `owner`, `repo`, `number`, `assignees`, `entity_type` | `{ issue }` |
| `close_issue` | `owner`, `repo`, `number`, `state_reason`, `duplicate_issue_id`, `entity_type` | `{ issue }` + 事件 `issue_closed` |
| `reopen_issue` | `owner`, `repo`, `number`, `entity_type` | `{ issue }` + 事件 `issue_reopened` |
| `create_issue_comment` | `owner`, `repo`, `number`, `body`, `entity_type` | `{ comment, issue }` |
| `delete_issue_comment` | `owner`, `repo`, `number`, `comment_id` | `{ issue }` |
| `get_repo_assignees` | `owner`, `repo`, `account_id`, `query` | assignee 列表 |

命令名同时出现在 `store-BUnuLOjE.js` 的命令面板注册项中（如 `issue.create` 快捷键）。

T19 复核补充（grep 全部 assets）：原版 bundle 中实际出现的 issue/inbox 相关命令为 `list_inbox_issues`、`list_inbox_prs`、`get_issue`、`create_issue`、`update_issue_title`、`update_issue_body`、`update_issue_comment`、`delete_issue_comment`、`minimize_issue_comment`、`unminimize_issue_comment`、`set_issue_labels`、`set_issue_assignees`、`close_issue`、`reopen_issue`、`set_issue_type`、`set_issue_milestone`、`set_issue_dependency`、`add_sub_issue`、`remove_sub_issue`、`reprioritize_sub_issue`、`set_close_issue_references`、`sub_issues_list`、`repo_issue_types`、`create_issue_comment`、`get_repo_assignees`。原版**没有** `mywork_list` / `my_work_list` / `inbox_list` / `inbox_mark_read` / `inbox_mark_all_read` / `inbox_respond`、`list_issues`、`list_repo_labels`、`update_issue`、`issues_*`；My work 列表由前端 inbox store 基于 `list_inbox_issues`/`list_inbox_prs` 与 GitHub notifications 聚合。重建侧保留 `mywork_list` / `inbox_*` 聚合命令属于有意差异（真实 GitHub REST 聚合），在 `docs/subsystems/15-inbox-mywork.md` 已记录。

## 3. 搜索语法（原版 query token）

`state:open|closed`、`is:open|closed`、`assignee:@me|<login>`、`author:@me|<login>`、`mentions:@me|<login>`、`label:<name>`、`sort:updated|created|comments`、`order:asc|desc`，其余裸词按标题/仓库/标签文本匹配。`@me` 解析为当前默认用户（本还原实现为 `octocat`，原版由登录账户决定）。

## 4. 命名重设计

- 共享类型：`IssueSummary` / `IssueDetail` / `IssueComment` / `IssueLabel` / `SavedWorkView` / `InboxItem` / `InboxListResult` / `MyWorkListResult` 等集中定义在 `shared/src/domain/workItems.ts`，命令常量 `WORK_ITEM_COMMANDS`。
- 后端：`backend/src/commands/workItems.ts`，`registerCommands(registry, { db, broadcast })`，SQLite `records` 三集合 `issues` / `work_items` / `inbox_items`。
- 前端：`features/workItems/*`（列表/详情/新建对话框/store/格式化/标签色）、`features/myWork/*`（视图标签、自定义视图持久化、Inbox hook）、四个页面。
- 界面 class 名与文案保持原版逐字（Tailwind 工具类来自原版 `App-qt0aIhk0.css`，行高亮命名 `_listRow_cnftv_1` 来自 `ActivityTicker-DW8PNh-p.css`，dialog `pixel-center z-dialog`、`surface-overlay`、`selection-action-bar` 相关工具类均复用原版 CSS）。
