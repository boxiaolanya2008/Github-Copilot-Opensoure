# 14 — Pull Requests 子系统（真实 GitHub REST）

## 范围

- 共享契约：`shared/src/domain/pullRequests.ts`
- 后端命令：`backend/src/commands/pullRequests.ts`（由 `backend/src/index.ts` 自动加载）
- 前端 feature：`frontend/src/features/pullRequests/**`
- 页面：`frontend/src/pages/PullsPage.tsx`（`/pulls`、`/:owner/:repo/pulls`）、`frontend/src/pages/PullDetailPage.tsx`（`/pulls/:number/*`、`/:owner/:repo/pulls/:number/*`）

所有数据来自真实 GitHub REST/GraphQL，经 `backend/src/github/client.ts` 的 `getGithubClient({ db })` 发起：自动带 active account token、`Accept: application/vnd.github+json`、`X-GitHub-Api-Version: 2022-11-28`、`User-Agent`；无 token 或 401 抛 `GithubApiError`（`code: github_unauthorized`，消息 `Sign in to GitHub to continue`）。本模块不再读写 `records` 表，也没有任何演示种子/回退数据。

## 共享契约

`shared/src/domain/pullRequests.ts` 定义：

- 类型：`PullRequestState`（`open | draft | queued | merged | closed`）、`PullRequestCheckState`、`PullRequestReviewState`、`PullRequestMergeMethod`、`PullRequestReviewVerdict`、`PullRequestSummary`、`PullRequestDetail`（含 `viewerLogin`、`viewerCanUpdate`、`mergeability`、`tour`、`autoMergeRequest`）、`PullRequestCheck`、`PullRequestComment`、`PullRequestReview`、`PullRequestFile`、`PullRequestCommit`、`PullRequestLinkedIssue`、`PullRequestMilestone`、`PullRequestListParams/Response`、`CreatePullRequestInput`、`PullRequestChecksSummary`
- 常量：`PULL_REQUEST_COMMANDS`（含 `createIssueComment`）、`PULL_REQUEST_FILTER_PRESETS`、`PULL_REQUEST_REVIEW_LABELS`
- 纯函数：`reviewStateLabel`、`pullRequestStateLabel`、`summarizePullRequestChecks`、`checksPillView`、`pullRequestMergeBlockers`、`formatPullRequestRef`、`matchesPullRequestQuery`

字段为原版驼峰；请求参数沿用原版 snake_case（`owner`、`repo`、`number`/`issue_number`、`head_ref`、`base_ref`、`commit_title`、`commit_message`、`expected_title` 等）。

## 后端：REST / GraphQL 映射

| 命令（规范名 + 别名） | GitHub 调用 | 返回 |
|---|---|---|
| `pulls_list` / `list_pull_requests` | 有 `query` → `GET /search/issues?q=<query> is:pr [repo:o/r] [is:state]`；按 repo → `GET /repos/{o}/{r}/pulls?state&sort=updated&direction=desc&per_page`；全局 → `GET /issues?filter&state&sort=updated&per_page` 且只保留含 `pull_request` 的条目 | `{ items: PullRequestSummary[], total }` |
| `list_inbox_prs` | 同上，默认 `query = is:open review-requested:@me` | `{ items, total, pullRequests }` |
| `pulls_get` / `get_pull_request` / `pull_request_full` | `GET /repos/{o}/{r}/pulls/{n}` + `pulls/{n}/files` + `pulls/{n}/reviews` + `issues/{n}/comments` + `pulls/{n}/comments` + `pulls/{n}/commits` + `commits/{headSha}/check-runs` + `commits/{headSha}/status`（并行；只读子请求 403/404 等降级为空数组，401 仍抛出） | `PullRequestDetail` |
| `pulls_create` / `create_pull_request` | `POST /repos/{o}/{r}/pulls {title, head, base, body, draft}`，再按需 `POST /issues/{n}/labels`、`POST /pulls/{n}/requested_reviewers`，随后拉详情 | `PullRequestDetail` |
| `pulls_update` / `update_pull_request_title` / `update_pull_request_body` | `GET pulls/{n}`（校验 `expected_title`，不符 → `conflict`）→ `PATCH /pulls/{n} {title?, body?, state?}`；`labels` → `PUT /issues/{n}/labels`；`draft` → GraphQL `convertPullRequestToDraft` / `markPullRequestReadyForReview` | `PullRequestDetail` |
| `pulls_close` / `close_pull_request`、`pulls_reopen` / `reopen_pull_request` | `PATCH /repos/{o}/{r}/pulls/{n} {state: closed\|open}` | `PullRequestDetail` |
| `pulls_merge` / `merge_pull_request` / `merge_pull_request_by_ref` | `PUT /repos/{o}/{r}/pulls/{n}/merge {merge_method, commit_title?, commit_message?, sha?}`；405/409 → `merge_blocked` | `PullRequestDetail` |
| `pulls_review` / `submit_pr_review` / `submit_direct_pr_review` | `POST /repos/{o}/{r}/pulls/{n}/reviews {body, event: COMMENT\|APPROVE\|REQUEST_CHANGES}`；`COMMENT` 必须有正文 | `PullRequestDetail` |
| `pulls_add_comment` / `create_issue_comment` | 带 `path`+`line` → `POST /pulls/{n}/comments {body, commit_id, path, line, side}`；否则 `POST /issues/{n}/comments {body}` | `PullRequestComment` |
| `add_pr_review_comment` | `POST /pulls/{n}/comments`（要求 `path`、`line`，`commit_id` 取 PR head sha） | `PullRequestComment` |
| `pulls_reply_comment` / `create_pull_request_review_reply` | 先 `POST /pulls/comments/{id}/replies`；404 时回落 `POST /issues/{n}/comments` | 回复对象 |
| `pulls_update_comment` / `update_pull_request_review_comment` / `edit_pr_review_comment` | `PATCH /issues/comments/{id}`，404 时 `PATCH /pulls/comments/{id}` | `PullRequestComment` |
| `pulls_delete_comment` / `delete_pull_request_review_comment` | `DELETE /issues/comments/{id}`，404 时 `DELETE /pulls/comments/{id}` | `{ id, deleted: true }` |
| `pulls_resolve_thread` / `resolve_review_thread` | GraphQL 查询 `reviewThreads` 按首条评论 `databaseId` 找到 thread id → `resolveReviewThread` / `unresolveReviewThread` | `PullRequestComment`（`resolved` 已更新） |
| `set_pull_request_reviewers` | `DELETE`/`POST /pulls/{n}/requested_reviewers` 做差量替换 | `PullRequestDetail` |
| `convert_pr_to_draft`、`mark_pr_ready_for_review` | GraphQL `convertPullRequestToDraft` / `markPullRequestReadyForReview`；已合并/已关闭 → `conflict` | `PullRequestDetail` |
| `set_auto_merge` / `enable_auto_merge` / `disable_auto_merge` | GraphQL `enablePullRequestAutoMerge` / `disablePullRequestAutoMerge` | `PullRequestDetail` |
| `get_pull_request_files` / `get_pull_request_commits` / `get_inline_review_comments` | 拉详情后取 `files` / `commits` / `commentType === 'review_comment'` 的评论 | 数组 |
| `rerequest_pull_request_review` | `POST /pulls/{n}/requested_reviewers {reviewers:[login]}` | `PullRequestDetail` |
| `dismiss_pull_request_review` | `PUT /pulls/{n}/reviews/{review_id}/dismissals {message}` | `PullRequestDetail` |

