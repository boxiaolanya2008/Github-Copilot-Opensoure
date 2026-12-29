# 14 — Pull Requests 子系统

## 范围

- 共享契约：`shared/src/domain/pullRequests.ts`
- 后端命令：`backend/src/commands/pullRequests.ts`（自动被 `backend/src/index.ts` 加载）
- 前端 feature：`frontend/src/features/pullRequests/**`
- 页面：`frontend/src/pages/PullsPage.tsx`（`/pulls`、`/:owner/:repo/pulls`）、`frontend/src/pages/PullDetailPage.tsx`（`/pulls/:number/*`、`/:owner/:repo/pulls/:number/*`）

## 共享契约

`shared/src/domain/pullRequests.ts` 定义：

- 类型：`PullRequestState`（`open | draft | queued | merged | closed`）、`PullRequestCheckState`、`PullRequestReviewState`、`PullRequestMergeMethod`、`PullRequestReviewVerdict`、`PullRequestSummary`、`PullRequestDetail`、`PullRequestCheck`、`PullRequestComment`（含 `commentType: 'issue_comment' | 'review_comment'`、`path/line/resolved/outdated/replies`）、`PullRequestReview`、`PullRequestFile`、`PullRequestCommit`、`PullRequestLinkedIssue`、`PullRequestTour`、`PullRequestMergeability`、`PullRequestListParams/Response`、`CreatePullRequestInput`、`PullRequestChecksSummary`
- 常量：`PULL_REQUEST_COMMANDS`、`PULL_REQUEST_FILTER_PRESETS`、`PULL_REQUEST_REVIEW_LABELS`
- 纯函数：`reviewStateLabel`、`pullRequestStateLabel`、`summarizePullRequestChecks`、`checksPillView`、`pullRequestMergeBlockers`、`formatPullRequestRef`、`matchesPullRequestQuery`

所有字段 JSON 使用原版驼峰（`htmlUrl`、`headRef`、`baseRef`、`authorLogin`、`reviewDecision`、`mergeability`…），请求参数使用原版 snake_case（`owner`、`repo`、`number`、`head_ref`、`base_ref`、`commit_title`、`bypass_rules`）。

## 后端命令

存储：SQLite `records` 表，`collection = 'pull_requests'`，`id = '${owner}/${repo}#${number}'`，`data = PullRequestDetail JSON`。读取时对入库记录做归一化：既兼容本模块的完整 `PullRequestDetail`，也兼容 `backend/src/seed.ts` 与 `backend/src/github` 写入的 `{ author, headBranch, baseBranch, reviewers, checks, repositoryId }` 外部 schema（通过 `repositories` 集合解析 `repositoryId → owner/repo`，`checks` 的 `conclusion/status` 映射为 `SUCCESS/FAILURE/PENDING/...`，缺失的数组字段补空）；`writeRecord` 会定位并更新原始记录 id，避免同一 PR 产生重复行。仅当 `pull_requests` 集合为空时才写入 6 条内置种子 PR（与 `shared/src/mock/backendRecords.ts` 桥接的 8 条种子互斥，不会并存）：

| # | 仓库 | 状态 | 检查 | 评审 | 说明 |
|---:|---|---|---|---|---|
| 482 | github/copilot | open | success×3 | APPROVED | 含 unresolved review thread、replies、tour |
| 479 | github/copilot | open | failure+pending | CHANGES_REQUESTED | 合并被阻塞 |
| 472 | github/copilot | draft | success+skipped | — | 草稿 |
| 468 | github/copilot | merged | success×2 | APPROVED | 已合并 |
| 455 | github/copilot | closed | success+failure | CHANGES_REQUESTED | 已关闭 |
| 201 | microsoft/vscode | open | pending+action_required | REVIEW_REQUIRED | review requested |

注册时通过 `registry.has(type)` 跳过已被其他模块注册的同名命令（如 `get_inline_review_comments`），避免启动期 `Duplicate command registration` 中断后续命令注册。

