# R32 调研：活动 / 安全 / 脉冲页面

## 来源 chunk（`github-app-no-soure/files/github-exe-extracted/assets/`）

| 文件 | 内容 | 还原目标 |
|---|---|---|
| `ActivityTicker-gwpex6Wx.js` | `Tn` 文本滚动动画组件（slide / soft / fade）、`Ft` 已读追踪 CSS 类名映射、`Pt` `github_unread` 开关 | `features/activity/ActivityTicker.tsx` |
| `ActivityTicker-DW8PNh-p.css` | `_listRow_cnftv_1`、`_tableRow_cnftv_2`、`_boardTimestamp_cnftv_3`、`_boardCard_cnftv_43`、`_boardTitle_cnftv_49` | 直接使用原 CSS 类名（`ACTIVITY_READ_TRACKING_CLASSES`） |
| `RepositoryCodeRoute-lOjWPMjw.js` | 仓库 `Activity` 区段：`<h2 className="font-semibold">Activity</h2>`、`Repository activity` 图表、`N commits in the last 6 months`、`No activity in the past 6 months.`、`Commit activity is being calculated.` | `ActivityPage.tsx`、`RepositoryActivityChart.tsx` |
| `SecurityView-vc4MKZ_e.js` | 内置视图预设（`All`、`@me`、`Code scanning`、`Dependabot`、`Secret scanning`）、`Security` 标题、`Security views` 标签栏、`New view`、`Loading Security…`、重命名/复制/重排/删除视图文案 | `features/security/SecurityView.tsx`、`types.ts` |
| `SpaceView-BQC4dodj.js`（安全 widget 段） | `get_space_security_alerts` 调用与响应结构、`Security alerts` widget、`Source` / `Severity` 过滤器、`All sources` / `All severities`、alert 行、空态与错误文案 | `features/security/SecurityAlertsWidget.tsx`、`securityData.ts` |
| `RepositoryPulseRoute-Dr44RH8s.js` | `/owner/repo/pulse` 与 `/owner/repo/dashboards/:dashboardTabId` 路由、默认视图名 `Pulse`、`Repository dashboards` 标签栏、`Loading Dashboards...`、`Add widget`、`RepositoryHeader` | `features/pulse/PulseDashboard.tsx`、`PulseRepositoryHeader.tsx` |
| `DashboardViewTab-CsOgsK8M.js` | `ViewHeader` + `TabsNav` 包装、`View name` 内联输入、视图菜单 `Rename` / `Duplicate` / `Reorder views` / `Delete`、`Options for ... dashboard` | `SecurityView.tsx`、`PulseDashboard.tsx` |
| `RepositoryHeader-HvdQFXY4.js` | 仓库标题区（`owner / repo`）与导航项 `Code`、`Issues`、`Pull requests`、`Pulse` | `PulseRepositoryHeader.tsx` |
| `ReorderViewsDialog-3cEA4F9T.js` | `Reorder views` 对话框、`Move ... up` / `Move ... down`、`Already first` / `Already last`、`Done` | `features/security/ReorderViewsDialog.tsx` |
| `empty-state-Dikz8teJ.js`、`inline-banner-Cc-JoiX_.js` | 空态与内联错误横幅的原始 class 结构 | Security widget 空态 / 错误横幅 |
| `OwnerPage-2ZCw1pyX.js`、`SpaceView-BQC4dodj.js`（空仪表盘） | 空仪表盘 `No widgets yet`、`This dashboard is empty. GitHub widgets stay scoped to owner/repo.`、`No widgets found` | `PulseDashboard.tsx` 空态 |

## 关键原文与 class（逐字）

- 视图预设：`All`、`@me`、`Code scanning`、`Dependabot`、`Secret scanning`；首视图源为 `undefined`（聚合全部来源），`@me` 为 `code-scanning` + `assignees: '@me'`。
- Security 控件：`Loading Security…`、`Security`、`Security views`、`New view`、`View name`、`Options for ${name} view`、`Options for ${name} dashboard`、`Rename`、`Duplicate`、`Reset to default`、`Reorder views`、`Delete`、`Delete view?`、`Delete "${name}" and all its widgets? This cannot be undone.`、`Cancel`、`Delete view`。Duplicate 生成 `${name} (copy)` 并立即进入内联重命名；内置视图被修改后菜单出现 `Reset to default`。
- Security widget：`Security alerts`、`Code scanning`、`Dependabot`、`Secret scanning`、`All sources`、`All severities`（`Critical`/`High`/`Medium`/`Low`/`Error`/`Warning`/`Note`）、`Loading security alerts…` / `Loading code scanning alerts…` / `Loading secret scanning alerts…`、`No security alerts yet.` / `No code scanning alerts yet.` / `No secret scanning alerts yet.` / `No Dependabot alerts yet.`、`No code scanning alerts match these filters.`、`No security alerts match these filters.`、`Some alerts aren't shown because a repository page limit was reached.`、`Some alerts aren't shown because the repository page limit was reached.`、`Detected by ${toolName} in ${path}:${line}`、`Read-only; refreshes every minute.`、`Opened`、`Open`、`Closed`、`Retry`。
- Pulse：`Pulse`、`Repository dashboards`、`Loading Dashboards...`、`New view`、`Add widget`、`No widgets yet`、`This dashboard is empty. GitHub widgets stay scoped to ${owner}/${repo}.`、`No widgets found`、`Code`、`Issues`、`Pull requests`、`Pulse`、`Repository activity`。
- Activity：`Activity`、`Recent activity`、`Repository activity`、`Waiting for activity…`、`Commit activity is being calculated.`、`No activity in the past 6 months.`、`${n} commits in the last 6 months`、`Recent activity`。
- 时间格式来自 `time-ago-format-1OEl4uEw.js`：`just now` / `${n}m ago` / `${n}h ago` / `${n}d ago` / `${n}mo ago` / `${n}y ago`（紧凑模式不带 `ago`）。