归一化规则：

- 状态：`merged_at` → `merged`；`state=closed` → `closed`；`draft=true` → `draft`；否则 `open`。
- 评审结论 `reviewDecision`：按作者取最新决定性评审（`APPROVED` / `CHANGES_REQUESTED` / `DISMISSED`）；有 `CHANGES_REQUESTED` → `CHANGES_REQUESTED`，否则有 `APPROVED` → `APPROVED`，否则有请求中的评审人 → `REVIEW_REQUIRED`，否则 `null`。
- 检查：check-runs（`status=completed` 映射 conclusion，未完成 → `PENDING`）与 commit statuses（`success/failure/error/pending/expected`）合并；checks 接口无权限时为空（前端显示 `Checks unavailable`）。
- 合并可行性：`mergeable` → `MERGEABLE/CONFLICTING/UNKNOWN`，`mergeable_state` → `CLEAN/BLOCKED/DIRTY/BEHIND/UNSTABLE/UNKNOWN`；再按 `pullRequestMergeBlockers` 规则叠加 `blockers`（冲突、检查失败/运行中、changes requested、缺少审批、draft）。
- `viewerCanUpdate`：active account 登录名等于 PR 作者；`viewerLogin` 回传登录名供评论归属判断。
- 评论 id 保留 GitHub 数字 id 字符串；review comment 的 `in_reply_to_id` 归并到父评论 `replies`；`resolved` 默认 `false`（线程解析状态无 REST 字段，Resolve 操作经 GraphQL 后回填）。
- `linkedIssues`、`autoMergeRequest`、`tour` 无 REST 来源，返回空/`null`（Tour 页签不显示）。

注册沿用 `registry.has(type)` 守卫，避免与其他模块（如 `workItems.ts`）重名。变更类命令成功后通过 `ctx.broadcast` 推送原版事件名（`pull_request_created`、`pr_created`、`pull_request_title_updated`、`pull_request_body_updated`、`pull_request_closed`、`pull_request_reopened`、`pull_request_merged`、`pr_merged`、`pull_request_review_updated`、`pr_review_submitted`、`pr_comment_added`、`pull_request_review_comment_updated`、`pull_request_review_comment_deleted`、`pull_request_review_reply_created`、`review_thread_state_updated`、`pull_request_reviewers_updated`、`pull_request_review_dismissed`、`pr_converted_to_draft`、`pr_marked_ready`、`auto_merge_enabled`、`auto_merge_disabled`），payload 为 `{ type, pullRequest, repoFullName, number }`。

