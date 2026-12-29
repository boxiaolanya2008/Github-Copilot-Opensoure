# 24 — 年度回顾 / 产品更新 / 诊断与 Dashboard（子系统）

## 拥有文件

| 路径 | 职责 |
|---|---|
| `shared/src/domain/diagnostics.ts` | 诊断/年度回顾/更新检查相关的命令常量、响应类型、健康状态格式化助手。 |
| `backend/src/commands/diagnostics.ts` | 诊断 RPC 模块（`registerCommands`），动态加载自 `backend/src/commands/*.ts`；真实采集运行时、Git/gh/copilot 探测、SQLite 表与行数、provider/登录状态、日志、年度回顾统计、GitHub Releases 更新检查。 |
| `frontend/src/features/diagnostics/**` | HealthCheckView、Process/WebView/PlatformData 诊断视图、healthCheckReport、hooks、共享 UI 原子与图标。 |
| `frontend/src/features/yearInReview/**` | YearInReviewDialog、YearInReviewSnow、YearInReviewArtwork、yearInReviewModel。 |
| `frontend/src/features/productUpdates/**` | ProductUpdateSlides、ProductUpdatesPanel、通用 ProductUpdateHighlights/FeatureHighlightBanner、AboutDialog。 |
| `frontend/src/pages/HealthPage.tsx` | `/health`（并兼容 `/process-diagnostics`、`/webview-diagnostics`、`/platform-data-diagnostics` 的 pathname 选择）。 |
| `frontend/src/pages/DashboardPage.tsx` | `/dashboard`、`/dashboards/:dashboardTabId`、`/:owner/:repo/dashboard`：通过真实 `get_repository` 校验仓库后的三态视图；无 owner/repo 时显示选择仓库空态。 |
| `docs/subsystems/24-misc-features.md` | 本子系统说明。 |

## 后端命令（`backend/src/commands/diagnostics.ts`）

- 健康与日志：`get_healthcheck`（别名 `diagnostics_health`）、`diagnostics_report`、`get_app_logs`、`get_log_files`、`export_diagnostics_zip`、`share_diagnostics_gist`、`save_diagnostics_snapshot`。
- 进程：`get_cli_process_debug`（广播 `cli_process_debug`）、`clear_platform_cache_debug`、`get_github_network_debug` / `clear_github_network_debug`、`get_session_channel_debug`、`get_database_version_debug`、`get_resource_subscription_debug`、`get_workspace_changes_debug`。
- 平台数据：`get_platform_data_diagnostics`、`clear_platform_data_diagnostics`、`arm_platform_checks_canary`（广播 `platform_data_diagnostics`）；当前构建无 platform store，返回 `platformStoreEnabled:false` 与空事件。
- 回顾与更新：`get_year_in_review`（别名 `year_in_review`，可传 `year`）、`product_updates`（无公告时 `updates: []` + `appVersion`）、`updates_check`（GitHub Releases API）。

## 真实数据采集口径

### Health（`get_healthcheck` / `diagnostics_health`）

- `app.version` 来自 `APP_VERSION = '0.2.0'`（与根 `package.json` 一致）；`app.commit/branch` 不再伪造。
- `runtime`：`pid`、`uptime_seconds`、`websocket_port`、`node_version`、`websocket_connections`（由 `server.ts` 连接表实时计数，经 `index.ts` 注入 `connectionCount`）、`memory_rss_bytes`、`memory_total_bytes`、`started_at`、`log_file`。
- `auth` / `github`：读取 `accounts` 记录（`getActiveStoredAccount` / `loadStoredAccounts`）；未登录返回 `status:'missing'` 与英文引导文案，token 不进入响应。
- `git` / `gh_cli` / `copilot`：真实 `spawnSync` 探测 `--version`（Windows 经 shell），未找到时 `found:false` 且 `version_error` 为可读英文；`gh_cli.meets_minimum_version` 对比 `2.40.0`。
- `env`：`COPILOT_HOME` 或 `~/.copilot` 真实存在性、`PATH` 条目数。
- `repo_storage`：`backend/data/repos` 真实可写探测（首次探测创建）。
- `database`：`SELECT 1`、`PRAGMA journal_mode`、`sqlite_master` 中非 `sqlite_%` 表的真实行数、数据库文件大小；缺少 `kv`/`records` 时 `status:'error'` 并在 `schema_diagnostics.findings` 中列出。
- `providers`：来自 `llm` 模块的 `model_providers` 记录统计 `total/enabled/with_api_key`。
- `diagnostics_report` 基于上述真实健康数据生成文本。

### 日志与进程

