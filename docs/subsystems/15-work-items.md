# 15 — Work Items 子系统（Issues / My Work / Inbox）

负责成员：redo-15。范围：Issue 列表与详情、My work 视图与多选操作条、Needs you / Inbox 待办处理。

## 1. 模块地图

| 路径 | 职责 |
|---|---|
| `shared/src/domain/workItems.ts` | 共享类型、命令常量 `WORK_ITEM_COMMANDS`、query 解析/过滤/排序（`parseIssueQuery` / `matchesIssueFilter` / `filterAndSortIssues`）、内置视图 `BUILT_IN_MY_WORK_VIEWS` / `REPOSITORY_BUILT_IN_ISSUE_VIEWS`、Inbox 标签表 `INBOX_KIND_LABELS`、`githubAvatarUrl` / `issueKey` / `issueHtmlUrl` |
| `backend/src/commands/workItems.ts` | 自动加载的命令模块：导出 `registerCommands(registry, { db, broadcast })`；SQLite `records` 集合 `issues`、`work_items`、`inbox_items` 种子与持久化 |
| `frontend/src/features/workItems/workItemsStore.ts` | `createStore` 列表状态（`status` / `issues` / `total` / `error` / `views` / `query` / `counts`），`loadIssues` / `loadWorkViews` / `loadRepositoryNames` |
| `frontend/src/features/workItems/useIssues.ts` | `useIssueList(query)`（自动加载 + 监听 `issue_created|issue_updated|issue_closed|issue_reopened|issue_comment_created` 刷新）；`useIssueDetail(owner, repo, number)` |
| `frontend/src/features/workItems/IssueListView.tsx` | 三态列表（Loading… / Couldn't load items + Try again / Nothing here），`IssueRow` 渲染 |
| `frontend/src/features/workItems/IssueRow.tsx` | 原版行属性 `data-inbox-item-row` / `data-inbox-item-kind="issue"` / `data-inbox-item-key` / `data-github-read-tracking`、`_listRow_cnftv_1`、状态图标 aria、标签、评论数、作者头像、可选选择框 |
| `frontend/src/features/workItems/IssueDetailView.tsx` | Issue 详情：面包屑、标题、状态 pill、`Close issue` / `Reopen issue`、正文、评论列表（空态 `No comments yet`）、评论 composer（`Add a comment` / `Comment` / `Commenting...`，`mod+enter` 提交）、错误重试、不可用态 `Issue details are unavailable.` |
| `frontend/src/features/workItems/CreateIssueDialog.tsx` | 原版新建 Issue 对话框：`Create new issue [in repo]`、Repository / Add a title / Add a description / Assignee（`Search assignees...`）、`Create more`、`Cancel`、`Create` / `Creating...`、失败 banner、放弃确认、记住 `create-issue-last-repo` |
| `frontend/src/features/workItems/IssueLabelChip.tsx` + `labelColors.ts` | 原版 20 色标签调色板最近色映射，`bg-label-{color}-rest text-label-{color}-rest` chip |
| `frontend/src/features/workItems/format.ts` | 相对时间、状态文案 `Open`/`Closed`、aria 模板 `${title} #${number}, ${Open|Closed} issue.`、错误文本 |
| `frontend/src/features/myWork/myWorkViews.ts` | 服务端视图 + 本地自定义视图（localStorage `github-my-work-views`）合并，`createView` / `deleteView` |
| `frontend/src/features/myWork/WorkViewTabs.tsx` | 原版视图标签条：`role="tablist"`、`aria-label="My work filters"`、`data-testid="my-work-filter-bar"`、`role="tab"`、`data-unsaved`、`New view` 图标按钮 + `Filter name` 输入 |
| `frontend/src/features/myWork/useInbox.ts` | Inbox 状态与命令封装：加载、`inbox_respond`、`inbox_mark_read`，监听 `inbox_item_resolved` / `inbox_updated` |
| `frontend/src/pages/IssuesPage.tsx` | `/issues`：标题 `Issues`、`New issue`、仓库内置视图标签（Open issues / Assigned to me / Closed issues）、搜索 `Search issues…`、列表、新建对话框后跳转详情 |
| `frontend/src/pages/IssueDetailPage.tsx` | `/issues/:number?repo=owner/repo`：读取路由参数调用 `IssueDetailView` |
| `frontend/src/pages/MyWorkPage.tsx` | `/mywork/*`：标题 `My work`、计数摘要、视图标签（内置 Assigned to me / Created by me / Mentioning me / Done + 自定义）、多选与底部 Selection actions 条（`Actions` → Copy link、`Clear`）、新建 Issue |
| `frontend/src/pages/InboxPage.tsx` | `/inbox/*`：标题 `Needs you` + 未读数、`Mark all as read`；卡片展示 kindLabel / 标题 / 详情 / 仓库+编号 / 会话名 / 相对时间；权限项 `Approve` / `Deny`，问题项 choices + `Reply` 自由输入 + `Skip`，逐项 `Mark as read`，已解决态显示 Approved/Denied/Skipped/Answered |

