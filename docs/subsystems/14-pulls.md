# S14 — Pull Requests 子系统

对应任务 T14（worker-14）。调研记录见 [docs/research/14-pulls.md](../research/14-pulls.md)。

## 范围

- 共享契约：`shared/src/domain/pullRequests.ts`
- 后端命令：`backend/src/commands/pullRequests.ts`
- 前端功能：`frontend/src/features/pullRequests/**`
- 页面：`frontend/src/pages/PullsPage.tsx`、`frontend/src/pages/PullDetailPage.tsx`
- 路由：`/pulls`、`/pulls/:number/*` 与仓库嵌套 `/:owner/:repo/pulls`、`/:owner/:repo/pulls/:number/*`（`frontend/src/router/routes.tsx`）

## 数据模型（SQLite）

复用 `backend/src/db.ts` 中已建表：

| 表 | 字段 | 说明 |
|---|---|---|
| `pull_requests` | `id, repo_id, number, title, body, author, state, draft, head_ref, base_ref, additions, deletions, created_at, updated_at` | `state ∈ open/closed/merged`；`draft` 与 `state` 独立 |
| `pr_checks` | `id, pr_id, name, status` | `status` 映射到 `PullRequestCheckState`；兼容 `pending`/`error` 旧值 |
| `pr_comments` | `id, pr_id, path, line, author, body, resolved, created_at` | `path IS NULL` 为会话评论；`path + line` 组成行内评审线程 |

本模块在 `registerCommands` 时以 `CREATE TABLE IF NOT EXISTS` 补充两张关系表（不改动 `db.ts`）：

| 表 | 字段 | 说明 |
|---|---|---|
| `pr_reviews` | `id, pr_id, author, verdict, body, created_at` | `verdict ∈ approve/request_changes/comment` |
| `pr_files` | `pr_id, path, change_kind, additions, deletions, summary` | 复合主键 `(pr_id, path)`；`change_kind ∈ added/modified/removed/renamed` |

种子：`pull_requests` 为空时插入 `repo_id='repo-1'` 的 6 个演示 PR（编号 1..6，覆盖 open / draft / blocked / changes_requested / merged / closed），
并 `INSERT OR IGNORE` 仓库行 `repo-1 → octocat/copilot-desktop`。仓库参数支持 `repo_id`、`owner/name`、仓库名或任意 `owner/name` 形式的合成仓库。

## RPC 契约

所有变更命令成功时返回最新 `PullRequestDetail`，并广播事件 `pulls.updated`：
`{ repoId, number, action }`，`action ∈ created | updated | merged | closed | reopened | reviewed | commented | comment_updated`。

| 方法 | 参数 | 结果 | 规则 |
|---|---|---|---|
| `pulls.list` | `{ repo?, state?, author?, search? }`，`state ∈ open/draft/closed/merged/all`（缺省 `open`） | `PullRequestListResult { items, total, authors, counts }` | 按 `updated_at` 倒序；`counts` 按展示状态（open/draft/closed/merged）统计（应用 author/search 后、state 过滤前）；`authors` 为仓库范围内作者集合 |
| `pulls.get` | `{ number, repo? }` | `PullRequestDetail` | 未找到返回 `NOT_FOUND` `Pull request #N was not found.`；未指定 `repo` 时优先 `repo-1`，否则按编号匹配 |
| `pulls.create` | `{ repo?, title, body?, headRef, baseRef?, draft? }` | `PullRequestDetail` | `title`/`headRef` 必填，`baseRef` 缺省 `main`，且与 `headRef` 不同；编号取仓库内 `MAX(number)+1`；作者取默认账户 login |
| `pulls.update` | `{ number, repo?, patch: { title?, body?, draft?, baseRef?, state? } }` | `PullRequestDetail` | `state` 仅允许 `open`/`closed`（用于关闭/重开）；已合并 PR 拒绝改状态（`CONFLICT`） |
| `pulls.merge` | `{ number, repo?, method? }`，`method ∈ merge/squash/rebase`（缺省 `merge`） | `PullRequestDetail` | 调用 `evaluatePullRequestMerge`，`canMerge=false` 时返回 `CONFLICT` 与第一条阻塞原因，`details.blockers` 携带完整列表 |
| `pulls.close` | `{ number, repo? }` | `PullRequestDetail` | 已合并返回 `CONFLICT`；已关闭幂等返回 |
| `pulls.review` | `{ number, repo?, verdict, body? }`，`verdict ∈ approve/request_changes/comment` | `PullRequestDetail` | 仅 `open` 状态可评审；追加 `pr_reviews` 行并刷新 `updated_at` |
| `pulls.addComment` | `{ number, repo?, path?, line?, body }` | `PullRequestDetail` | `body` 去空白后非空；`line` 给出时必须为正整数且需 `path`；写入 `pr_comments` |
| `pulls.updateComment` | `{ number, repo?, commentId, patch: { body?, resolved? } }` | `PullRequestDetail` | `patch.body` 只改该评论；`patch.resolved` 对行内评论作用于同一 `path + line` 线程的全部评论 |

错误码：`BAD_REQUEST`（参数/校验）、`NOT_FOUND`（PR 或评论不存在）、`CONFLICT`（合并/关闭/评审状态冲突）。

