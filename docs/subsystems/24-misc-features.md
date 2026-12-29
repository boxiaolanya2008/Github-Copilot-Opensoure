# 24 — 年度回顾 / 产品更新 / 诊断与 Dashboard（子系统）

## 拥有文件

| 路径 | 职责 |
|---|---|
| `shared/src/domain/diagnostics.ts` | 诊断/年度回顾/产品更新相关的命令常量、全部响应类型、健康状态格式化助手（`formatByteSize`、`formatPercent`、`formatClockTime`、`formatDateTime`、日志级别过滤、Copilot/Git 来源归一化、版本不匹配判断）。 |
| `backend/src/commands/diagnostics.ts` | 诊断 RPC 模块（`registerCommands`），动态加载自 `backend/src/commands/*.ts`。 |
| `frontend/src/features/diagnostics/**` | HealthCheckView、Process/WebView/PlatformData 诊断视图、healthCheckReport、hooks、共享 UI 原子与图标。 |
| `frontend/src/features/yearInReview/**` | YearInReviewDialog、YearInReviewSnow、YearInReviewArtwork、yearInReviewModel。 |
| `frontend/src/features/productUpdates/**` | ProductUpdateSlides、productHighlightCampaigns、AboutDialog。 |
| `frontend/src/pages/HealthPage.tsx` | `/health`（并兼容 `/process-diagnostics`、`/webview-diagnostics`、`/platform-data-diagnostics` 的 pathname 选择）。 |
| `frontend/src/pages/DashboardPage.tsx` | `/dashboard`、`/dashboards/:dashboardTabId`：仓库 Dashboard 标签条与视图管理（localStorage 持久化），默认 `Pulse` 视图与空状态。 |
| `docs/research/24-misc-features.md` / `docs/subsystems/24-misc-features.md` | 调研与子系统说明。 |

## 后端命令（`backend/src/commands/diagnostics.ts`）

- 健康与日志：`get_healthcheck`（别名 `diagnostics_health`）、`diagnostics_report`、`get_app_logs`、`get_log_files`、`export_diagnostics_zip`、`share_diagnostics_gist`、`save_diagnostics_snapshot`。
- 进程：`get_cli_process_debug`（广播 `cli_process_debug`）、`clear_platform_cache_debug`、`get_github_network_debug` / `clear_github_network_debug`、`get_session_channel_debug`、`get_database_version_debug`、`get_resource_subscription_debug`、`get_workspace_changes_debug`。
- 平台数据：`get_platform_data_diagnostics`、`clear_platform_data_diagnostics`、`arm_platform_checks_canary`（广播 `platform_data_diagnostics`）。
- 回顾与更新：`get_year_in_review`（别名 `year_in_review`）、`product_updates`、`updates_check`。

数据持久化：使用 `backend/src/db.ts` 的 KV（`diagnostics:logs`、`diagnostics:year_in_review`、`diagnostics:platform_cleared_at`、`diagnostics:platform_cache_*`、`diagnostics:gist_url`）。文件输出只落在 `backend/data/exports/` 与 `backend/data/snapshots/`，文件名由服务端生成（kind 白名单 `[a-z0-9_-]`，其余回退 `snapshot`）。

`get_healthcheck` 基于真实运行环境（`process.platform/arch/execPath`、`process.uptime()`、`os.totalmem/freemem`）生成；`repo_storage` 的真实目录为 `backend/data/repos`（首次探测时创建并检查可写）；`database` 报告 schema version 12（与本地 SQLite 结构一致）；`auth` / `copilot` / `gh_cli` / `git` 返回与界面一致的演示状态（`octocat`、Copilot Runtime `1.0.42`、gh `2.67.0`、Git `2.47.1`）。

## 前端架构

### Health（`features/diagnostics`）

