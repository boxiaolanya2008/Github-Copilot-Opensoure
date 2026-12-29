# 14 — Pull Requests 调研报告

来源：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。本报告记录 Pull Requests 领域的源资产、
提取出的交互契约与还原映射；实现见 `docs/subsystems/14-pulls.md`。

## 源资产清单

| 资产 | 大小 | 作用 |
|---|---:|---|
| `PullRequestDetailView-Bat20_JB.js` | 1,095,428 B | PR 详情主视图：头部、描述、时间线、评审、检查、文件、合并栏、Tour 与关系面板 |
| `PullRequestDetailView-COh4E7ud.js` | 91 B | 重新导出 `PullRequestDetailView` 懒加载入口 |
| `PullRequestTourPreviewControls-C0i5D3zt.js` | 604 B | Tour 状态调试面板（`live/loading/shared/outdated/...`） |
| `prShellProbes-gNKs3-UP.js` | 2,223 B | `window.__prShellProbes` 挂载/渲染/耗时探针 |
| `pull-request-status-icon-DgwrDpQK.js` | 539 B | 按状态渲染 PR 状态图标（open/draft/merged/closed） |
| `PrAssessmentSettingsSection-CiLrQ7dc.js` | 904 B | PR 评估（Agent merge / PR assessment）设置开关 |
| `checksPrStorage.worker-BFi3O9iF.js` | 12,783 B | Checks 缓存与操作日志（operation journal）持久化 worker |
| `checks-pill-Clt7yrEp.js` | 2,158 B | 检查状态徽章：`Checks: Passed / Running / Failed` 或不可用横线 |
| `PublishToGithubDialog-wQjArI8A.js` | 7,617 B | 发布仓库到 GitHub 对话框（repo 名/描述/可见性/组织） |
| `projectPrCleanup-CrhWafc-.js` | 2,683 B | 工作区关联 PR 状态收敛与清理判定 |
| `useIssueResourceSubscription-C7Emj6xJ.js` | 16,950 B | Issue/PR 资源订阅与快照同步 |
| `openPullRequestUrl-D10uTSdU.js` | 137 B | 在 Canvas 中打开 PR 链接 |
| `projectPullRequestNavigation-DUPPvAoq.js` | 1,614 B | 从会话/工作区导航到对应 PR |
| `projectPullRequestNavigation-jkWYUzqy.js` | 同源变体 | 同上 |

另在全量 JS 分块中检索 `pulls/`、`mergeStateStatus`、`reviewThread`、`checks` 定位到路由 `/pulls`、`/pulls/:number`
与仓库嵌套路由 `/:owner/:repo/pulls`、`/:owner/:repo/pulls/:number`（由 `frontend/src/router/routes.tsx` 注册）。

## 源行为提取

### 列表

- 状态筛选标签与徽章：Open、Draft、Closed、Merged；`Draft` 由 `state === 'open' && draft` 推导。
- 搜索框占位：`Search pull requests…`；按作者筛选；排序含 `Sort order`。
- 每行展示：状态图标、标题、编号、仓库、作者、分支、检查徽章、评审结论、增删行数、评论数、更新时间。
- 空/加载/错误态：`Loading pull requests`、`Search pull requests…`、`We couldn't load this pull request. Please try again.`、
  `Retry`；创建入口 `New pull request`。

### 详情

- 头部：标题（`Edit title` / `Could not update pull request title`）、编号、状态徽章、作者、分支 `head → base`、
  仓库、diff 统计（additions/deletions/changed files）。
- 标签页：Conversation / Files changed / Checks（源文件另有 Commits、Reviews 子面板）。
- 描述编辑：`Edit description` / `Could not update pull request description` / `No description provided.` 类空态。
- 时间线：评审事件（`APPROVE` / `REQUEST_CHANGES` / `COMMENT`，`Approved` / `Changes requested` / `Commented`）、
  评论；空评论显示 `*No comment provided.*`；评价按钮 `Submit review`、`Approve`、`Request changes`、`Comment`，
  提示文案：`Submit feedback and approve merging these changes.` 等。
- 评审线程：按 `path:line` 聚合；支持 `Resolve` / `Unresolve`、`Reply`、`Quote reply`、`Resolve comments`；
  源文件有 `Unresolved review comments`、`No unresolved comments`、`Collapse resolved thread` / `Expand resolved thread`。
- 评论输入：`Leave a comment…`、`Post comment`、`Comment body cannot be empty`。
- 文件：`Files, ${changedFiles} ...`、`No files changed`、`This pull request has no file changes.`、
  `We couldn't load the changed files. Please try again.`；行内评审评论定位到 `path` 与 `line`。
- 检查：`Checks: Passed` / `Running` / `Failed` / `Checks unavailable`；单项状态覆盖
  `Check passed`、`Check failed`、`Check in progress`、`Check queued`、`Check skipped`、`Check timed out`、
  `Action required`、`Neutral result`、`Cancelled`；汇总文案 `X of Y checks passed, skipped, or neutral.`、
  `No checks have run yet`、`All checks have passed`。