命令表（规范名与别名共享同一 handler）：

| 规范命令 | 原版别名 | 参数 | 返回 |
|---|---|---|---|
| `pulls_list` | `list_pull_requests`、`list_inbox_prs` | `owner?`、`repo?`、`state?`、`query?` | `{ items: PullRequestSummary[], total }` |
| `pulls_get` | `pull_request_full`、`get_pull_request` | `owner/repo/number` 或 `id`、`repo_full_name` | `PullRequestDetail` |
| `pulls_create` | `create_pull_request` | `owner`、`repo`、`title`、`body?`、`head_ref?`、`base_ref?`、`draft?`、`labels?`、`reviewers?` | `PullRequestDetail`（全局递增 number） |
| `pulls_update` | `update_pull_request_title`、`update_pull_request_body` | `title?`、`body?`、`expected_title?`、`labels?`、`draft?`、`state?` | `PullRequestDetail` |
| `pulls_close` | `close_pull_request` | ref | `PullRequestDetail`（`state=closed`） |
| `pulls_reopen` | `reopen_pull_request` | ref | `PullRequestDetail`（`state=open`） |
| `pulls_merge` | `merge_pull_request`、`merge_pull_request_by_ref` | `method?`、`commit_title?`、`commit_message?`、`bypass_rules?` | `PullRequestDetail`（`merged=true`，追加 comment 与 commit） |
| `pulls_review` | `submit_pr_review`、`submit_direct_pr_review` | `verdict: APPROVE\|REQUEST_CHANGES\|COMMENT`、`body?` | `PullRequestDetail` |
| `pulls_add_comment` | `add_pr_review_comment` | `body`、`path?`、`line?` | `PullRequestComment`（`create_issue_comment` 归 R15 `workItems.ts`） |
| `pulls_reply_comment` | `create_pull_request_review_reply` | `comment_id`、`body` | `PullRequestReply` |
| `pulls_update_comment` | `update_pull_request_review_comment`、`edit_pr_review_comment` | `comment_id`、`body` | `PullRequestComment` |
| `pulls_delete_comment` | `delete_pull_request_review_comment` | `comment_id` | `{ id, deleted: true }` |
| `pulls_resolve_thread` | `resolve_review_thread` | `comment_id`、`resolved?` | `PullRequestComment` |
| — | `set_pull_request_reviewers` | `reviewers: string[]` | `PullRequestDetail` |
| — | `convert_pr_to_draft` / `mark_pr_ready_for_review` | ref | `PullRequestDetail` |
| — | `set_auto_merge` / `enable_auto_merge` / `disable_auto_merge` | `enabled?`、`method?` | `PullRequestDetail` |
| — | `get_pull_request_files` / `get_pull_request_commits` / `get_inline_review_comments` | ref | 数组 |
| — | `rerequest_pull_request_review`、`dismiss_pull_request_review` | `reviewer` / `review_id` | `PullRequestDetail` |

校验与错误码：

- 缺 number → `bad_request`；找不到 → `not_found`；标题/评论为空 → `bad_request`
- 编辑/删除他人评论 → `forbidden`；已合并/已关闭时合并、评审、草稿切换 → `conflict`
- `expected_title` 不匹配 → `conflict`（`Pull request change needs confirmation`）
- 合并阻塞（`pullRequestMergeBlockers`：`merge_conflicts`、`required_checks_failed`、`required_checks_pending`、`changes_requested`、`missing_approvals`）→ `merge_blocked`，除非 `bypass_rules: true`

