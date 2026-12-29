# R14 — Pull Requests 调研（原版 bundle 反汇编）

来源：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。本域负责 `/pulls`、`/pulls/:number/*` 以及仓库嵌套路由中的 `pulls`、`pulls/:number/*`。

## 1. 相关源文件

| 文件 | 大小 | 作用 |
|---|---:|---|
| `PullRequestDetailView-Bat20_JB.js` | 1,095,428 B | PR 详情主视图、评论/评审线程、检查、合并框、侧栏、Tour、Issue 共用组件与 PR 详情 store 订阅 |
| `PullRequestDetailView-COh4E7ud.js` | 91 B | 再导出 `PullRequestDetailView`（`n` 导出） |
| `checks-pill-Clt7yrEp.js` | 2,158 B | 检查状态胶囊（Running/Failed/Passed、Checks unavailable） |
| `pull-request-status-icon-DgwrDpQK.js` | 539 B | PR 状态图标（open/draft/merged/closed → icon + iconClassName） |
| `prShellProbes-gNKs3-UP.js` | 2,223 B | `window.__prShellProbes` 挂载/渲染探针（mount/render/timing/counter） |
| `PrAssessmentSettingsSection-CiLrQ7dc.js` | 904 B | 设置页 PR Assessment 开关（`repositoryOverrides[repoId] ?? enabled`） |
| `PublishToGithubDialog-wQjArI8A.js` | 7,617 B | 发布到 GitHub 对话框（Owner / Repository name / Description / 私有性 / Publish to GitHub） |
| `ProjectPrCleanup-*` / `projectPrCleanup-CrhWafc-.js` | 2,683 B | 项目 PR 清理逻辑 |
| `checksPrStorage.worker-BFi3O9iF.js` | 12,783 B | PR 操作日志（checks PR storage）：operationKind 白名单与持久化格式 |
| `checks-pill-*` | — | 见上 |
| `pull-request-status-icon-*` | — | 见上 |
| `openPullRequestUrl-D10uTSdU.js` | 137 B | 在 Canvas 中打开 PR URL |
| `projectPullRequestNavigation-DUPPvAoq.js` | 1,614 B | 根据项目/账号定位已链接 PR 的 workspace |
| `providerPullRequestAttachment-AOmXTP9L.js` | 1,719 B | Provider PR 附件与状态同步 |
| `PublishToGithubDialog-*` | — | 见上 |
| `WorkspaceView-Chy-k-E3.js`、`WorkspacePrOverviewContent-BR9j1Nmo.js` | 53 KB / 8.8 KB | workspace 内嵌 PR 概览与 Base branch 选择 |
| `useWebSocketTransport-B_zITPWP.js` | 1.2 MB | 全部 RPC 命令名与请求参数、事件名 |
| `store-BUnuLOjE.js` | 421 KB | 命令面板、快捷键、inbox 状态与 store 定义 |
| `MyWorkInboxView-rOcP-uXx.js` | 103 KB | 列表容器（PR/Issue 共用）、空状态、筛选编辑器 |
| `RepositoryHeader-HvdQFXY4.js` | 53 KB | 仓库导航（Pull requests 标签）、PR 过滤器预设 |

## 2. 线协议命令（grep `useWebSocketTransport-*`）

原版真实命令名（snake_case）：