## 布局 class 来源

- 视图容器：`@container relative flex h-full min-h-0 min-w-0 flex-1 flex-col`。
- Header：`flex h-11 shrink-0 items-center gap-2 border-b border-transparent pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]`。
- Tabs：`data-space-dashboard-tabs`、根 `relative flex min-w-0 gap-0.5 border-b border-muted pl-2 !h-11 shrink-0 !items-center`；滚动容器 `data-tab-row-scroller min-w-0 flex-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`；`role="tablist" className="flex items-center gap-0.5"`；标签 `group/tab ... rounded-medium py-1 text-body-ui ...`，选中 `bg-control-transparent-selected font-normal text-default`，未选中 `text-muted hover:bg-muted hover:text-default`。
- Widget 卡片：`data-widget-card` + `@container/widget group/widget relative isolate flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-large border border-muted bg-default`；标题 `data-widget-title` / `data-widget-title-text`；过滤组 `widget-filters-${id}` + `role="group"` + `rounded-medium border border-muted bg-muted p-1.5`。
- 空仪表盘：`data-space-empty` + `flex min-h-0 min-w-0 flex-1 items-center justify-center rounded-large border border-dashed border-default p-8 text-center text-body-ui text-muted`。

## 命令与数据契约

- `get_space_security_alerts`（原始 `SpaceView.WF`）：params `{ owner, repo, account_id, github_host, after?, source?, code_scanning? }`，响应 `{ entries: Array<{ source, alerts: [...], error?, hasNextPage?, truncated? }> }`；`source` 为 `undefined` 时聚合 `dependabot` / `code-scanning` / `secret-scanning`。
- `get_repository_metadata`：返回 `{ activity: { status: 'ready' | 'processing' | 'error', weeks: [{ week, days, total }], error? } }`，用于 Activity 区和 Pulse 的 `Repository activity` widget。
- `list_activity`：活动条目列表（解析 `items` / `activity` / `entries` 或数组）。
- `issues_list`、`list_pull_requests`：Pulse 的 `Issues` / `Pull requests` 列表 widget。
- 命令均在 `wsInvoke(..., { timeoutMs, queueIfDisconnected: false, signal })` 下调用；不保留任何演示回退：超时、断线、错误或空数据直接显示原版风格空态/错误横幅，未登录显示 `GithubSignInPrompt`（真实数据由 `backend/src/commands/insights.ts` 的 GitHub REST 聚合提供）。
- Reorder 对话框文案：`Reorder ${itemType}`、`Move ${name} up` / `Move ${name} down`、`Already first` / `Already last`、`At least two ${itemType} are required to reorder`、`${name} moved to position ${n} of ${total}.`、`Done`。

## 原版差异与取舍

- 原版 `/activity` 路由在 `router-CRF5z5Cx.js` 中直接跳转到 `/`；本还原按 PLAN/SPEC 表保留 `/activity` 页面，展示 `RepositoryCodeRoute` 的 `Activity` 区块与 `Recent activity` 列表，并导出独立 `ActivityTicker` 组件。
- 原版 `/owner/repo/pulse` 在无仓库仪表盘页时重定向到仓库代码页（`pagesByOwner[key]` 为空即 `GuardedNavigate`）；本还原按 SPEC 表把 `/pulse` 与 `/:owner/:repo/pulse` 作为独立页面，默认创建名为 `Pulse` 的视图并挂载原版 `myn` 目录中的四类 widget（`Issues`、`Pull requests`、`Code scanning`、`Repository activity`），失败或空数据显示空态/错误横幅；新建视图仍走原版 `No widgets yet` 空态；Duplicate 生成 `${name} copy` 并立即进入内联重命名，公告 `View duplicated. Enter a name for the new view.`。
- 原版 `SpaceView` 是 905KB 的多列拖拽仪表盘引擎；本切片只还原其安全 widget 与空仪表盘的 DOM/class/文案，不重建完整拖拽、最大化、widget 选择器引擎。
- 原版图标来自 `icons-BkU4bVZY.js` 的 SVG 集合；本切片用内联 SVG 保持尺寸/`aria-hidden`/`size-16` 约定。