四个页面均为默认导出组件；只用 `wsInvoke` from `@/protocol/client`、`createStore/useStore` from `@/lib/store`，不依赖其他成员的内部模块。

## 2. 后端命令契约

所有命令通过 `registry.register` 注册，参数/返回为 snake_case 命令面：

| 命令 | 入参 | 返回 |
|---|---|---|
| `list_inbox_issues` | `{ query?, repos?, owner?, repo?, include_closed?, account_id?, request_id? }` | `{ issues: IssueSummary[], total, hasMore }` |
| `get_issue` | `{ owner, repo, number, account_id?, include_dependencies?, request_id? }` | `IssueDetail`（不存在时抛 `not_found`：`Couldn't load this issue. Please try again.`） |
| `create_issue` | `{ owner, repo, title, body?, assignees?, labels?, is_sub_issue?, account_id?, request_id? }` | `{ issue: IssueSummary & { htmlUrl, body } }`，广播 `issue_created` |
| `update_issue_title` | `{ owner, repo, number, title, expected_title? }` | `{ issue }`，乐观并发冲突抛 `conflict`（`This title changed after you started editing. Refresh it before re-applying your edit.`），广播 `issue_updated` |
| `update_issue_body` | `{ owner, repo, number, body, expected_body? }` | `{ issue }`，冲突文案 `This issue changed after you started editing. Refresh it before re-applying your edit.` |
| `set_issue_labels` | `{ owner, repo, number, labels: string[] | {name}[] }` | `{ issue }` |
| `set_issue_assignees` | `{ owner, repo, number, assignees: string[] }` | `{ issue }` |
| `close_issue` | `{ owner, repo, number, state_reason?, duplicate_issue_id?, entity_type? }` | `{ issue }`，广播 `issue_closed` |
| `reopen_issue` | `{ owner, repo, number, entity_type? }` | `{ issue }`，广播 `issue_reopened` |
| `create_issue_comment` | `{ owner, repo, number, body }` | `{ comment, issue }`，广播 `issue_comment_created` |
| `delete_issue_comment` | `{ owner, repo, number, comment_id }` | `{ issue }` |
| `get_repo_assignees` | `{ owner, repo, query? }` | `RepoAssignee[]`（含 `copilot-swe-agent[bot]`，`isCopilot: true`） |
| `my_work_list` | `{}` | `{ views: SavedWorkView[], counts: { open, closed, unread, total, assigned } }` |
| `inbox_list` | `{}` | `{ items: InboxItem[], unread, total }`（按 `createdAt` 倒序） |
| `inbox_respond` | `{ id, kind: 'permission'|'choice'|'freeform'|'skip', approved?, choice?, text? }` | `{ item }`（标记 `read`/`resolved`，广播 `inbox_item_resolved`；空回答抛 `bad_request`；重复处理抛 `conflict`） |
| `inbox_mark_read` | `{ id? , ids? }`（均缺省 → 全部） | `InboxListResult`，广播 `inbox_updated` |
| 兼容别名 | `issues_list` → `list_inbox_issues`；`issues_get` → `get_issue`；`issues_create` → `create_issue`；`issues_update`（按 `title/body/labels/assignees/state` 部分更新）；`issues_close` → `close_issue` |

默认用户（`@me` / 作者 / 评论者）：`DEFAULT_VIEWER_LOGIN = 'octocat'`。

## 3. 数据与种子

SQLite 通用 `records(collection, id, data, updated_at)`（`backend/src/db.ts`）：

- 种子来源统一为 redo-38 的桥接数据 `shared/src/mock/backendRecords.ts`（`createIssueSeedRows` / `createWorkItemSeedRows` / `createInboxItemSeedRows`），集合为空时才写入，不再自带第二套演示数据：
- `collection = 'issues'`，`id = "owner/repo#number"`，`data = IssueDetail`。12 条（`octocat/hello-world` #4-#7、`octocat/copilot-desktop` #8/#10/#11/#13/#15/#16、`github/hub` #25/#26），10 条 open / 2 条 closed，标签 `{name,color}`，含 comments；`@me` = `octocat`。
- 兼容 `backend/src/seed.ts` 尚可能写入的同集合旧格式 issue（`{ id: "issue_...", repositoryId, author, labels: string[], commentCount }`，评论在 `issue_comments` 集合）：`readAllIssues` + `normalizeStoredIssue` 在读取时统一归一化为 `IssueDetail`（经 `repositories` 解析 `owner/repo`、字符串标签映射为 `{ name, color }`、`author` → `authorLogin`、`issue_comments` 合并为 `comments`、补全 `htmlUrl`/`stateReason`/`closedAt`/`unread`）；写操作回写原记录 id，不再产生重复记录。前端 `toIssueLabel` / `parseHex` 同样容忍字符串标签与缺失颜色，避免 label 渲染崩溃。
- `collection = 'work_items'`，`id = view.id`，`data = SavedWorkView`：桥接 6 个视图（issue 4 个：`section-issues-assigned|created|mentioning|done`，pull_request 2 个）；`my_work_list` 只返回 `itemType === 'issue'` 的视图，避免 PR 视图出现在 My work 标签条。
- `collection = 'inbox_items'`，`id = item.id`，`data = InboxItem`：桥接 7 条（approval、failing_check、question、missing_secret、dependency、permission ×2），其中 1 条已 resolved；permission 选项为 `Allow once` / `Allow …` / `Deny`，前端按 id/label 判定通过（`approve` / `allow*` / `Approve` / `Allow*` 视为批准）。