错误码：未登录/401 → `github_unauthorized`；限流 → `github_rate_limited`；404 → `github_not_found`；403 → `github_forbidden`；422 → `github_validation_failed`；其余 GitHub 失败 → `github_error`；本地参数错误 `bad_request`、`expected_title` 不符 `conflict`、合并 405/409 → `merge_blocked`。

## 前端

`frontend/src/features/pullRequests/`：

- `api.ts` — `wsInvoke` 封装，命令名取自 `PULL_REQUEST_COMMANDS`
- `store.ts` — `pullRequestsStore`：列表/筛选/详情缓存 `details[key]`、`listError`/`listErrorCode`、`detailError`/`detailErrorCode`、`pendingAction`；`loadPullRequests` / `loadPullRequestDetail` / `cacheDetail` / `bindPullRequestEvents`（服务端事件更新缓存并刷新详情）
- `SignInPrompt.tsx` — 未登录引导：`Connect your GitHub account` / `Sign in to GitHub to continue.`，按钮写入 `copilot:settings:active-tab=account` 并跳转 `/settings`（设置弹窗的 Account 页签），可选 `Try again`
- `PullRequestListView.tsx` — 页头 `Pull requests` + `Create pull request`；真实三态：加载 `Loading…`、未登录引导、错误（限流显示 `GitHub rate limit reached` + 等待提示，其余显示错误消息，均可 `Try again`）、空态 `No pull requests` / 搜索无结果；搜索框、状态页签 Open/Closed/Merged/All、预设过滤器；行显示仓库/分支（缺失时隐藏）/作者/标签/checks pill；行链接到 `/:owner/:repo/pulls/:number`；创建对话框（仓库默认取路由 owner/repo，头部分支必填，创建后跳转新 PR 详情）
- `PullRequestDetailView.tsx` — 路由参数 `owner/repo/number`（全局 `/pulls/:number` 时从列表缓存推断）；头部编辑标题/描述、Copy link、Open on GitHub、Convert to draft / Mark ready、Close / Reopen；页签 `Overview` / `Files` / `Tour`（仅 `tour` 存在时）；时间线（评审卡片、评论线程、ReviewComposer、评论输入）；Checks 卡片（逐 check 标签 `Check passed` / `Check failed` / `Check in progress` / `Check queued` / `Action required` / `Neutral result` / `Check skipped` / `Cancelled`，汇总标题 `All checks have passed` / `Some checks were not successful` / `Checks are running` / `Action required` / `Some checks were cancelled` / `No checks have run yet`）；合并卡片 + 阻塞原因（`Some required checks haven't passed yet.`、`Some review comments are unresolved.`、`Draft must be marked ready for review` 等原版文案）；合并/关闭/评审/评论成功后 `cacheDetail` + 重新拉详情；未登录显示 `SignInPrompt`，其他详情错误显示错误消息 + Retry
- `MergeDialog.tsx`、`ReviewComposer.tsx`、`PullRequestCommentThread.tsx`、`PullRequestSidebar.tsx`、`PullRequestFiles.tsx` — 合并方式/提交信息、评审决策（Comment / Approve / Request changes 单选项带原版说明文案，未登录或已关闭时不渲染）、回复/编辑/删除/Resolve 线程、侧栏（Reviewers/Assignees/Labels/Milestone/Linked issues/Commits）、diff patch 着色，文件空态 `No files changed` / `This pull request has no file changes.`
- `ChecksPill.tsx`、`PullRequestStatusIcon.tsx`、`icons.tsx` — 原版检查胶囊（loading 用 `Skeleton width={40} height={20} className="align-middle"`）、状态图标与内联 SVG

页面：`PullsPage.tsx` 默认导出 `PullRequestListView`；`PullDetailPage.tsx` 默认导出 `PullRequestDetailView`。

## 验证

- `npx tsc --noEmit -p shared`、`npx tsc --noEmit -p backend` 中本域 0 错误；`npx tsc --noEmit -p frontend` 中 `features/pullRequests/**`、`pages/PullsPage.tsx`、`pages/PullDetailPage.tsx` 0 错误
- 无 token 冒烟（内存 SQLite + tsx）：`list_pull_requests`、`pulls_get`、`create_pull_request`、`submit_pr_review`、`create_issue_comment`、`merge_pull_request` 均抛 `github_unauthorized`（`Sign in to GitHub to continue`）
- 假 fetch 冒烟（records `accounts` 写入 token）：全局列表（`/issues` 过滤非 PR）、按仓库列表（`/pulls`）、搜索（`/search/issues`）映射正确；详情合并 files/reviews/issue+review comments/commits/check-runs+statuses，`reviewDecision=APPROVED`、`viewerCanUpdate=true`、`mergeability.canMerge=true`；review/comment/merge/close/create/draft 调用路径与请求体正确

## 已知限制

- 列表每页最多 100 条（默认 50），无分页控件；搜索返回当前页条数作为 `total`
- 评审线程解析状态（`resolved`）与 Auto-merge 仅能经 GraphQL 读取，详情页以 REST 为准（`resolved=false`、`autoMergeRequest=null`）
- diff 行内评论仅后端命令支持（`add_pr_review_comment`），详情页暂无行级评论创建 UI；无 Issue 交叉引用、Merge Queue、Tour 生成
