# 24 — 年度回顾 / 产品更新 / 诊断与 Dashboard 调研

来源目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。

## 1. 来源 chunk 与职责

| 源 chunk | 角色 |
|---|---|
| `YearInReviewDialog-B4L8nVgT.js` | 年度回顾全屏故事对话框 `YearInReviewDialog`：intro/loading、sessions、repositories/habits、models、busiest-day、identity、overview 故事页；分享菜单（Copy image / Share on X / Share on LinkedIn）、隐藏分享卡 SVG、雪景、计数动画；读取 `get_year_in_review` 返回形状。 |
| `YearInReviewSnow-BE9_ojK3.js` + `YearInReviewSnow-Cp-6J0zf.css` | 雪景组件：20 片雪花（确定性 LCG，seed 2026），`data-snow-depth`（behind/front）、`data-started`/`data-running` 可见性控制；CSS module 哈希类名 `_behind_a4omp_1`、`_track_a4omp_8`、`_snow_a4omp_13`、`_fall_a4omp_1`、`_flake_a4omp_18`、`_sway_a4omp_1`；统计色 `sessions #ff4ac0`、`days #3094ff`、`streak #6a7df0`、`repositories #23ea57`（light 为 `#0fbf3e`），暗/亮底色 `#0f1511`/`#f2f5f3`。 |
| `ProductUpdateSlides-CeqGdesQ.js` | 产品更新轮播原语：头像几何 `{cx:872.5, cy:60, r:32.5}`、分享最大用户名宽度 1025/截断 27 字符、`I got GitHub App'd! ...` 分享文案、X/LinkedIn 分享 URL（`https://gh.io/app`）、`renderShareSvg`（内联 Mona Sans @font-face、拉取头像并嵌入 `#year-in-review-share-avatar`）、`Artwork`/`CopyStack`/`Navigation`。 |
| `useAppFeatureHighlightCampaigns-DGc67UNh.js` | 特性高亮活动数据：`customize-launch-v1`、`year-in-review-2026-v1`、`auto-tiers-launch-v1`、`voice-control-intro-v1`，文案与 artwork；`ProductUpdateHighlights`（`What’s new` 轮播）、`FeatureHighlightBanner`、`FeatureHighlightHost`（本地存储 `feature-highlights` / `feature-highlight-shown-today`）。 |
| `about-dialog-CiWJNGa0.js` | 关于对话框：标题 `About GitHub Copilot`、图标 `/assets/128x128-DDOG_zJ4.png`（72×72 `size-18`）、`GitHub Copilot`（开发版 `GitHub Copilot PR`）、`Version <v>`/`Version unavailable`、`© GitHub, Inc. All rights reserved.`、`License and Open Source Notices`、`Close`。 |
| `healthCheckView-DdKQYo6V.js` | `/health` 页 `HealthCheckView`：`data-testid="health-check-view"`、标题 `Health check`；Overview / Authentication / Application / Remote / Environment / GitHub CLI + Git / Storage / Database / Logs / Raw data；`Health check` 复制与 `Export`、`Share as gist`。 |
| `healthCheckReport-CreENWfe.js` | 会话健康描述函数与纯文本报告（`=== HEALTHCHECK ===`、`=== APP STATE ===`、`=== REMOTE ===`、`=== SELECTED SESSION ===`、`=== NETWORK ===`、`=== EXPERIMENTS ===`、`=== APP LOGS ===`；报告上限 60,000 字符，日志 2,000 行，省略文案 `[... older log lines omitted to stay within the size limit ...]` / `[... report truncated to stay within the size limit ...]`）。 |
| `CopilotHealthcheckDialog-bracL6rd.js` | 健康检查入口对话框：`Dismiss` / `Open health check`，命令 `app.health-check.open`。 |
| `DiagnosticsSummaryCard-q4KY-_GX.js` | 摘要卡：`<section class="rounded-medium border border-muted bg-muted/30 p-4">` + `<h3 class="mb-3 font-semibold text-body-ui text-default">` + `<dl class="grid gap-2">`。 |
| `ProcessDiagnosticsPanel-CJXR5D9D.js` | 进程诊断面板：`get_cli_process_debug`（可带 `include_platform_cache:true`）、`get_database_version_debug`、`get_session_channel_debug`、`get_resource_subscription_debug`、`get_workspace_changes_debug`、`get_github_network_debug` / `clear_github_network_debug`、`clear_platform_cache_debug`；`cli_process_debug` 事件形状。 |
| `ProcessDiagnosticsView-C3OVfhbL.js` | `/process-diagnostics` 页面：标题 `Process diagnostics`、`Copy snapshot JSON`、`Save snapshot JSON`、refresh；2 秒刷新；保存通过 `save_diagnostics_snapshot`（kind `process`）。 |
| `WebViewDiagnosticsView-BXVaSXn_.js` | `/webview-diagnostics` 页面：标题 `WebView diagnostics`、`Copy snapshot JSON`、`Save snapshot JSON`；Responsiveness / Memory and DOM / App state footprint / Long tasks / WebSocket / Environment。 |
| `webViewDiagnosticsActivity-DlgqV9HW.js`、`webViewDiagnosticsSnapshot-KMzoWPD5.js` | WebView 快照采集：`performance.memory`、DOM 数量、localStorage/sessionStorage 字节、frame/event-loop 采样、longtask、交互探针、appState/activity 计数。 |
| `PlatformDataDiagnosticsView-DHS5uxDg.js` | `/platform-data-diagnostics` 页面：Overview（Platform data / Platform store database / Mutation queue / Checks Shadow / Issue Shadow）、Sync scopes、Recent reads and prefetches（过滤与事件表）、Item inspector（issue/pull_request 检查、checks canary）。命令 `get_platform_data_diagnostics`、`clear_platform_data_diagnostics`、`arm_platform_checks_canary`，事件 `platform_data_diagnostics`。 |
| `saveDiagnosticsSnapshot-BCRwikL5.js` | 桌面保存快照封装（toast `Diagnostics saved` / `Couldn't save diagnostics`）；Web 重建中改走 WS `save_diagnostics_snapshot`。 |
| `DashboardViewTab-CsOgsK8M.js`、`RepositoryPulseRoute-Dr44RH8s.js` | 仓库 Dashboard 标签条（`data-space-dashboard-tabs`、`Repository dashboards`、`New view`、重命名/复制/删除菜单）与 `Pulse` 默认视图；`Loading Dashboards...`；重定向到仓库默认页。 |
| `SpaceView-BQC4dodj.js`（空状态片段） | Dashboard 空状态：`No widgets yet` / `This dashboard is empty. GitHub widgets stay scoped to <owner>/<repo>.` / `Build your space` / `Track issues, pull requests and any data from your connected sources.`。 |
| `router-CRF5z5Cx.js` | 路由：`health` -> `HealthCheckView`；`/process-diagnostics`、`/webview-diagnostics`、`/platform-data-diagnostics`；`pulse` / `dashboards/:dashboardTabId` -> `RepositoryPulseRoute`。 |