写操作均落库并 `broadcast` 对应事件，前端订阅事件后自动刷新列表/详情/Inbox。

前端顶栏与搜索框在 `IssuesPage` 复用 `@/components/ui` 的 `Button`（`size="small"`）与 `SearchInput`（带清除按钮）。

## 4. 前端状态与三态

- 列表：`workItemsStore.status` ∈ `idle | loading | ready | error`。`loading` 显示 `Loading…`；`error` 显示 `Couldn't load items` + 错误信息 + `Try again`；`ready` 空集显示 `Nothing here` + `No items match "<view name>".`（无视图名时 `Items matching this filter will appear here.`）。
- 详情：`useIssueDetail` 本地状态；`loading` → `Loading…`；`error` → `Couldn't load this issue. Please try again.` + `Back to issues` / `Try again`；缺参数 → `Issue details are unavailable.`；命令/评论失败在表单上方/底部显示错误。
- Inbox：`useInbox` 状态 `loading | ready | error`，空态 `Nothing here` / `No items need your attention.`；单条响应失败在卡片内 `role="alert"` 显示。
- 所有 `wsInvoke` 调用设置 `timeoutMs: 8000`，避免后端未启动时 30s 挂起。

## 5. 视图与路由约定

- `/issues` → `IssuesPage`：视图标签来自 `REPOSITORY_BUILT_IN_ISSUE_VIEWS`；搜索词拼接为 query 文本；`New issue` 打开对话框，创建成功跳转 `/issues/:number?repo=owner/repo`。
- `/issues/:number` → `IssueDetailPage`：`repo` 从 query string 读取（`?repo=acme%2Fdesktop`）。
- `/mywork/*` → `MyWorkPage`：当前视图 id 同步到 `?view=`；多选状态按 `repoFullName#number` 管理；`Actions` 菜单 `Copy link` 复制所选 issue 的 GitHub 链接。
- `/inbox/*` → `InboxPage`：加载即展示全部条目，`Mark all as read` / 逐条 `Mark as read` / 回答或审批。

## 6. 验证

```bash
cd shared && npx tsc --noEmit
cd backend && npx tsc --noEmit
cd frontend && npx tsc --noEmit
```

> 工作区并发期间其他成员文件存在独立 tsc 报错（如 `shared/src/domain/flags.ts`、`backend/src/commands/repositories.ts`、`frontend/src/stores/featureFlagStore.ts` 等），本子系统文件无 tsc 报错。

后端命令冒烟（内存库，直接注册模块）：`list_inbox_issues`（all / `state:open assignee:@me` / `state:closed` / `mentions:@me`）、`get_issue`、`create_issue`、`update_issue_title`（含冲突）、`set_issue_labels`、`create_issue_comment`、`close_issue`、`reopen_issue`、`get_repo_assignees`、`my_work_list`、`inbox_list`、`inbox_respond`（permission / freeform）、`inbox_mark_read`、别名 `issues_list` 均通过；事件序列 `issue_created, issue_updated, issue_updated, issue_comment_created, issue_closed, issue_reopened, inbox_item_resolved, inbox_item_resolved, inbox_updated`。

## 7. 已知差距

- 路径约定 `/issues/:number?repo=acme%2Fdesktop` 与 `/issues` 为全局列表，不实现仓库嵌套路由（RepoLayout 属 redo-16）；仓库内内置视图在全局 `/issues` 以标签提供。
- 原版 `list_inbox_issues` 的分页/窗口式未读搜索（`searching for more unread` 状态）、看板 `board` 布局、列设置（`Column widths/order/visibility`）、AI 过滤器、拖拽排序视图未实现；列表一次性返回全部匹配项（`hasMore: false`）。
- 原版 issue 详情还包含 subtasks/dependencies、milestone、issue type、reactions、edit history 等；本还原实现核心字段与评论流。
- 原版 Markdown 渲染（redo-26）未接入，正文按纯文本 `whitespace-pre-wrap` 显示。
- 原版视图编辑弹窗（`Filter actions` / `Save to this view` / `Save as new view` / `Revert to default`）仅保留视图标签与新建能力，未实现完整编辑面板与删除确认弹窗。
- 原版 Inbox 是会话（session）级 elicitation/permission 流（`sessionInboxStore`、`cloudProjectInbox`）；本还原用后端 `inbox_items` 种子与 REST 式命令还原 Needs you 界面与响应交互。
