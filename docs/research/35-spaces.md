# R35 空间与小组件 — 调研（源 bundle 抽取）

源目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读）。

## 1. 相关源 chunk

| chunk | 作用 |
|---|---|
| `SpaceView-BQC4dodj.js` (905 KB) | 空间/仪表盘页面宿主、列/卡片/调整大小、内置 widget 注册表、自定义 widget 作者/过滤、布局算法 |
| `SpaceView-DiEXaOeI.js` | 再导出 `SpaceView` / `SpaceContent` |
| `SpaceWidgetState-CVQKptyY.js` | 小组件空/错状态（`data-widget-focus-fallback`、`data-selectable` 文案） |
| `SpaceContributionsWidget-Be73pEqk.js` | Contributions 内置小组件（日历热力格、`bg-contribution-0..4`、Activity overview、仓库活动列表） |
| `SpaceWidgetSourceInstallDialog-oS_UuBcE.js` | 小组件数据源安装对话框（包装 MCP 添加表单，标题 `Add ${server.label}`） |
| `WidgetCanvasSurface-DTs6jA8J.js` | 会话内画布 widget 槽位（`Unknown widget "x".`、`No data for this widget yet.`） |
| `deploymentsWidget-DfThP_d9.js` | Deployments 图表/列表部件 |
| `widgetSearch.worker-DMqu7g8E.js` | inbox/会话列表的 fzf 搜索 worker（`Widget search index is not prepared`） |
| `useWebSocketTransport-B_zITPWP.js` | `SpaceStore`（持久化名 `spaces-layout` version 10）、默认 widget `sx`、默认布局 `v$e`、内置 kind 列表 `VZe`、标签 `b$e`、布局算法 `Lb/compact` |
| `useMcpCatalogPolicy-D411cqo4.js` | MCP 表单字段与文案（`Name` / `Command` / `Arguments` / `URL` / `Source` / `Local` / `HTTP` / `SSE` / `OAuth` / `No authentication` / `Add server` / `Cancel`） |
| `spacesSessionContext-B1ULkkkM.js` | 会话上下文里的选中项信封（非空间仪表盘数据） |

## 2. 原版数据模型（SpaceStore）

持久化 store：`name: "spaces-layout"`, `version: 10`，全局 owner key `spaces:global`，默认空间 key `default`。

```
{
  spaces: [{ id, name }],                 // 初始 [{ id: 'default', name: 'My Work' }]
  lastSpaceId, editingSpaceId,
  widgets: { [spaceId]: RecordWidget[] },
  builtinWidgets: { [spaceId]: BuiltinWidget[] },
  customWidgets: { [spaceId]: CustomWidget[] },
  layouts: { [spaceId]: Layout },
  dashboardViewNames: { [viewId]: string }
}
```

- `RecordWidget` (`type: 'widget'`)：`{ id, itemType: 'issue'|'pr', repos: string[], unreadOnly?, listRenderMode?: 'list'|'table'|'board', awaitingFilters?, view: { id, name, query, collapsed, scope: { kind: 'global', itemType }, viewConfig? } }`。
- `BuiltinWidget` (`type: 'builtin'`)：`{ id, kind, name, defaultSize?, listRenderMode?, repositories?, aggregateRepositories?, securityAlertSource?, securityAlertSeverity?, codeScanningFilters?, contributionSettings?, activityFilters?, chartType?, workflowRunFilters? }`。
- `CustomWidget` (`type: 'custom'`)：`{ id, name, spec?: { version: 2, curatedRecipe?, sources[{server,tool,arguments}], blocks[{id,kind,title?,plan?}] }, filterValues?, chartType?, groupBy?, restoreError? }`。
- `Layout`：`{ columns: string[][], columnWidths: number[], sizes: { [id]: { columns: 1, rows: 1..6 } }, weights: { [id]: number } }`；初始 `Fb = { columns: [[],[],[]], columnWidths: [1,1,1], sizes: {}, weights: {} }`；最多 5 列（`A dashboard can have up to 5 columns.`），每 widget 行数 1..6。

### 默认空间 fixture（`useWebSocketTransport` 中的 `sx` / `v$e`）

默认 `My Work` 空间含 5 个记录型 widget：

| id | 标题 | itemType | query |
|---|---|---|---|
| `section-pulls-authored` | Pulls created | pr | `state:open author:@me` |
| `pulls-mentioning` | Pulls mentioned | pr | `state:open mentions:@me` |
| `section-issues-assigned` | Issues assigned | issue | `state:open assignee:@me` |
| `section-issues-mentioning` | Issues mentioned | issue | `state:open mentions:@me` |
| `section-pulls-review-requests` | Requested reviews | pr | `state:open review-requested:@me` |