- 读取：`pull_request_full`（参数 `owner`、`repo`、`number`、可选 `account_id`）、`refresh_resource`（`resource_type: 'pull_request' | 'pull_request_full'`）、`get_pull_request_files`、`get_pull_request_commits`、`get_pr_file_content`、`get_inline_review_comments`、`get_pr_sync_status`、`get_pull_request_contribution`
- 创建/修改：`create_pull_request`、`update_pull_request_title`（含 `expected_title`）、`update_pull_request_body`（含 `expected_body`）、`update_pull_request_branch`、`update_pull_request_branch_by_ref`、`set_pull_request_reviewers`、`set_close_issue_references`
- 状态：`close_pull_request`、`reopen_pull_request`、`convert_pr_to_draft`、`mark_pr_ready_for_review`（workspace 版）与 `*_by_ref`
- 合并：`merge_pull_request`、`merge_pull_request_by_ref`、`merge_pull_request_stack_by_ref`、`enqueue_pull_request`、`enqueue_pull_request_by_ref`、`dequeue_pull_request_by_ref`、`set_auto_merge`、`enable_auto_merge(_by_ref)`、`disable_auto_merge(_by_ref)`、`demo`/`direct_merge`
- 评审：`submit_pr_review`（`workspace_id | owner/repo/number`、`verdict`、`body`、`comments`）、`submit_direct_pr_review`、`dismiss_pull_request_review(_unconfirmed)`、`rerequest_pull_request_review`、`add_pr_review_comment`、`create_pull_request_review_reply`、`update_pull_request_review_comment`、`edit_pr_review_comment`、`delete_pull_request_review_comment`、`remove_pr_review_comment`、`resolve_review_thread`（日志 operationKind）
- 检查：`approve_pr_checks`
- Tour：`generate_pull_request_tour`、`regenerate_pull_request_tour`、`publish_pull_request_tour`、`discover_pull_request_tour`
- 其它：`create_pr_workspace`、`open_pr_workspace`、`sync_pr_workspace`、`workspace_pr_sync`、`list_inbox_prs`

事件：`pull_request_created`、`pull_request_title_updated`、`pull_request_body_updated`、`pull_request_closed`、`pull_request_reopened`、`pull_request_merged`、`pull_request_review_updated`、`pull_request_review_dismissed`、`pull_request_reviewers_updated`、`pull_request_review_comment_updated`、`pull_request_review_comment_deleted`、`pull_request_review_reply_created`、`pull_request_queue_failed`、`pull_request_dequeued`、`pr_created`、`pr_merged`、`pr_review_submitted`、`pr_comment_added`、`pr_checks_passed`、`pr_checks_failed`、`pr_approved`、`pr_changes_requested`、`pr_ready_to_merge`、`pr_marked_ready`、`pr_converted_to_draft`、`pr_convert_to_draft_failed`、`auto_merge_enabled`、`auto_merge_disabled`、`review_thread_state_updated`。

重建后端以 `pulls_list/pulls_get/pulls_create/pulls_update/pulls_merge/pulls_close/pulls_review/pulls_add_comment` 为规范契约，同时注册原版命令名作为别名（`pull_request_full`、`create_pull_request`、`merge_pull_request_by_ref`、`submit_pr_review`、`add_pr_review_comment`、`close_pull_request`、`reopen_pull_request`、`update_pull_request_title/body`、`set_pull_request_reviewers`、`convert_pr_to_draft`、`mark_pr_ready_for_review`、`set_auto_merge` 等）。

请求参数沿用原版：`owner`、`repo`、`number`、`account_id`，创建用 `title/body/head_ref/base_ref/draft/labels/reviewers`，评审用 `verdict: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT'`。

## 3. 原版文案（逐字抽取）

详情视图（`PullRequestDetailView-Bat20_JB.js`）：