## 领域规则（`shared/src/domain/pullRequests.ts`）

- 检查汇总：`summarizePullRequestChecks` 统计 success/failure/pending/neutral/skipped/cancelled/actionRequired；
  `rollupPullRequestChecks` 规则：无检查 → `unavailable`；存在 failure/cancelled/actionRequested → `failure`；
  存在 queued/in_progress → `pending`；否则 `success`。
- 评审结论：`deriveReviewDecision` 取每位评审人最新一次评审，任一 `request_changes` → `changes_requested`，
  任一 `approve` → `approved`，否则 `review_required`。
- 可合并性：`evaluatePullRequestMerge` 输出 `mergeable`、`mergeStateStatus`、`canMerge`、`mergeBlockers`；
  阻塞条件为：非 open、draft、检查失败、检查进行中、评审请求修改。
- 展示状态：`deriveDisplayState` 将 `open + draft` 映射为 `draft`，用于列表计数与徽章。
- 标签辅助：`pullRequestStateLabel`、`checkStateLabel`、`checkStateShortLabel`、`checksRollupLabel`、
  `reviewDecisionLabel`、`reviewVerdictLabel`、`mergeMethodLabel`、`mergeStateLabel`、`fileChangeKindLabel`。

## 前端

| 文件 | 职责 |
|---|---|
| `pullRequestsApi.ts` | RPC 封装（`pulls.*`）、`pulls.updated` 订阅、`resolvePullRequestsBasePath`（兼容 `/pulls` 与仓库嵌套基路径） |
| `usePullRequests.ts` | `usePullRequestList`（筛选、加载/错误态、事件驱动刷新、竞态保护）、`usePullRequestDetail` |
| `PullRequestStatus.tsx` | 状态徽章、检查徽章、评审结论徽章、检查项图标、diff 统计、头像 |
| `CreatePullRequestDialog.tsx` | 创建 PR 对话框：仓库/标题/描述/分支/草稿、字段校验、提交错误 |
| `ReviewThreads.tsx` | `groupReviewThreads` 按 `path:line` 聚合评论；resolve/unresolve 与回复 |
| `PullRequestConversation.tsx` | 描述编辑、会话时间线（评审 + 顶层评论）、评论框、评审线程列表、Submit review 表单 |
| `PullRequestFiles.tsx` | 文件列表、diff 统计条、行内评审评论表单 |
| `PullRequestChecksPanel.tsx` | 检查汇总与逐项状态列表 |
| `pullRequests.css` | 以 `pr-` 为前缀的领域样式，复用既有设计令牌与 `.ui-*` 基础类 |

### 页面行为

- `PullsPage`：
  - 仓库嵌套路由下自动锁定仓库范围并隐藏仓库列；全局路由显示仓库名。
  - 状态标签（Open/Draft/Closed/Merged/All + 计数）、搜索（250ms 防抖）、作者筛选。
  - 加载骨架、错误（Retry）、空态（Clear filters / New pull request）。
  - 创建成功后跳转详情（跨仓库创建时跳转全局 `/pulls/:number`）。
- `PullDetailPage`：
  - 路由参数 `number` 与可选仓库范围；标签页由路径后缀 `/files`、`/checks` 决定（可直接链接）。
  - 加载骨架与错误态（Retry / 返回列表）。
  - 头部：标题行内编辑、描述编辑（会话页）、状态/分支/仓库/diff 元信息。
  - 会话：时间线、评论、评审线程 Resolve/Unresolve 与 Reply、提交评审（Approve / Request changes / Comment）。
  - 文件：diff 统计、文件摘要、按文件/行号发表行内评论。
  - 检查：汇总与逐项状态。
  - 侧栏：Merge（阻塞原因、合并方法、合并/切换草稿/关闭/重开）、Reviewers（每位评审人最新结论）、Checks、Details。
  - 所有变更以 RPC 返回的 `PullRequestDetail` 原子替换本地状态；失败时保留当前详情并在页面顶部显示可关闭的错误横幅。

## 验证

- 类型检查（只关注本切片文件）：
  - `npx tsc --noEmit -p shared/tsconfig.json` — 通过
  - `npx tsc --noEmit -p backend/tsconfig.json` — `pullRequests.ts` 无错误（其余为其他成员文件）
  - `npx tsc --noEmit -p frontend/tsconfig.json` — 本切片文件无错误
- 后端冒烟（内存 SQLite 直接调用 `CommandRegistry.dispatch`）：覆盖种子列表/筛选计数、详情聚合、阻塞合并拒绝、
  创建、更新标题/草稿、评审、行内评论、线程 resolve、批准后合并、关闭与重开、搜索、事件广播、NOT_FOUND。

## 已知限制

- 新创建 PR 不生成检查项（`checksRollup = unavailable`，不阻塞合并），便于演示完整合并流程。
- 合并后的 PR 不记录合并方法；`state='merged'` 与 `updated_at` 表示合并时间。
- `added/deleted` 合计由种子/文件表提供；新建 PR 无文件与 diff。
- 未实现 merge queue、auto-merge、reviewer 指派、恢复已合并 PR 等桌面端高级功能。
