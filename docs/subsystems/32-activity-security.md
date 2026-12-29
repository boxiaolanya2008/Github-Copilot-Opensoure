# 32 · 活动 / 安全 / 脉冲（Activity / Security / Pulse）

本子系统还原原版 bundle 中活动滚动条、仓库 Activity 区、全局 Security 视图与仓库 Pulse 仪表盘。
所有界面使用原版 CSS 工具类与逐字英文文案，样式来自 `frontend/src/styles/original/`。

## 目录与入口

| 路径 | 作用 |
|---|---|
| `frontend/src/features/activity/` | `ActivityTicker`、`RepositoryActivityChart`、`ActivityKindIcon`、`activityData`、`formatRelativeTime` |
| `frontend/src/features/security/` | `SecurityView`、`SecurityAlertsWidget`、`FilterSelect`、`ReorderViewsDialog`、`SecurityIcons`、`securityData`、`types` |
| `frontend/src/features/pulse/` | `PulseDashboard`、`PulseRepositoryHeader`、`PulseWidgets`、`pulseData` |
| `frontend/src/pages/ActivityPage.tsx` | `/activity`（兼容 `/:owner/:repo/activity` 嵌套参数） |
| `frontend/src/pages/SecurityPage.tsx` | `/security`、`/:owner/:repo/security` |
| `frontend/src/pages/PulsePage.tsx` | `/pulse`、`/:owner/:repo/pulse`、`/:owner/:repo/dashboards/:dashboardTabId` |
| `frontend/public` + 原版 CSS | `ActivityTicker-DW8PNh-p.css` 中 `_listRow_cnftv_1` 等类名；其余为 `App-qt0aIhk0.css` 工具类 |

## 组件与行为

### ActivityTicker（独立导出）

- 文件：`frontend/src/features/activity/ActivityTicker.tsx`，同时从 `features/activity/index.ts` 导出。
- Props：`text`、`animation: 'slide' | 'soft' | 'fade'`（默认 `slide`）、`className`、`minDisplayMs`（默认 1000）、`onDisplayedTextChange`、`animateInitial`（默认 true）、`renderText`。
- 行为：文本变化后需满足最短展示时间与秒级过渡时长才提交新条目；旧条目播放 `animate-activity-ticker-exit`（或 `-soft-exit` / `-fade-exit`），新条目播放 `animate-activity-ticker-enter`；`slide` 附加 `height: 1lh` 与上下渐隐 `mask-image`；动画结束或兜底定时器收敛为单条目。
- 导出 `ACTIVITY_READ_TRACKING_CLASSES`（`listRow` / `tableRow` / `boardTimestamp` / `boardCard` / `boardTitle`），供活动/列表行使用原 CSS 模块类名。

### ActivityPage

- 读取 `useParams<{ owner?, repo? }>()`。
- 通过 `loadRepositoryActivity` 调用 `get_repository_metadata`（有 owner/repo 时），失败回退 26 周演示活动；`loadRecentActivity` 调用 `list_activity`，失败回退演示条目。
- Header 右侧渲染 `ActivityTicker`：`Waiting for activity…` → `Commit activity is being calculated.` → `No activity in the past 6 months.` / `${n} commits in the last 6 months`。
- `Activity` 区块：加载骨架 + `Commit activity is being calculated.`；错误 alert；零活动 `No activity in the past 6 months.`；否则 `RepositoryActivityChart`（`Repository activity`、26 周柱图、悬浮时 `${value} commits · ${label}`、默认 `${total} commits in the last 6 months`）。
- `Recent activity` 区块：条目使用 `_listRow_cnftv_1`、`ActivityKindIcon`、`formatRelativeTime` 与 `formatTimestampTitle`。

### SecurityPage / SecurityView

