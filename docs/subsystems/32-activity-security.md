# 32 · 活动 / 安全 / 脉冲（Activity / Security / Pulse）

本子系统还原原版 bundle 中活动滚动条、仓库 Activity 区、全局 Security 视图与仓库 Pulse 仪表盘，并按
`docs/RUNTIME-SPEC.md` 第 2、6 节接入真实 GitHub 数据：**已删除全部演示告警、假脉冲、假活动与假柱状图**，
无数据时为真实空态，未登录显示登录引导。

## 目录与入口

| 路径 | 作用 |
|---|---|
| `backend/src/commands/insights.ts` | `activity_feed`、`security_alerts`、`security_overview`、`repo_pulse`（`registry.has` 守卫注册） |
| `frontend/src/features/activity/` | `ActivityTicker`、`RepositoryActivityChart`、`ActivityKindIcon`、`activityData`、`GithubSignInPrompt`、`RepoTargetPicker`、`formatRelativeTime` |
| `frontend/src/features/security/` | `SecurityView`、`SecurityOverviewBar`、`SecurityAlertsWidget`、`FilterSelect`、`ReorderViewsDialog`、`SecurityIcons`、`securityData`、`types` |
| `frontend/src/features/pulse/` | `PulseDashboard`、`PulseRepositoryHeader`、`PulseWidgets`、`pulseData` |
| `frontend/src/pages/ActivityPage.tsx` | `/activity`（`?owner=&repo=` 选择仓库；`useParams` 兼容嵌套参数） |
| `frontend/src/pages/SecurityPage.tsx` | `/security`（`?owner=&repo=`）、`/:owner/:repo/security` |
| `frontend/src/pages/PulsePage.tsx` | `/pulse`（`?owner=&repo=`）、`/:owner/:repo/pulse` |
| `frontend/public` + 原版 CSS | `ActivityTicker-DW8PNh-p.css` 中 `_listRow_cnftv_1` 等类名；其余为 `App-qt0aIhk0.css` 工具类 |

## 后端命令契约（`backend/src/commands/insights.ts`）

所有命令依赖 `getGithubClient({ db })` 与 `getActiveAccount[Token](db)`；未登录/无 token 时不发起网络请求，
返回 `signedIn:false`、`reason:'Sign in to GitHub to continue'` 与空集合。错误（401/403/404/429/网络）按来源记录为
`reasons`（`{ source?, repo?, code, message }`），不抛错中断页面。

### `activity_feed({ repo?, limit? })`
- `repo` 可为 `owner/repo`（或 `owner`+`repo`）；`limit` 默认 30，范围 1–100。
- GitHub 事件：有 repo → `GET /repos/{owner}/{repo}/events`；否则 `GET /users/{login}/events`（当前账户）。
- 本地活动：读取 `records` 中 `sessions` 与 `workspaces` 最近记录（`kind: 'session' | 'workspace'`），有 repo 时按
  `repositoryFullName` 匹配过滤。
- 返回 `{ items: [{ id, kind, title, detail, timestamp, actor?, repo?, url?, source: 'github'|'local' }], signedIn, reason?, truncated, limit, repo? }`，
  按 `timestamp` 倒序取 `limit`。事件映射：PushEvent（最新 commit 标题，链接 commit）、PullRequestEvent/Review、
  IssuesEvent/IssueComment、ReleaseEvent、Create/Delete/Watch/Fork 与其它事件。

### `security_alerts({ owner?, repo?, source?, limit? })`
- 无 `owner` 时使用当前账户 login；有 `owner` 无 `repo` 时列出该 owner 最近更新的仓库（`/user/repos` 或
  `/orgs/{owner}/repos`，404 回退 `/users/{owner}/repos`），`limit` 默认 10（最大 25）个仓库聚合查询。
- 每个仓库按来源请求（`state=open&per_page=100`，并发 4）：
  - Dependabot：`GET /repos/{o}/{r}/dependabot/alerts`
  - Code scanning：`GET /repos/{o}/{r}/code-scanning/alerts`
  - Secret scanning：`GET /repos/{o}/{r}/secret-scanning/alerts`
- 归一化：`number`、`source`、`title`、`severity`（moderate→medium）、`state`、`toolName`、`locationPath`、`startLine`、
  `packageName`、`createdAt`、`htmlUrl`、`owner`、`repo`、`repoFullName`。