- 日志不再有种子文本：`appendLog` 把真实诊断操作写入内存环形缓冲和 `backend/data/logs/backend-<pid>.log`；`get_app_logs` 返回当前运行日志，`get_log_files` 只返回当前 pid 的真实日志文件与大小。
- `share_diagnostics_gist` 需已登录 GitHub，真实 `POST /gists` 创建私密 gist；未登录抛 `github_unauthorized`。
- `get_cli_process_debug`：应用自身 CPU/内存来自 `process.cpuUsage()` / `process.memoryUsage()`，系统内存来自 `os`，`processCount` 来自真实 `tasklist`（Windows）或 `ps`（POSIX）；未跟踪到 CLI 子进程时 `processes: []`。

### 年度回顾（`get_year_in_review`）

- 统计当前年份（默认 `YEAR_IN_REVIEW_YEAR = 2026`，可传 `year`）真实本地记录：
  - `sessions`：`sessions` 集合中 `createdAt` 在该年的会话数；`days_with_sessions`、`longest_streak`、`busiest_day`、`favorite_hour`、`favorite_weekday` 均由这些时间计算。
  - `message_count`：`messages` + `session_messages` 中属于该年或该年会话的消息数（按集合+id 去重）。
  - `workspace_count`：`workspaces` 集合中在该年创建或更新的工作区数。
  - `repositories` / `models`：按会话的工作区仓库名/`repositoryId` 与模型（`provider::model` 取模型名）分组计数。
  - `deepest_conversation`：该年会话中消息最多的会话（标题 + 消息数）；无消息时 `unavailable`。
  - `github`：有 active token 时并行调用 `GET /search/issues`（`author:<login> type:pr|issue created:<year>-01-01..<year>-12-31`）与 `GET /search/commits`（`author:<login> author-date:<range>`）取 `total_count`；未登录 `status:'signed_out'`，请求失败 `status:'error'` 并带 `message`，计数保持 0。
- 无任何活动时各项为 0 / `null` / 空数组，前端显示真实空态，不生成假数字。

### 产品更新（`product_updates` / `updates_check`）

- `product_updates` 返回 `{ updates: [], checkedAt, appVersion, notice }`，不再内置活动幻灯片文案；前端 `productHighlightCampaigns.tsx` 只保留通用轮播/横幅组件，海报活动工厂与硬编码文案已删除。
- `updates_check`：release 仓库从环境变量 `GITHUB_RELEASES_REPO` 或 `settings:values` 的 `github.releasesRepo` / `updates.repo` 读取（`owner/repo` 格式）；未配置返回 `configured:false, available:false` 与配置提示；配置后调用 `GET https://api.github.com/repos/<repo>/releases/latest`（有 active token 时附带 Authorization），返回 `latestVersion`、`updateAvailable`（与 `APP_VERSION` 比较）、`releaseUrl`、`releaseNotes`、`publishedAt`；404 表示无发布，网络/状态错误进入 `error`。
- 前端 `ProductUpdatesPanel` 调用 `product_updates` 并可按需 `updates_check`，展示加载/错误/空态与版本信息；`AboutDialog` 通过 `get_healthcheck` 获取后端真实版本（失败回退 `APP_VERSION`）。

## 前端架构

### Health（`features/diagnostics`）

- `HealthCheckView` 并行调用 `get_healthcheck` 与 `get_app_state`；失败显示 `Failed to load diagnostics` 与 `Try again`；刷新时保留旧快照并在失败时展示旧结果提示。已删除硬编码的 `ahp/1.0` / `copilotd 1.0.42` 远端版本。
- 分区顺序：`Selected session`（URL `?session=` 时）→ Overview → Authentication → Application → Remote（无真实远端版本时隐藏）→ Environment → GitHub CLI/Git → Storage → Database → Logs → Raw data。
- Overview 新增 Node.js、Model providers（`X configured of Y saved` / `Not configured`）、WebSocket connections 行；Application/Runtime 新增 Node.js、WebSocket connections、Memory (RSS)、Started；Database 新增 Journal mode、Size、各表行数（`Table <name>`）。
- Logs 区：`get_log_files` → 默认选当前 pid → `get_app_logs {pid, lines:500}`；级别过滤按 `^\d{4}-\d{2}-\d{2}T\S+\s+(TRACE|DEBUG|INFO|WARN|ERROR)\s`。

### 其他诊断页

- `ProcessDiagnosticsView`：每 2 秒请求 `get_cli_process_debug` 并监听 `cli_process_debug`；当前数据源为真实后端进程指标与系统进程数，无 CLI 子进程时进程表显示空态；复制成功 toast `Copied process diagnostics to clipboard.`，加载/保存提示 `Wait for process diagnostics to load` / `Saving process diagnostics`。
- `WebViewDiagnosticsView`：浏览器内真实帧间隔/事件循环延迟/长任务采样；保存提示 `Wait for WebView diagnostics to load` / `Saving WebView diagnostics`。
- `PlatformDataDiagnosticsView`：请求 `get_platform_data_diagnostics`；当前返回 platform store 禁用与空事件表，Item inspector 无数据；Checks canary 区块文案对齐 bundle（`Backend-only comparison for the next eligible Checks Shadow job...`、`Checks Shadow must be active with Shadow authority.`、`A checks canary request is being armed.`、`The checks canary request is unconfirmed. Refresh platform data diagnostics before trying again.`、`This pull request already has an active checks canary request.`、`Checks canary rollout is disabled.`）；复制失败 toast `Couldn't copy platform data diagnostics` / `Try selecting the diagnostics and copying manually.`。