- `HealthCheckView` 并行调用 `get_healthcheck` 与 `get_app_state`；失败显示 `Failed to load diagnostics` 与 `Try again`；刷新时保留旧快照并在失败时展示旧结果提示。
- 分区顺序：`Selected session`（URL `?session=` 时）→ Overview → Authentication → Application → Remote → Environment → GitHub CLI/Git → Storage → Database → Logs → Raw data。
- `HealthComponentsGrid` 直接导出上述核心区块（Overview/Auth/Application/Remote/Environment/GitCli/Storage/Database），按原版 `data-section-id` 命名（`diagnostics-overview`、`diagnostics-auth`、`diagnostics-app`、`diagnostics-remote`、`diagnostics-environment`、`diagnostics-git`、`diagnostics-storage`、`diagnostics-database`、`diagnostics-selected-session`、`diagnostics-logs`、`diagnostics-raw`）。
- Logs 区自带状态：`get_log_files` → 默认选当前 pid → `get_app_logs {pid, lines:500}`；级别过滤按原版正则 `^\d{4}-\d{2}-\d{2}T\S+\s+(TRACE|DEBUG|INFO|WARN|ERROR)\s`。
- `copy all` / `Raw data` 通过 `buildHealthReportText` 生成与 `healthCheckReport-*.js` 一致的文本；`Export` 调 `export_diagnostics_zip`；`Share as gist` 调 `share_diagnostics_gist` 后复制 URL。
- 复制失败统一 toast `Copy failed` / `Couldn't copy to clipboard.` 或对应描述（使用 `@/stores/notificationStore` 的 `showToast`）。

### 其他诊断页

- `ProcessDiagnosticsView`：`useProcessDiagnostics({enabled, intervalMs:2000})` 每 2 秒请求 `get_cli_process_debug` 并监听 `cli_process_debug` 事件；`ProcessDiagnosticsPanel` 渲染摘要卡、findings、按生命周期徽章着色的进程表（可展开 topProcesses/appExtension/sessionIds）、生命周期表、untracked roots 表、平台缓存统计与 Clear cache。保存走 `saveDiagnosticsSnapshot('process', json)`。
- `WebViewDiagnosticsView`：`useWebViewDiagnostics` 在页面打开期间用 `requestAnimationFrame` 测 frame gap、50ms interval 测 event-loop lag、`PerformanceObserver('longtask')` 收集长任务（不支持时降级）、读取 `performance.memory`/DOM/localStorage/sessionStorage；`runInteractionProbe` 产生 complete/failed 状态；每秒生成快照。字段结构见 `WebViewDiagnosticsSnapshot`。保存走 `saveDiagnosticsSnapshot('webview', json)`。
- `PlatformDataDiagnosticsView`：`usePlatformDataDiagnostics` 请求 `get_platform_data_diagnostics` 并监听 `platform_data_diagnostics`；支持 `inspect`（引用格式 `owner/repo#123`）、`clearRecent`、`armChecksCanary`；事件表支持 Source/Result/Cache tier/Surface 四维过滤；Item inspector 显示 summary/full-detail/freshness/live/unresolved mutations 及 PR 的 checks canary 区块（`Normalized checks canary` / `Arm checks canary`）。

### Year in Review（`features/yearInReview`）

- `YearInReviewDialog` 接受 `{review?, error?, onRetry?, onClose, user?, canShare?}`；未传 `review` 时自行 `wsInvoke('get_year_in_review')`。
- 故事页生成规则与源一致：sessions（`Big ideas`/`You made space for ideas`）、repositories（`Your habits`，标题由 favorite_hour 决定：`Night owl energy`/`Early bird energy`/`You found your rhythm`/`You kept your own hours`/`Your regular haunts`）、models（`Your lineup`）、busiest-day（`Big day energy`）、identity（`A little about you`：`The deep diver`/`The repo explorer`/`The idea collector`/`You kept the conversation going`）、overview（`Your year`，宽版，内含统计网格与模型/仓库列表）。
- 顶部章节进度条 `Your year chapters`，自动播放 7 秒/页（`prefers-reduced-motion` 关闭），末页显示 `Replay recap`。
- 隐藏分享卡 `ShareCard`（`viewBox 0 0 2000 1125`）→ `renderShareSvg`（ProductUpdateSlides 导出）→ canvas 转 PNG → `navigator.clipboard.write`；分享菜单 `Copy image` / `Share on X` / `Share on LinkedIn` 使用原版文案与 URL。
- 导出 `YearInReviewSnow`（含原 CSS 哈希类名）、`YearInReviewArtwork`、模型/日期格式化与 `ReviewSlide` 类型。