- 标题/状态：`Pull request`、`Pull request #${number}`、`Draft`、`Queued`、`Open`、`Closed`、`Merged`、`Status: `
- 标签页：`Overview`、`Files`、`Tour`、`Pull request sections`
- 分支/页头：`opened by`、`Copy link`、`Open on GitHub`、`Convert to draft`、`Mark ready for review`、`Close pull request`、`Reopen pull request`、`Back to inbox`、`Create session`、`New session`
- 合并：`Merge pull request`、`Ready to merge`、`Merge blocked`、`Agent merge`、`Draft`、`Queued`、`Auto-merge`、`Conflicts`、`Checks failing`、`Changes requested`、`Checks running`、`Review required`、`Some required checks are failing.`、`Changes were requested in review.`、`More approvals are required.`、`Some review comments are unresolved.`、`You don't have permission to merge it.`、`Create a merge commit`、`Squash and merge`、`Rebase and merge`、`Resolve conflicts`、`Update branch`、`This pull request is in the merge queue.`、`Merge pull request`
- 检查：`Checks`、`Checks loading`、`Loading checks…`、`Checks are loading`、`Checks are running`、`Action required`、`Check skipped`、`Not all checks loaded`、`Re-run`、`Checks unavailable`、`Checks: Running`、`Checks: Failed`、`Checks: Passed`
- 评审/评论：`Leave a comment`、`Leave a comment on this pull request...`、`Reply`、`Reply to this thread...`、`Quote reply`、`Cancel`、`Send`、`Submit review`、`Review submitted`、`Approved`、`Changes requested`、`Commented`、`Dismissed`、`Pending review`、`Awaiting ready for review`、`Review decision`、`Add to review`、`Comment`（“Submit general feedback without explicit approval.”）、`Approve`（“Submit feedback and approve merging these changes.”）、`Request changes`（“Submit feedback that must be addressed before merging.”）、`Delete comment?`、`This comment will be permanently deleted. This can't be undone.`、`Resolved`、`Unresolve`、`Resolve`、`Outdated`、`Expand resolved thread`、`Comment actions`、`Add reaction`、`Edit`、`Delete`、`Save`、`Cancel`、`Saving…`、`Failed to update thread`、`Review comment`
- 侧栏/字段：`Reviewers`、`Assignees`、`Labels`、`Milestone`、`Linked issues`、`Linked pull requests`、`No reviewers`、`No assignees`、`No labels`、`No milestone`、`None`、`Add assignee`、`Add link`、`Add to review`、`Re-request review`、`Dismiss review...`、`Enter a reason for dismissing this review.`、`Suggest labels`、`Type`、`Organization`、`Bot`、`You`、`Unknown`、`Deleted user`、`Someone`
- 详情错误/空态：`Loading…`、`Loading description`、`Description loading`、`Activity loading`、`More activity loading`、`Checks loading`、`Commits loading`、`We couldn't load this pull request. Please try again.`、`Pull request details are unavailable.`、`No pull request`、`No pull request data available.`、`Couldn't load pull request`、`Missing pull request context.`、`Refresh this pull request before changing the thread.`、`Pull request change needs confirmation`、`Could not update pull request title`、`Could not update pull request description`、`Failed to update thread`、`Failed to update labels`、`Failed to update assignees`、`Failed to update milestone`、`Could not update issue title`、`Something went wrong. Please try again.`、`Try again`、`Retry`、`Recheck access`
- 文件/提交：`Files`、`Diff`、`Commits`、`Changes`、`Loading changes...`、`Loading commits…`、`Files view`、`Files only`、`Files and network`、`Brief`、`Detailed`、`Technical`、`Plain`、`Adjust tone`
- Tour：`No tour yet`、`Tour updated`、`Updating tour...`、`Outdated tour`、`Regenerate tour`、`Outdated · Couldn't check freshness`、`Files in chapter ${a}`、`Loading tour...`、`Couldn't refresh the shared tour. Showing the saved version.`

状态图标文件（`pull-request-status-icon-DgwrDpQK.js`）：接收 `{state, size=16, className=''}`，class 前缀 ``shrink-0 ${iconClassName} ${className}``。

检查胶囊（`checks-pill-Clt7yrEp.js`）逐字结构：

- loading：`<Skeleton width={40} height={20} className="align-middle" />`
- unavailable：`<span aria-label="Checks unavailable" className="inline-flex h-5 shrink-0 items-center align-middle text-caption font-normal text-muted"><span aria-hidden="true" className="h-px w-2 bg-[var(--border-color-muted)]" /></span>`
- 可用：外层 `<span aria-label={`Checks: ${label}`} className="inline-flex h-5 shrink-0 items-center gap-2 align-middle text-caption font-normal text-muted">`；图标颜色 `text-attention`（Running）/`text-danger`（Failed）/`text-success`（Passed）；文案 `Running` / `Failed` / `Passed`；状态判定 `PENDING|EXPECTED → Running`、`FAILURE|ERROR → Failed`、其余 `Passed`。

列表页（`MyWorkInboxView-rOcP-uXx.js` + `RepositoryHeader-HvdQFXY4.js`）：