默认三列：`[pulls-authored, pulls-mentioning]`、`[issues-assigned, issues-mentioning]`、`[pulls-review-requests]`。

### 内置 widget kinds（`VZe`，13 个）

`ci-speed`, `issue-flow`, `backlog-aging`, `pr-volume`, `automations`, `merge-queue`, `actions`, `deployments`, `visual-timeline`（展示名 `Changelog`）, `code-scanning`, `trending-repositories`, `trending-developers`, `contributions`。

标签映射（`b$e` + 新增三类的原名）：`CI speed`、`Issue flow`、`Backlog aging`、`PR volume`、`Automations`、`Merge queue`、`Actions`、`Deployments`、`Changelog`（原名 `Visual log`/`Visual timeline` 迁移为 `Changelog`）、`Code scanning`、`Trending repositories`、`Trending developers`、`Contributions`。

> 协调消息中列的 `notes/todo/clock/shortcuts` 在 bundle 中不存在对应 kind（仅出现 `note` 作为安全告警严重级、`shortcut` 字样）；按 SPEC v2 保真规则以 bundle 真实 kind 为准。

### 内置 widget 涉及的 RPC（bundle 中实际调用）

`author_spaces_custom_widget`、`cancel_spaces_custom_widget_authoring`、`edit_spaces_widget_filters`、`fetch_spaces_custom_widget_data`、`create_spaces_curated_widget`、`get_spaces_curated_widget_setup`、`load_spaces_widget_field_options`、`get_space_filter_suggestions`、`get_space_github_trending`、`get_space_workflow_runs`、`get_space_merge_queue`、`get_space_security_alerts`。

会话级 widget 事件（`useWebSocketTransport`）：`widget_update`（`session_id, widget_type, data, loading, version, op_id, restored`）、`widget_clear`、`inbox_widget_restored`；`widget_type` 含 `inbox`。

## 3. 原版 DOM / class / 文案

卡片外壳（`SpaceView` 内 `[data-widget-card]`）：