- 返回 `{ alerts, summary: { total, open, bySource, bySeverity }, signedIn, reason?, reasons, sources: { dependabot, 'code-scanning', 'secret-scanning': 'ok'|'partial'|'forbidden'|'not_found'|'rate_limited'|'unauthorized'|'error'|'skipped' }, repos, truncated }`。
- 无权限（403）、未启用/不存在（404）等均返回空集合 + 对应 `reasons`；全部来源都不可用时 `reason` 给出可读原因；
  单个来源失败不影响其它来源（`sources` 标记 `partial`）。401 视为未登录（`signedIn:false`）。

### `security_overview({ owner?, repo?, limit? })`
- 复用上述聚合，返回 `{ owner, signedIn, reason?, reasons, sources, totals, repositories: [{ fullName, owner, repo, total, open, bySource, bySeverity }], repos, truncated, updatedAt }`。

### `repo_pulse({ owner, repo, period? })`
- `owner`/`repo` 必填（`repo` 可为 `owner/repo`）；`period` 支持 `24h|7d|30d|90d|6m|1y`（别名 day/week/month/quarter/year），默认 `30d`。
- 并行请求真实 GitHub：`GET /repos/{o}/{r}`、`/commits?since=&until=&per_page=100`（最多 3 页，分桶统计）、
  `/issues?state=all&since=&sort=updated&direction=desc&per_page=100`（排除 PR）、`/pulls?state=all&sort=updated&direction=desc&per_page=100`。
- `stats`：`commits`、`commitBuckets[{ start, end, count }]`（按 period 分小时/天/周桶）、`contributors`（前 10）、
  `issuesOpened/issuesClosed/issuesOpen`、`pullRequestsOpened/pullRequestsMerged/pullRequestsClosed/pullRequestsOpen`。
- `issues` / `pullRequests` 各返回最近 20 条；部分接口失败记入 `reasons[{ section, code, message }]` 并置 `partial:true`；
  任意 401 置 `signedIn:false`。未登录返回空 stats（零计数分桶）、空列表、`reason` 与 `partial:true`。

## 前端组件与行为

### 通用（activity）
- `GithubSignInPrompt`：卡片 + `Sign in to GitHub` 按钮，跳转 `/settings?section=account` 并派发 `copilot:open-settings-tab`（`account`）。
- `RepoTargetPicker`：`owner/repo` 输入 + Apply + 由 `list_repositories` 填充的仓库下拉；顶层页面把选择写入查询参数
  `?owner=&repo=`（保留 `view` 等其它参数），`/:owner/:repo/*` 路由下锁定并使用路由参数。
- `ActivityTicker`：文本变化满足最短展示时间后切换，原版 `animate-activity-ticker-*` 动画与 `ACTIVITY_READ_TRACKING_CLASSES`。
- `RepositoryActivityChart`：柱状图，悬浮显示 `${value} commits · ${label}`，默认 `${total} commits in the last 6 months`。

### ActivityPage
- 加载：`loadActivityFeed(fullName, 30)` → `activity_feed`；选中仓库时 `loadRepositoryActivity(owner, repo, signal, '6m')` → `repo_pulse`。
- Header 右侧 `ActivityTicker`：未选仓库 `Select a repository to view repository activity.` → `Waiting for activity…` →
  错误文本 / 登录提示 / `reason` / `No activity in the past 6 months.` / `${n} commits in the last 6 months`。
- `Activity` 区块：未选仓库提示；加载骨架 + `Commit activity is being calculated.`；错误横幅 + `Retry`；
  `!signedIn` → `GithubSignInPrompt`；`total === 0` → `No activity in the past 6 months.` 或后端 `reason` + `Retry`；
  否则真实分桶柱图（`partial` 时附 reason 提示）。
- `Recent activity` 区块：加载骨架；错误 + `Retry`；有真实/本地条目时列表（`_listRow_cnftv_1`、`ActivityKindIcon`、
  `formatRelativeTime`/`formatTimestampTitle`，条目 `url` 为内部路由用 `Link`、外部 GitHub 用 `<a target=_blank>`）；
  未登录且无本地条目 → 登录引导；无数据 → `No recent activity.`。

### SecurityPage / SecurityView
- 仓库作用域：路由 `/:owner/:repo/security` 锁定 scope；否则显示 `RepoTargetPicker`（`All repositories` 清空筛选，
  此时 `security_alerts` 由后端按当前账户聚合最近仓库）。
- 视图：默认 `All`、`@me`、`Code scanning`、`Dependabot`、`Secret scanning`；持久化 `localStorage['copilot:security-views']`；
  `?view=<id>`、`New view` 唯一命名、菜单 `Rename` / `Duplicate` / `Reset to default` / `Reorder views` / `Delete` 与确认框保持原版行为。
  Duplicate 生成 `${name} (copy)` 并立即进入内联重命名；内置预设被改名/改来源后菜单显示 `Reset to default` 还原预设名称与来源。
  `ReorderViewsDialog` 在条目少于 2 时显示 `At least two ${itemType} are required to reorder`，移动后通过 `aria-live` 公告
  `${name} moved to position ${n} of ${total}.`，行内名称带 `data-view-name`。