### Year in Review（`features/yearInReview`）

- `YearInReviewDialog` 接受 `{review?, error?, onRetry?, onClose, user?, canShare?}`；未传 `review` 时自行 `wsInvoke('get_year_in_review')`。
- 空态判定使用 `hasReviewActivity`（sessions/messages/workspaces/GitHub 计数全为 0 才显示空态）；有 messages/workspaces/GitHub 活动但无 sessions 时显示 `local-activity` 幻灯片。
- intro 空态文案逐字对齐 bundle：`No saved activity to recap for <year> yet. Start a session or create a project, and keep building toward next year's recap.`；`deepest_conversation.status === 'available'` 且无会话时显示 `Your conversations kept the story going` / `You kept exploring in an existing conversation.`。
- Overview 幻灯片新增 "Local and GitHub activity in <year>" 区块（Messages、Workspaces，登录时加 Pull requests/Issues/Commits）；未登录/失败显示对应提示。
- 其余幻灯片生成规则、分享卡 SVG/菜单、自动播放保持原还原；`canShare` 仍要求 `sessions > 0`。

### Product updates（`features/productUpdates`）

- `ProductUpdateSlides` 导出原语、`buildShareText/Url`、`renderShareSvg` 等（供年度回顾分享使用）。
- `productHighlightCampaigns.tsx` 只保留通用 `ProductUpdateHighlights`（至少 2 条更新才渲染）与 `FeatureHighlightBanner`、`productUpdateArtworkSizeClass`。
- `ProductUpdatesPanel` 展示真实公告（当前为空态 `No product updates yet`）、版本与 `Check for updates`。
- `AboutDialog`：`About GitHub Copilot`，默认展示后端健康检查返回的版本。

### Dashboard（`pages/DashboardPage.tsx`）

- 仅从路径解析 `owner/repo`（无默认假仓库）；通过 `get_repository` 加载仓库，呈现加载/错误（可重试）/就绪三态。无 owner/repo 时显示 `No repository selected` 空态并引导回首页。
- 视图元数据仍存于 `localStorage['copilot-repo-dashboards-v1']`：标签选择、`New view`、重命名、Duplicate、Reorder views（复用 `ReorderViewsDialog`，`itemType="dashboards"`）、Delete、空视图 `No widgets yet` 保持原交互。
- 删除视图使用原版确认对话框：标题 `Delete view?`、正文 `Delete "<name>" and all its widgets? This cannot be undone.`、按钮 `Cancel` / `Delete view`（替代 `window.confirm`）。

## 验证

```bash
npx tsc -p shared/tsconfig.json --noEmit
npx tsc -p backend/tsconfig.json --noEmit
npx tsc -p frontend/tsconfig.json --noEmit
```

- `shared` 全量通过；`backend` 中本切片 `diagnostics.ts`、`server.ts`、`index.ts` 无类型错误（其余错误来自 `insights.ts`/`spaces.ts` 等其他成员文件）。
- `frontend` 中本切片文件（diagnostics/yearInReview/productUpdates/HealthPage/DashboardPage）无类型错误。
- 已用 tsx 冒烟验证：`get_healthcheck`（版本 0.2.0、Node v24、WS 连接数注入、未登录 missing、0 providers、SQLite kv/records 行数、Git 2.55.0 与 gh 2.96.0 真实探测、copilot 未安装）、`diagnostics_report`、`get_app_logs`/`get_log_files`、`get_cli_process_debug`（真实系统进程数）、`get_platform_data_diagnostics`（disabled 空快照）、`get_year_in_review`（空库全 0；插入 2 个 2026 会话 + 3 条消息 + 1 个工作区后 sessions=2、message_count=3、workspace_count=1、longest_streak=2、repository_count=2、deepest_conversation turns=2、github signed_out）、`product_updates`（空）、`updates_check`（未配置提示）。

## 已知差异 / 未做项

- Dashboard 未实现仓库 Pulse 小组件与 widget 选择器，仅保留真实仓库校验 + 标签条 + 空视图状态。
- 平台数据诊断（PlatformDataDiagnosticsView）无真实平台存储，显示禁用状态。
- 未编写独立单元测试文件（`tests/` 不属于本成员写入范围），以 tsc 与命令冒烟替代。