- 可合并性（`mergeStateStatus`）：`CLEAN`（Ready to merge）、`BLOCKED`（Merge blocked）、`BEHIND`、`DIRTY`、
  `DRAFT`（Draft must be marked ready for review）、`UNSTABLE`（Some checks were not successful）、`UNKNOWN`。
  阻塞原因：`Draft must be marked ready for review`、`Some required checks are failing.`、
  `Some required checks are still running.`、`Changes were requested in review.`。
- 合并方法：merge commit / squash / rebase（`Merge method`、`Update with merge commit`、`Update with rebase`）。
- 状态变更：`Close pull request`、`Reopen pull request`、`Convert to draft`、`Mark ready for review`；
  源文件还包含 merge queue、auto-merge、admin bypass 等桌面端高级能力。
- 侧栏：`Reviewers`、`Review decision`、`Checks`、`Details sidebar`、`Milestone`、`Labels`、`Assignees`、
  `Linked pull requests`、`Linked issues`。

### 检查持久化与操作日志（`checksPrStorage.worker`）

- 源 worker 校验 PR 操作日志：`operationKind` 白名单（`update_body`、`update_title`、`set_labels`、`create_comment`、
  `submit_review`、`resolve_review_thread`、`merge`、`set_auto_merge` 等）、`phase`（`pending`、`dispatched`、
  `ambiguous`、`confirmed_awaiting_snapshot`、`queued_durably`）。
- 恢复限制：单 PR 最多 64 条未确认操作、总字节上限 256、序列化后上限 262144 B；超出时报
  `This pull request has too many unresolved local changes. Refresh it before retrying.`。
- 还原时保留“乐观变更 + 服务端确认”的语义，但简化为：变更 RPC 成功即返回最新完整 PR 快照，不落本地操作日志。

### 其他 PR 邻接能力

- `PublishToGithubDialog`：初始化并发布仓库到 GitHub（Owner / Repository name / Description / 可见性 / `Publishing…`）。
  归属仓库发布流程，不在本切片的 RPC 契约内，记录备查。
- `PrAssessmentSettingsSection`：仓库级 PR 评估开关（`repositoryOverrides`）。
- `projectPrCleanup` / `projectPullRequestNavigation`：工作区关联 PR 的状态收敛（`closed`/`merged`）与导航。
- `prShellProbes`：挂载/渲染计数探针；还原工程未引入全局探针，避免污染运行时。

## 还原映射

| 源能力 | 共享契约（`shared/src/domain/pullRequests.ts`） | 后端命令（`backend/src/commands/pullRequests.ts`） | 前端 |
|---|---|---|---|
| PR 列表/筛选/计数 | `PullRequestSummary`、`PullRequestListResult`、`PullRequestsListParams` | `pulls.list` | `features/pullRequests/usePullRequests.ts`、`pages/PullsPage.tsx` |
| PR 详情 | `PullRequestDetail`（含 checks / reviews / comments / files / diffStat） | `pulls.get` | `pages/PullDetailPage.tsx` |
| 创建 PR | `PullRequestsCreateParams` | `pulls.create` | `CreatePullRequestDialog.tsx` |
| 更新标题/描述/草稿/状态 | `PullRequestUpdatePatch` | `pulls.update` | 详情页标题/描述编辑、草稿切换、重开 |
| 合并 | `PullRequestMergeMethod` | `pulls.merge` | 侧栏 Merge 面板 |
| 关闭 | — | `pulls.close` | 侧栏 Close 按钮 |
| 提交评审 | `PullRequestReviewVerdict` | `pulls.review` | 会话页 `Submit review` 表单 |
| 评论/行内评审线程 | `PullRequestComment` | `pulls.addComment`、`pulls.updateComment` | `PullRequestConversation.tsx`、`ReviewThreads.tsx`、`PullRequestFiles.tsx` |
| 检查徽章 | `summarizePullRequestChecks`、`rollupPullRequestChecks` | 由 `pr_checks` 聚合 | `PullRequestStatus.tsx` |
| 可合并性 | `evaluatePullRequestMerge`、`mergeStateLabel` | `pulls.merge` 校验 | `PullRequestChecksPanel.tsx`、详情侧栏 |

## 有意的简化与缺口

- 未还原 merge queue、auto-merge、admin bypass、堆栈（stack）合并、Tour、Copilot 评审摘要、子 issue/项目字段，
  这些依赖桌面端额外服务与 GitHub 实时 API；类型上保留 `BEHIND`/`DIRTY`/`CONFLICTING` 枚举以兼容后续扩展。
- 未实现 PR 评估设置页与 Publish to GitHub 对话框（分别归属设置与仓库发布切片）。
- 检查数据为 SQLite 静态行，无真实 CI 轮询；运行时无 `pulls.updated` 外的细粒度事件。
- 源 worker 的操作日志/冲突重放未还原，网络失败时不保留本地未确认变更。