- 未选中单仓库时顶部渲染 `SecurityOverviewBar`（`security_overview`）：仓库数、Open/Critical/High/Medium/Low 与三来源计数、
  有告警仓库列表、截断提示；加载/错误 + `Retry`；未登录不渲染（由下方 widget 显示登录引导）。
- `SecurityAlertsWidget`：调用 `security_alerts({ owner?, repo? })`（取回全部来源，用 `view.source` 作为初始来源过滤）；
  `Source` / `Severity` 过滤、去重排序（secret-scanning 优先，再 severity → createdAt → repo/number）；
  `Loading … alerts…`、错误横幅（`Couldn't load security alerts. ${reason}`）+ `Retry`、`!signedIn` → `GithubSignInPrompt`、
  截断提示、空态（无数据 vs 过滤后无匹配）、告警行（来源图标、`#number`、仓库、Severity、`Detected by … in path:line`、
  相对时间、GitHub 安全告警链接）。

### PulsePage / PulseDashboard
- `PulsePage` 负责作用域解析与 `RepoTargetPicker`（非路由锁定时）；`PulseDashboard` 只渲染数据。
- 仓库头 `PulseRepositoryHeader`（`owner / repo` 与 `Code`/`Issues`/`Pull requests`/`Pulse`）；缺 scope 时 `Pulse` 标题头。
- 仪表盘视图持久化 `localStorage['copilot:pulse-views:<owner>/<repo>']`（无 scope 时 `all/all`），默认视图 `Pulse` 含四类 widget；
  视图菜单/重排/删除/`Add widget` 保持原版行为；Duplicate 生成 `${name} copy` 并立即进入内联重命名，公告
  `View duplicated. Enter a name for the new view.`，重命名保存后公告 `Dashboard renamed to ${name}.`。
- 数据加载：`loadPulseData(owner, repo, signal)` → 单次 `repo_pulse({ owner, repo, period: '30d' })`，同时驱动
  `Issues`、`Pull requests`、`Repository activity` 三个 widget；`Code scanning` widget 仍由 `SecurityAlertsWidget` 调 `security_alerts`。
- 内容状态：未选仓库 → `Select a repository` / `Select a repository to view its Pulse.`；加载 `Loading Dashboards...`；
  传输错误 → 错误横幅 + `Retry`；`!signedIn` → `GithubSignInPrompt`；空视图 → `No widgets yet` +
  `This dashboard is empty. GitHub widgets stay scoped to {owner}/{repo}.`；部分接口失败时顶部显示 `pulseData.reason` + `Retry` 并保留成功部分。
- Widget 空态：`Issues` `No issues in this period.`；`Pull requests` `No pull requests in this period.`；
  `Repository activity` `No activity in the past 6 months.`（或后端 reason）。

## 数据与容错

- 所有 RPC 通过 `@/protocol/client` 的 `wsInvoke`（`timeoutMs: 10000–20000`、`queueIfDisconnected:false`、`AbortSignal`），
  路由/作用域变化或卸载会 abort 旧请求。
- **前端零演示回退**：`demoActivityWeeks`、`demoRecentActivity`、`demoSecurityRows`、`demoSecurityTarget`、`DEMO_ISSUES`、
  `DEMO_PULL_REQUESTS` 及相关 `source: 'demo'` 字段已全部删除；后端返回空即渲染空态。
- 未登录统一文案 `Sign in to GitHub to continue`，登录入口跳转 Settings → Accounts。

## 验证

- `npx tsc --noEmit -p backend`、`npx tsc --noEmit -p frontend`：0 错误。
- 冒烟：无 token 时 `activity_feed` / `security_alerts` / `security_overview` / `repo_pulse` 均返回 `signedIn:false`、
  `reason:'Sign in to GitHub to continue'` 与空数据（`repo_pulse` 返回零计数分桶与 `partial:true`）。
- 假 GitHub fetch 冒烟（内存 SQLite + records `accounts`）：验证事件映射、PR/Issue/Release 标题、Dependabot/Code scanning/
  Secret scanning 归一化、403/404 部分失败 `reasons` 与 `sources` 状态、`security_overview` 汇总、`repo_pulse` 提交分桶/贡献者/Issue/PR 计数。
- 路由：`/activity`、`/security`、`/pulse` 及 `/:owner/:repo/security`、`/:owner/:repo/pulse` 由 `frontend/src/router/routes.tsx` 挂载。