广播事件复用原版名称：`pull_request_created`、`pr_created`、`pull_request_title_updated`、`pull_request_body_updated`、`pull_request_closed`、`pull_request_reopened`、`pull_request_merged`、`pr_merged`、`pull_request_review_updated`、`pr_review_submitted`、`pr_comment_added`、`pull_request_review_comment_updated`、`pull_request_review_comment_deleted`、`pull_request_review_reply_created`、`review_thread_state_updated`、`pull_request_reviewers_updated`、`pull_request_review_dismissed`、`pr_converted_to_draft`、`pr_marked_ready`、`auto_merge_enabled`、`auto_merge_disabled`。payload 含 `pullRequest`（summary）、`repoFullName`、`number`。

## 前端

`frontend/src/features/pullRequests/`：

- `api.ts` — 全部 `wsInvoke` 封装，命令常量取自 `PULL_REQUEST_COMMANDS`
- `store.ts` — `pullRequestsStore`（`createStore`/`useStore`）：列表、筛选（`filterState/query/owner/repo`）、详情缓存 `details[key]`、loading/error、操作 pending；`bindPullRequestEvents()` 监听服务端事件并刷新详情
- `PullRequestListView.tsx` — 页头 `Pull requests` + `Create pull request`，搜索框 `Search pull requests…`，状态页签 Open/Closed/Merged/All，预设过滤器 `Open pull requests` / `Review requested` / `Merged pull requests`，空态/错误态，创建对话框（支持草稿）
- `PullRequestDetailView.tsx` — `useParams` 取 `number`（及可选 `owner/repo`）；无法直接定位时回退到列表缓存/全量 `pulls_list` 查找；加载/错误/未找到态；标题内联编辑；描述编辑；状态操作（Convert to draft / Mark ready for review / Close pull request / Reopen pull request）；Copy link / Open on GitHub；页签 `Overview` / `Files` / `Tour`；时间线（评审、评论线程、ReviewComposer、评论输入）；Checks 卡片；合并卡片 + 阻塞原因；侧栏
- `MergeDialog.tsx` — 合并方式（`Create a merge commit` / `Squash and merge` / `Rebase and merge`）、commit title/message、阻塞列表、提交
- `ReviewComposer.tsx` — `Leave a comment on this pull request...`、`Review decision`（Comment/Approve/Request changes）、`Submit review`
- `PullRequestCommentThread.tsx` — 评论展示、回复（`Reply to this thread...`）、编辑、删除确认（`Delete comment?`）、Resolve/Unresolve、Outdated/Resolved 标记
- `PullRequestSidebar.tsx` — Reviewers / Assignees / Labels / Milestone / Linked issues / Commits
- `PullRequestFiles.tsx` — 文件摘要与 patch 行着色
- `ChecksPill.tsx`、`PullRequestStatusIcon.tsx`、`icons.tsx` — 原版检查胶囊 class/aria-label 结构、PR 状态图标与内联 SVG

页面：`PullsPage.tsx` 默认导出 `PullRequestListView`；`PullDetailPage.tsx` 默认导出 `PullRequestDetailView`。两者均不依赖壳层，直接使用原版工具类与 CSS 变量。

## 验收

- `npx tsc -p shared/tsconfig.json --noEmit` 中本域无错误
- `backend/src/commands/pullRequests.ts` 单独 `tsc --strict` 通过；tsx 内存 SQLite 冒烟：列表 6 条、详情含 checks/comments、创建→合并、评审、评论、阻塞合并（`merge_blocked`）均通过
- `frontend/src/features/pullRequests/**`、`pages/PullsPage.tsx`、`pages/PullDetailPage.tsx` 无 tsc 错误
- 路由由 redo-02 在 `frontend/src/router/routes.tsx` 挂载：`/pulls`（PullsPage）、`/pulls/:number/*`（PullDetailPage）以及仓库嵌套 `pulls` / `pulls/:number/*`

## 已知限制

- 不连接真实 GitHub API；数据来自本地 SQLite 种子与写操作
- 未实现 Issue 共用视图、Agent merge 执行、真实 merge queue、Tour 生成/共享、图片上传与富文本、diff 行级评论创建
- 见 `docs/research/14-pulls.md` 第 6 节。