### Product updates（`features/productUpdates`）

- `ProductUpdateSlides` 导出 `Artwork`、`CopyStack`、`Navigation`、`ProductUpdateSlides`、`ReducedMotionContext`、`useShareReducedMotion`、`buildShareText`、`buildShareUrl`、`renderShareSvg`、`SHARE_AVATAR_GEOMETRY`、`SHARE_URL`。
- `productHighlightCampaigns` 定义四张活动卡与对应 artwork：`YearInReviewHighlightArtwork`（invitation 图 + 雪景）、`CustomizeArtwork`（MCP 图标行）、`AutoTiersArtwork`（Efficiency/Balance/Intelligence）、`VoiceIntroArtwork`；`ProductUpdateHighlights` 实现 `What’s new` 多页轮播（`What’s new` sr-only 标题、`Close updates`、`N of M. title. description` 播报）。
- `AboutDialog`：`About GitHub Copilot` 对话框，默认版本取 `APP_VERSION = '1.8.0'`。

### Dashboard（`pages/DashboardPage.tsx`）

- 解析当前路径（非保留路由前两段视为 `owner/repo`，否则默认 `github-samples/task-dashboard`）。
- 视图元数据存于 `localStorage['copilot-repo-dashboards-v1']`：`pagesByOwner[owner/repo].viewIds`、`activeViewId`、`dashboardViewNames`；默认 `pulse` 名称 `Pulse`。
- 支持标签选择（`role="tab"`、`data-space-id`）、`New view`、重命名（dblclick 或菜单 Rename，输入框 `aria-label="View name"`）、Duplicate、Delete（仅当视图 >1，确认文案 `Delete "<name>" and all its widgets? This cannot be undone.`）。
- 空视图渲染原版空状态 `No widgets yet` / `This dashboard is empty. GitHub widgets stay scoped to <owner>/<repo>.`。`/dashboards/:dashboardTabId` 与 `?view=` 均可指定视图。

## 验证

```bash
npx tsc -p shared/tsconfig.json --noEmit
npx tsc -p backend/tsconfig.json --noEmit
npx tsc -p frontend/tsconfig.json --noEmit
npm run build -w frontend
```

- `shared`/`frontend` 全量通过；`backend` 中本切片 `diagnostics.ts` 无类型错误（其余错误来自 `voice.ts`/`workflows.ts` 等其他成员文件）。
- 已通过 tsx 脚本对 `diagnostics.ts` 的 16 个命令做冒烟调用（`get_healthcheck`、`diagnostics_report`、`get_app_logs`、`get_log_files`、`get_cli_process_debug`、`get_platform_data_diagnostics`、`arm_platform_checks_canary`、`clear_platform_data_diagnostics`、`get_year_in_review`、`product_updates`、`save_diagnostics_snapshot`、`share_diagnostics_gist` 等全部返回预期形状）。

## 已知差异 / 未做项

- Dashboard 未实现完整的 widget 选择器与仓库 Pulse 小组件（属于 redo-18/redo-32 的 SpaceView/widget 系统）；当前显示标签条 + 空状态与视图管理。
- `CopilotHealthcheckDialog` / `useCommand('app.health-check.open')` 命令注册依赖全局命令系统（redo-02/redo-05），本切片只还原 HealthCheckView 主体。
- 原 `YearInReviewDialog` 的 `useAnnounce`、复制的 `WordReveal` 与 framer-motion 动画替换为等价 CSS/React 实现；没有复制原 chunk 中内嵌 base64 图像，改用 `public/assets/` 原版素材。
- 未编写独立单元测试文件（`tests/` 不属于本成员写入范围），以 tsc、vite build 与命令冒烟替代。