## 2. RPC 命令面（bundle 实测）

| 命令 | 参数 | 返回 / 语义 |
|---|---|---|
| `get_healthcheck` | 无 | 健康快照：`ok`、`timestamp`、`app{name,version,commit,platform,arch,build_debug,exe_path}`、`runtime{pid,uptime_seconds,websocket_port,log_file}`、`auth{status,message,login,host}`、`copilot{found,version,version_error,source,bundled_version,path}`、`env{copilot_home,path_entries,path,...}`、`git`、`gh_cli`、`repo_storage`、`database`、`websocket_port`、`plugins.missing`。 |
| `get_app_state` | 无 | 由 redo-29 `backend/src/commands/app.ts` 提供，本页与其并行读取。 |
| `get_app_logs` | `{pid?, lines?}` | `string[]` 日志行（`YYYY-MM-DDTHH:MM:SS.sssZ LEVEL msg`）。 |
| `get_log_files` | 无 | `{pid,id_kind:'pid'|'instance',is_current,path,size_bytes}[]`。 |
| `export_diagnostics_zip` | `{destination?, diagnostics_text, pid?}` | `{path}`；Web 重建在 `backend/data/exports/` 生成文本快照。 |
| `share_diagnostics_gist` | `{diagnostics_text}` | `{url}`。 |
| `save_diagnostics_snapshot` | `{kind, contents}` | `{path}`；不写任意用户路径，保存到 `backend/data/snapshots/`。 |
| `get_cli_process_debug` | `{include_platform_cache?}` | `ProcessDiagnosticsSnapshot`；广播 `{type:'cli_process_debug', snapshot}`。 |
| `clear_platform_cache_debug` | 无 | `{cleared:true}`。 |
| `get_github_network_debug` / `clear_github_network_debug`、`get_session_channel_debug`、`get_database_version_debug`、`get_resource_subscription_debug`、`get_workspace_changes_debug` | 无 | 调试快照（本切片后端提供最小实现）。 |
| `get_platform_data_diagnostics` | `{inspector?:{kind,owner,repo,number}}` | `PlatformDataDiagnosticsSnapshot`；广播 `platform_data_diagnostics`。 |
| `clear_platform_data_diagnostics` | `{inspector?}` | 清空 recentEvents 并返回快照。 |
| `arm_platform_checks_canary` | `{inspector}` | 更新 `itemInspection.checksCanary` 并返回快照。 |
| `get_year_in_review` | `{year?}` | `YearInReviewReview`（year、sessions、days_with_sessions、longest_streak、repository_count、repositories、models、busiest_day、favorite_hour、favorite_weekday、deepest_conversation）。 |
| `product_updates` / `updates_check` | 无 | `{updates: ProductUpdateCampaign[], checkedAt}`（对应特性高亮活动文案）。 |
| `diagnostics_health` / `diagnostics_report` / `year_in_review` | 无 | 本切片契约别名：分别等价于 `get_healthcheck`、健康报告文本 + 快照、`get_year_in_review`。 |