- 预置过滤器：`Open pull requests`（`state:open`）、`Review requested`（`state:open review-requested:@me`）、`Merged pull requests`（`is:merged sort:updated-desc`）
- 搜索：`Search pull requests…`、`Search pull requests...`
- 空态：`No pull requests`、`No items match "${name}".`、`No unread pull requests match these filters`、`Nothing here`、`No items loaded yet`、`Loading…`、`Try again`
- 创建：`Create pull request`、`Create draft pull request`、`Pull request created`、`Draft pull request created`、`Create pull request failed`、`Pull request creation unconfirmed`、`Title`、`Description`、`Add a description`、`Base branch`、`Draft pull request`、`Create draft`、`Create pull request`
- 命令面板：`app.quick-open.search-pull-requests` = `Search pull requests`
- Inbox 视图名：`Pull requests`、`Pull request`（详情上下文）

创建 PR 对话框原始实现位于会话工具调用流程（`useConversationTaskOpener-Bff7rtj7.js`）：`Create pull request` / `Create pull request failed` / `Pull request creation unconfirmed`；后端 `create_pull_request` 返回 `{kind: 'pull_request_created', pr: {number, draft, html_url, ...}, reused: false}`。

## 4. 原版 DOM 结构 / class 线索

详情视图主要使用 Tailwind v4 原版工具类（CSS 已复制到 `frontend/src/styles/original/App-qt0aIhk0.css` 等，禁止新造令牌）：

- 页头标题：`h1` 类 `select-text wrap-anywhere text-[1.5rem] font-medium leading-[1.3] text-default`，编号 `<span className="ml-1.5 font-normal text-muted">#{number}</span>`
- 分支行：`data-testid="pr-overview-branches-row"`，类 `mt-1 flex min-w-0 flex-nowrap items-center gap-1.5`
- 标签页容器：`data-testid="pr-detail-tabs-row"`、`aria-label="Pull request sections"`、`id="pr-detail-tabs"`；`variant="flush"`；`aria-label` 含 `Overview`、`Files`、`Tour`
- 检查卡片：`mt-8 overflow-hidden rounded-large border border-muted bg-default`；标题栏 `border-b border-muted px-3 py-2.5` + `<h2 className="text-body-medium font-medium text-default">Checks</h2>`
- 评论/操作：`Comment actions` 菜单、`aria-label=\`Comment actions for ${login}\``、`aria-label="Add reaction"`、`aria-label="Review body"`、`placeholder="Reply to this thread..."`
- 合并弹窗：标题 `Merge pull request`，`bodyClassName="min-h-0 p-3"`，`data-testid="bypass-rules-checkbox"`
- 状态/空态：`flex h-full flex-col items-center justify-center gap-4`、`max-w-full text-muted`、`data-selectable="true"`
- 侧栏/列表容器（来自 MyWork）：`flex h-full min-h-0 min-w-0 flex-1 flex-col`、`relative flex min-h-0 min-w-0 flex-1 flex-col`、`flex min-w-0 flex-1 flex-col overflow-hidden`、`border-b border-muted`、`hover:bg-control-transparent-hover`

重建实现保留上述 `data-testid`、`aria-label` 和关键 class；图标为内联 SVG（原版图标组件在未抽取的图标库模块中）。

## 5. 原版数据形状（从调用点推导）

- `pull_request_full` 返回对象字段（驼峰）：`title`、`state`、`merged`、`htmlUrl`、`headRef`、`baseRef`、`headSha`、`baseSha`、`authorLogin`、`authorAvatarUrl`、`createdAt`、`description/body`、`viewerPermissions.canUpdate`、`viewerCanUpdateBranch`、`autoMergeRequest`、`mergeabilitySnapshot.public_summary.{is_draft, merge_state_status, mergeable}`、`requiredChecksSummary`、`checks`、`checksSummary`、`reviewThreads`、`reviewDecision`、`unresolvedReviewComments`、`hasMergeConflicts`、`reviewThreadResolutionComplete`、`githubAccountId`
- PR 操作日志（`checksPrStorage.worker-*`）：`operationKind` 白名单 `update_body`、`update_title`、`set_labels`、`set_assignees`、`set_reviewers`、`set_milestone`、`set_closing_references`、`set_state`、`create_comment`、`update_comment`、`delete_comment`、`submit_review`、`update_reaction`、`moderate_comment`、`resolve_review_thread`、`merge`、`set_auto_merge`、`set_draft_ready`；`phase` ∈ `pending | dispatched | ambiguous | confirmed_awaiting_snapshot | queued_durably`；最多 64 个操作、256 KB。
- 设置覆盖：`repositoryOverrides[repositoryId] ?? enabled`，`prAssessment.title` 作为开关标签。
- 发布对话框字段：`Owner`（Personal account / orgs）、`Repository name`（正则 `/^[a-zA-Z0-9._-]+$/`）、`Description`（optional）、私有性、按钮 `Publish to GitHub` / `Initialize and publish to GitHub`。