- 视图预设与状态：默认 `All`、`@me`、`Code scanning`、`Dependabot`、`Secret scanning`；视图列表持久化在 `localStorage['copilot:security-views']`；初始加载显示 `Loading Security…`。
- 标签栏：`role="tablist"`、`aria-label="Security views"`、`data-space-dashboard-tabs`；当前视图写回 URL `?view=<id>` 并监听 `popstate`；`New view` 唯一命名规则为 `New view` / `New view 2` …。
- 视图菜单（标签右键或 `Options for ${name} view` 按钮）：`Rename`、`Duplicate`（`${name} (copy)`）、`Reorder views`（打开 `ReorderViewsDialog`）、`Delete`（多于 1 个视图时可点；确认框 `Delete view?` → `Delete view`，删除后 `View deleted.` 播报）。
- 内容：`SecurityAlertsWidget`（`key=activeView.id`），重新挂载即重置过滤器。
- `SecurityAlertsWidget`：标题由来源推导（`Security alerts` / `Code scanning` / `Dependabot` / `Secret scanning`）；`Source` 选择会同步收窄 `Severity` 选项（`secret-scanning` 仅 `All severities`）；刷新按钮重新请求；展示 `Loading … alerts…`、错误横幅 + `Retry`、截断提示、空态（无数据 vs 过滤后无匹配）与告警行（来源图标、`#number`、仓库、Severity 徽标、`Detected by … in path:line`、`Opened` 相对时间、GitHub 安全告警链接）。

### PulsePage / PulseDashboard

- 仓库头：`PulseRepositoryHeader` 渲染 `owner / repo` 与 `Code`、`Issues`、`Pull requests`、`Pulse` 导航（当前 `Pulse` 高亮）；缺少 `owner/repo` 时渲染 `Pulse` 标题头。
- 仪表盘标签栏：`aria-label="Repository dashboards"`，视图列表持久化在 `localStorage['copilot:pulse-views:<owner>/<repo>']`，默认视图 `Pulse` 挂载四类 widget；`New view` 新建空视图；视图菜单 `Rename` / `Duplicate` / `Reorder views` / `Delete`；`Options for ${name} dashboard`。
- `Add widget` 菜单列出 `Issues`、`Pull requests`、`Code scanning`、`Repository activity`，追加到当前视图。
- 空视图：`data-space-empty` + `No widgets yet` + `This dashboard is empty. GitHub widgets stay scoped to ${owner}/${repo}.`。
- 加载态：首屏数据加载显示 `Loading Dashboards...`。
- Widgets：
  - `Issues` / `Pull requests`：`issues_list` / `list_pull_requests` 数据，空/失败回退演示数据；行链接 `/:owner/:repo/issues/:number`、`/:owner/:repo/pulls/:number`。
  - `Code scanning`：复用 `SecurityAlertsWidget`（`source: 'code-scanning'`）。
  - `Repository activity`：复用 `RepositoryActivityChart` 与 `get_repository_metadata` 活动数据。

## 数据与容错

- 所有 RPC 均通过 `@/protocol/client` 的 `wsInvoke`，设置 `timeoutMs`、`queueIfDisconnected: false` 与 `AbortSignal`；卸载/切换路由会 abort。
- 后端未实现或不可达时的回退：安全告警 6 条演示告警（secret-scanning 2、code-scanning 2、dependabot 2）；最近活动 6 条；Issue/PR 各 3 条；活动柱图 26 周。
- 安全告警过滤与排序复刻原版 `qF`：去重键 `${host}:${owner}/${repo}:${source}:${number}`；secret-scanning 排最前，其后按 severity 权重（critical→note），再按创建时间升序与仓库/编号排序。

## 验证

- `npx tsc --noEmit -p frontend`：本切片文件无错误（其余错误来自并行成员尚未完成的文件）。
- 页面路径由 `frontend/src/router/routes.tsx`（redo-02）挂载：`/activity`、`/security`、`/pulse` 及 `/:owner/:repo/security`、`/:owner/:repo/pulse`。
- 视觉对照：使用 `node scripts/screenshot.mjs http://localhost:5173/security ...` 与原版同路由截图比对（需全部页面模块可解析后）。