## 3. UI 关键 class/文案证据（逐字）

- Health 页容器：`data-testid="health-check-view"`、`flex h-full flex-col overflow-hidden`；头部 `h-11 shrink-0`；滚动区 `@container h-full overflow-y-auto px-6 pt-8 pb-16 outline-none`；主列 `mx-auto flex w-full max-w-2xl flex-col gap-12`。
- 行布局：`flex flex-col gap-0.5 border-b border-muted/30 py-1.5 last:border-b-0 sm:flex-row sm:items-start sm:gap-4`，标签 `sm:w-40 text-body-small text-muted`，值 `min-w-0 flex-1 text-default`。
- 摘要行：`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3`（Platform/WebView 诊断使用）。
- Health 文案：`Health check`、`Check again`、`Copy all`、`Export`、`Exporting…`、`Share as gist`、`Sharing…`、`Fetching diagnostics…`、`Failed to load diagnostics`、`You can still view application logs below and use Export to save them.`、`Try again`、`Health` 区块文案见 `HealthCheckSections.tsx`。
- 进程诊断：`Process diagnostics`、`Process diagnostics` 标题、`Resource summary`、`App-owned pressure`、`Process coverage`、`System snapshot`、`Diagnostic findings`、`No obvious process issues detected in this snapshot.`、`Tracked CLI processes`、`No active CLI processes.`、`Recent CLI lifecycle events`、`Untracked app-owned roots`、`Platform cache`、`Clear cache`、`No platform cache table statistics available.`。
- WebView 诊断：`WebView diagnostics`、`Loading WebView snapshot...`、`Responsiveness`、`Frame gaps and timer drift measured in this WebView while the diagnostics page is open.`、`Reset window`、`Frame loop`、`Event loop and probe`、`Memory and DOM`、`Some WebView engines do not expose JS heap APIs; DOM and storage counts are cross-platform proxies.`、`App state footprint`、`Cardinality and text-size proxies sampled directly from zustand stores.`、`Long tasks`、`Browser PerformanceObserver long-task entries, when the WebView engine exposes them.`、`Environment`、`Copied WebView diagnostics to clipboard.`。
- Platform 诊断：`Platform data diagnostics`、`Loading platform data diagnostics...`、`Overview`、`Sync scopes`、`Local coverage and refresh state by account, repository, and item kind.`、`No platform sync scopes have been recorded yet.`、`Recent reads and prefetches`、`Clear recent diagnostics`、`No platform data reads or prefetches have been recorded yet.`、`No platform data events match these filters.`、`Show all events`、`Item inspector`、`Inspect local summary, full-detail, refresh, and mutation state without exposing stored title or body content.`、`Item reference`、`Item kind`、`Inspect item`、`Enter a reference like owner/repo#123.`、`Copied platform data diagnostics to clipboard`、`Try selecting the diagnostics and copying manually.`。
- Year in Review：全屏容器 `@container w-screen! bg-default text-default`；主网格 `mx-auto grid min-h-full w-full max-w-[1120px] content-start gap-8 px-5 pt-[clamp(2rem,10vh,6rem)] pb-8 @min-[680px]:grid-cols-2 @min-[680px]:items-start @min-[680px]:gap-6 @min-[760px]:gap-12 @min-[760px]:px-10`；宽版 `mx-auto flex min-h-full w-full max-w-[1120px] flex-col ...`；故事文案逐字来自源（见 `YearInReviewDialog.tsx`）。分享卡 `data-testid="year-in-review-share-card"`、`viewBox="0 0 2000 1125"`，统计块坐标 `(800,120,700,442) / (1500,120,500,442) / (800,562,400,443) / (1200,562,400,443)`，模型面板 `(1600,562,400,443)`，分隔线 `M800 0V1005M0 120H2000M0 1005H2000M1500 120V562M800 562H2000M1200 562V1005M1600 562V1005`。
- Dashboard：`data-space-dashboard-tabs`、`Repository dashboards`、`Pulse`、`New view`、`Options for <name> dashboard`、`Rename` / `Duplicate` / `Delete`、`Delete view?` 等。