## 6. 重建取舍与已知差距

- 已接入真实 GitHub REST/GraphQL（见 `docs/subsystems/14-pulls.md`），不再有本地种子/演示数据；未登录时返回 `github_unauthorized` 并展示 `SignInPrompt`。
- 原版 1.1 MB 详情 chunk 含 Issue 共用逻辑、拖拽、Tour 生成器等；本域只还原 PR 主路径（列表/详情/检查/评审线程/评论/文件摘要/合并/状态切换/创建），不实现 Issue 共用交互、Agent merge 执行器、真实 merge queue 调度、Tour 生成与共享发布、图片上传/富文本编辑器、inline diff 行级评论创建（只展示已有 review comment 并可回复/解决/删除）。
- diff 只渲染文件摘要与可选 `patch` 文本，不集成 R13 的完整 DiffSurface。
- 检查状态来自 GitHub check-runs/commit statuses，未实现合并队列与 `Re-run` 按钮。
- 合并框为简化卡片，合并方式与提交信息放在 `MergeDialog`（`Commit title` / `Commit message` 字段为本重建新增，原版 bundle 无对应文案）。
- Auto-merge 提示行 `Auto-merge enabled using …` 为重建文案，原版 bundle 仅有 `Enabling auto-merge...` / `Disabling auto-merge...` / `Disable auto-merge`。
- PR 操作日志（`checksPrStorage.worker`）的离线重放/对账未实现，写操作是即时 RPC。

## 7. T18 核对修正（对照 bundle 逐字校验）

- 检查标签（`PullRequestDetailView-Bat20_JB.js` 的 `HD` 映射）：`SUCCESS → Check passed`、`FAILURE/ERROR → Check failed`、`PENDING → Check in progress`、`EXPECTED → Check queued`、`ACTION_REQUIRED → Action required`、`NEUTRAL → Neutral result`、`SKIPPED → Check skipped`、`cancelled → Cancelled`；旧实现误用 `Passed/Failed/Running/Check skipped`。
- 检查卡片汇总标题按原版分支：无 check `No checks have run yet`、失败 `Some checks were not successful`、待审批 `Action required`、运行中 `Checks are running`、取消 `Some checks were cancelled`、全部通过 `All checks have passed`；移除自创的 `x passed · y failed · z running`。
- 合并阻塞文案改为原版：`Some required checks haven't passed yet.`、`Resolve conflicts`、`Draft must be marked ready for review`；移除不存在的 `This branch has no conflicts with the base branch.` 与 `This pull request is closed.` / `This pull request has been merged.`（已关闭 PR 不再渲染 ReviewComposer，合并框直接消失）。
- 描述空态补 `italic`（原版 `text-body-small text-muted italic` + `No description provided.`）。
- 文件页空态改为原版 `No files changed` / `This pull request has no file changes.`，加载文案 `Loading changes...`；检查胶囊 loading 改为原版 `Skeleton width={40} height={20} className="align-middle"`。
- 评审决策由下拉框改为原版单选项列表（`Comment` / `Approve` / `Request changes` 各带原版说明文案，`Review decision` legend）。
- 未变更且核对一致：`PULL_REQUEST_FILTER_PRESETS`（`Open pull requests` / `Review requested` / `Merged pull requests`）、`Search pull requests…`、状态图标映射（open `text-open` / closed `text-closed` / merged `text-done` / draft `text-draft`）、`pr-detail-tabs-row` / `pr-overview-branches-row` testid、`Pull request sections` aria-label、评审标签 `Approved` / `Changes requested` / `Commented` / `Dismissed` / `Pending review` / `Awaiting ready for review`、`Delete comment?` 文案。