- 根：`@container/widget group/widget relative isolate flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-large border border-default bg-default`（拖拽时追加 `surface-floating shadow-floating-small`；聚焦环 `has-[[data-widget-title]:focus-visible]:outline-2 has-[[data-widget-title]:focus-visible]:-outline-offset-2 has-[[data-widget-title]:focus-visible]:outline-focus-default`）。
- 头部 `[data-widget-header]`：`flex min-h-9 min-w-0 shrink-0 touch-none items-center gap-x-2 px-3 py-1`（+ `cursor-grab`）。
- 标题区：`flex min-w-0 flex-1 items-center gap-1.5 text-body-ui font-semibold`；标题按钮 `[data-widget-title][data-widget-drag-handle]`，文本 `[data-widget-title-text]`；重命名输入 `aria-label="Widget name" maxLength=80`。
- 菜单（`Edit layout` / `Rename` / `Duplicate` / `Move to` / `Delete`）；删除确认：`Delete {name} widget?` / `This will remove the widget from your space. Your issues and pull requests will not be deleted.` / `Cancel` / `Delete`。
- 状态组件（`SpaceWidgetState`）：容器 `relative z-20 flex min-h-40 min-w-0 flex-1 flex-col items-center justify-center gap-2 px-4 py-6 text-center text-muted`，文案 `max-w-md wrap-anywhere text-body-small`，图标 `mb-1 opacity-60`（size 24）。
- 空空间（`qm`）：`data-space-empty`，`Build your space` / `Track issues, pull requests and any data from your connected sources.`；仓库仪表盘：`No widgets yet` / `This dashboard is empty. GitHub widgets stay scoped to {owner}/{repo}.`；图标 `size-24 text-muted`。
- 列（`Km`）：`data-space-column={index}`，`flex min-h-0 shrink-0 flex-col overflow-y-auto rounded-large`，列 `aria-label="Column {n+1}"`，`flex: {width} 1 0px; minWidth: 320`；行列表 `ul.m-0.flex.flex-1.list-none.flex-col.p-0`，`li` 最小高度 96、间距 12。
- 调整手柄 / 插入点：`data-space-resize`、`data-space-insertion`；快捷键提示 "To resize: Left and Right / Up and Down arrow keys, Enter to make all columns the same width"；`Make all columns the same width`、`Make all widgets in this column the same height`、`Resize cancelled.`。
- 仪表盘标签栏：`aria-label="Dashboards"`，`New dashboard`、删除对话框 `Delete dashboard?` / `Delete "{name}" and all its widgets? This cannot be undone.` / `Cancel` / `Delete dashboard`，空状态 `No dashboards yet` + `New dashboard`，加载 `Loading Dashboards...`。
- 记录列表：空状态 `Nothing to show` / `Items matching this filter will appear here.`，`Loading…`，`Load more`，`Retry`，`Retry loading more`，`Couldn't load more`，`Couldn't refresh items`，`Couldn't load items`，`Wait for the GitHub rate limit to reset.`。
- 图表：`Daily CI duration`、`Daily|Weekly pull request activity`、`Daily|Weekly issues opened and closed`、`Current open issues`、`Minutes`；空：`No completed CI measurements are available for this period and filter.` / `No matching activity in this period.`；`Chart settings`、`Line`/`Bars`/`Spark line`/`Stacked bars`；`Show as`：`Auto`/`List`/`Bar chart`/`Line chart`。
- Automations：`Automations`、`No automations yet.`、`Create an automation`、`No automations match these filters.`、状态 `Enabled`/`Paused`/`Failed`/`Running`/`Idle`/`Needs input`。
- Deployments：`Deployments`、`No deployments yet.`、`No deployments match these filters.`、`Cloud`、状态 `Succeeded`/`Failed`/`Running`/`Queued`/`Paused`/`Timed out`。
- Actions：`Actions`、`No workflow runs yet.`、`No workflow runs match these filters.`、状态 `Queued`/`In progress`/`Completed`，结论 `Success`/`Failure`/`Cancelled`/`Skipped`/`Action required`/`Neutral`/`Stale`/`Startup failure`/`Timed out`。
- Merge queue：`Merge queue isn't set up for the default branch.`、`No pull requests in the merge queue yet.`、`QUEUED`→`Waiting for checks`、`MERGEABLE`→`Ready to merge`、`UNMERGEABLE`→`Cannot merge`、`LOCKED`→`Locked`、`Estimated merge shortly`。
- Security alerts：`Security`、`Code scanning`/`Secret scanning`/`Dependabot`、`Critical`/`High`/`Medium`/`Low`/`Error`/`Warning`/`Note`、`Open`/`Dismissed`/`Fixed`、`No security alerts yet.` 等。
- Trending：`Trending repositories` / `Trending developers`、`GitHub's Trending page couldn't be read. Open GitHub Trending or try again later.`、`GitHub Trending is only available for repositories on GitHub.com.`、`Stars`/`Forks`/`Developer`/`Username`/`Popular repository`。
- Changelog (`visual-timeline`)：`Changelog`、`Release`、`Pre-release`、`Show all changes`、`View timeline`。
- Contributions：`Contributions in ...` / `contributions in`、`Last year`、`Contribution period`、`Less`/`More`、`No contributions`、`+N in private repositories`、`Activity overview`、`No repository activity`、`Show N more`、`Clear selection`、`Clear`、`Connect to load your contributions.`；热力格 class `size-full rounded-[2px] border transition-opacity duration-150 motion-reduce:transition-none` + `bg-contribution-{0..4}` + `border-contribution`。
- 数据源安装（`SpaceWidgetSourceInstallDialog`）：包装 MCP 添加表单，`id="dashboard-mcp-install-${server.name}"`、`name="Add ${server.label}"`、`type: 'mcp'`；表单字段/按钮来自 `useMcpCatalogPolicy`：`Name`、`Source`、`Local`/`HTTP`/`SSE`、`Command`、`Arguments`、`URL`、`OAuth`/`No authentication`、`Add server`、`Cancel`。

## 4. 结论与实现取舍

- 后端契约按协调约定：`spaces_list` / `spaces_get` / `spaces_create` / `spaces_update` / `spaces_save` / `spaces_delete` / `widgets_catalog`，另补 `spaces_install_widget_source` 支撑原版 `SpaceWidgetSourceInstallDialog` 的安装动作，另补 `spaces_reorder` 对应原版 `reorderSpaces`（`Cannot reorder dashboards at invalid positions.`）以持久化标签顺序；空间文档存 `records` 表 `collection='spaces'`，演示数据集存 `kv` 键 `spaces:datasets:<spaceId>`，数据源存 `spaces:widget-sources`。
- 重命名全部采用领域名（SpaceRecord/SpaceBuiltinWidget/WidgetDataset/WidgetCard 等），命令保持 snake_case。
- 样式全部复用原版 Tailwind 工具类与 CSS 变量（`bg-contribution-*`、`border-contribution`、`bg-control-transparent-hover`、`text-body-ui` 等），未新增主题令牌。