## 4. 保真取舍与实现说明

- 原 chunk 内嵌了数段 base64 PNG（YearInReview 分享卡 artwork 与 mona 图标等，合计约 350 KB）。本重建引用 `frontend/public/assets/` 下同名原版素材（`overview-artwork-*.png`、`invitation-*.jpg`、`mona-cooking-*`、`128x128-DDOG_zJ4.png`），不把 base64 复制进源码，视觉与路径保持一致。
- 原 `YearInReviewDialog` 的 overview 统计卡数量、文案、颜色、坐标、SVG 结构均按源还原；动画用 CSS/React 状态近似 framer-motion 的淡入/计数过渡。
- 原平台/进程诊断的 feature flag（`isEnabled('platform_data_diagnostics')` 等）在本切片默认启用；`useDashboardsFlagState` 的 flag 门控在 Dashboard 中默认启用。
- 原 WebView 采集依赖多条内部 store 选择器（conversation/index、resource subscriptions、session channels 等）；重建中无这些 store 时返回零基线，仍保留完整字段与卡片结构；frame/timer/longtask/storage/memory 为真实浏览器采样。
- 原 `export_diagnostics_zip` / `save_diagnostics_snapshot` 通过 Tauri 保存对话框写用户选择路径；Web 重建只写后端数据目录（`exports/`、`snapshots/`），不写任意路径。

## 5. T25 对齐记录

- `YearInReviewDialog` intro 空态文案逐字对齐：`No saved activity to recap for <year> yet. Start a session or create a project, and keep building toward next year's recap.`；`deepest_conversation.status === 'available'` 时显示 `Your conversations kept the story going` / `You kept exploring in an existing conversation.`。
- `ProcessDiagnosticsView` 复制成功 toast `Copied process diagnostics to clipboard.`，加载/保存提示 `Wait for process diagnostics to load` / `Saving process diagnostics`；`WebViewDiagnosticsView` 保存提示 `Wait for WebView diagnostics to load` / `Saving WebView diagnostics`。
- `PlatformDataDiagnosticsView` Checks canary 描述与状态提示对齐 bundle（`Backend-only comparison for the next eligible Checks Shadow job...` 及各阻塞原因文案）；复制失败 toast `Couldn't copy platform data diagnostics` / `Try selecting the diagnostics and copying manually.`。
- `DashboardPage` 菜单新增 `Reorder views`（复用 `ReorderViewsDialog`）；删除视图改为原版确认对话框 `Delete view?` / `Delete "<name>" and all its widgets? This cannot be undone.` / `Delete view`。
