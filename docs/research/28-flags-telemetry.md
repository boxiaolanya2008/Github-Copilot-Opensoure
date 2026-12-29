# 28 — 遥测 / 特性开关 / 实验（调研）

> 来源：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
> 切片：`featureFlagStore-*`、`enabledExperimentsRegistry-*`、`ExpFlagsSettings-*`、`ExperimentalSettingsView-*`、
> `ExperimentAudienceLabel-*`、`staffAudience-*`、`useAppFeatureHighlightCampaigns-*`、`experimentRestartPrompt-*`、
> `pageViewTelemetry-*`、`pageViewTelemetryReady-*`、`newSessionModelDefaultTelemetry-*`、`perf-timeline-*`、`logger-*`、
> `SettingsRow-*`、`SettingsSection-*`、`empty-state-*`、`segmented-control-*`、`collapsible-*`、`filterMatchHighlight-*`。

## 1. 原版状态模型（featureFlagStore-Bfx7NE1N.js）

原 chunk 实际是一个多模块集合，其中与 R28 相关的是 `FeatureFlagStore`（导出别名 `m`）及辅助函数：

| 原导出 | 作用 | 还原位置 |
|---|---|---|
| `m` | `FeatureFlagStore`（实验表格/开关/快照/override） | `frontend/src/stores/featureFlagStore.ts` |
| `c`(`Te`) | 计算设置页实验列表（过滤/排序/映射视图模型） | `shared/src/domain/flags.ts` `selectExperimentRows` |
| `o`(`R`) | access level 解析 `dev > staff > all_users` | `shared/src/domain/flags.ts` `resolveAccessLevel` |
| `t`(`I`) | 实验/特性 ID 列表（大写入字符串按 `.` 拆分） | `shared/src/domain/flags.ts` `LOCAL_FEATURE_FLAGS`（精简集） |
| `E`(`f`) | `data-visual-refresh` 属性切换（主题/视觉刷新） | 未重建（属于壳层主题域） |
| `d`(`je`) | `resolve_experiments_snapshot` 拉取快照 | `flags_evaluate` |
| `f`(`Me`) | 安装订阅（account/GithubStore 变化触发 access 更新） | `featureFlagStore.refresh` |

原 store 关键语义：

- 状态：`experiments: Map<id, ExperimentState>`、`flags`、`enabledExperimentIds`、`access:{hasStaffAccess,hasDevAccess,streaming}`、
  `presentation:{sensitiveDetailsVisible,developerToolsAllowed,sideQuestionsAllowed}`、`snapshotReceived`、`snapshotVersion`、
  `backendInstanceId`、`awaitingBackendSnapshot`、`unconfirmedOverrides`、`experimentAccessVersion`、`repoMetadataServeGeneration`。
- `isEnabled(id)`：`awaitingBackendSnapshot && REPO_CACHE_IDS.has(id)` → false；否则实验存在取 `experiment.enabled`，
  隐式实验 ID（`official_office_plugins`、`custom_mcp_connectors` 等）回退为 false，否则取 `flags[id] ?? false`。
- `isOptedIn(id)`：`setAtLaunch` 恒 true；`pele_diagrams` 用 `explicitOverride ?? defaultOn` 评估；其余用 `experiment.optedIn`，回退 `isEnabled`。
- `toggle/ toggleAndWait / setOverrideAndWait`：先做 `forceDisabledRemotely` / `disabledByPolicy` 校验并抛错
  （`<id> is forced off by remote configuration.` / `<id> is disabled by a Copilot policy.`），乐观写入 `experiments` 与
  `unconfirmedOverrides`，再发 `set_experiment_override`，成功后 `applySnapshot`。
- 启用子实验时若父实验未启用会被拒绝；禁用父实验会级联禁用子实验（`d(n)`）；`ke` 是互斥映射
  `office_canvas ↔ official_office_plugins`。
- 审计：`Ee()` 生成 `{capturedAt, access, enabledExperimentIds, experiments:[...]}` 调试快照；`window.featureFlags`
  暴露 `enable/disable/toggle/list` 调试 API。
- `access` 判定：`hasStaffIdentity ?? hasGithubOrgAccess`、`hasDevIdentity ?? hasAutopilotTeamAccess`。
- 舞台/用户等级判定 `B(visibility, level)`：
  - `all_users` 或 `level === 'dev'` → true；
  - `level === 'staff'` → `visibility !== 'dev'`；
  - `level === 'github_staff'` → `visibility === 'staff' || 'github_staff'`；
  - `level === 'microsoft_staff'` → `visibility === 'staff' || 'microsoft_staff'`；
  - 否则 false。
- 默认启用 `xe(defaultOn, access)`：`defaultOn === 'none'` → false；否则 `B(defaultOn, access)`。
- 排序权重 `L = {all_users:0, staff:1, github_staff:1, microsoft_staff:1, dev:2}`，设置页按权重降序排列。
- 平台过滤：`Ce(platforms, platform)` — 未声明 `platforms` 或不支持当前平台时 `supportedOnCurrentPlatform=false`，
  除非 `includeUnsupportedPlatforms`。

### 1.1 enabledExperimentsRegistry

`enabledExperimentsRegistry-Cl2juhGs.js`：注册 `getEnabled: () => string[]` 与 `getSnapshot: () => snapshot|null`
两个回调以及订阅集合，供渲染层同步 `enabledExperimentIds`。还原为 store 在 `applySnapshot` 时将
`enabledExperimentIds` 同步到状态并递增 `experimentAccessVersion`（对应订阅通知）。

## 2. 原版实验设置界面（ExperimentalSettingsView-CxmQoCzG.js）

- 导出 `ExperimentalSettingsView`（settings 分区 `experimental-experiments`，title `Experiments`）。
- 头部：`data-settings-header` 粘性栏（`sticky -top-6 z-20 -ml-5 pl-5 pt-6 pb-3 bg-overlay backdrop-blur-md`），
  搜索框 placeholder `Filter ${G.length} experiments…`、`aria-label="Filter experiments"`、清除按钮 `aria-label="Clear filter"`；
  过滤按钮 `aria-label="Experiment filters"`（含活动指示点 `data-testid="experiment-filters-active-indicator"`）及菜单：
  `Staff only`、`All platforms`、`View as role`（`Current role`/`Dev`/`Staff (GH)`/`MSFT`/`Public`）、
  `View as platform`（`Current platform`/`Mac`/`Linux`/`Windows`）、`Show metadata`。
- 开发者（dev access）额外可见：`Reset experiments to defaults` 图标按钮；`View as:` 只读预览条
  （`Read-only preview; your account and platform are unchanged.`）与 `Clear preview`；`Show metadata`；
  右键菜单 `Copy flag name`。
- 分组顺序与标题（`run-DkIZtJt9.js`）：`canvas(Canvas)`、`inbox(Inbox)`、`sessions(Sessions)`、`remote(Environments)`、
  `models(Models)`、`agents(Orchestration)`、`diffs(Diffs)`、`system(System)`、`issues(Issues and pull requests)`、`other(Other)`。
- 实验行：`SettingsRow`（`data-settings-row`）+ `Switch`（`role="switch"` + `_track_corq5_1/_thumb_corq5_2/...` CSS module 类），
  行节点带 `data-experiment-id`、`data-experiment-visibility`、`data-experiment-parent-id`、`data-platform-supported`；
  子实验缩进 `ml-6`，不支持平台 `opacity-60`。
- 标签：`Private preview`（accent）、`ExperimentAudienceLabel`（rainbow）、`Set at launch`（attention）。
- 文案：`Requires ${parent}.`、`Forced off by remote configuration. Cannot be turned on here.`、`Disabled by Copilot policy.`、
  `Turned on when this app launched. Relaunch without COPILOT_FORCE_EXPERIMENTS to turn it off.`、
  `Available on X only.`、加载态 `Loading experiments…`、空态 `No experiments found` / `No experiments match your current filters.` / `Clear filters`、
  预览态 `Loading experiment preview…` / `Could not load this preview. Clear the preview and try again.`。
- 预览：`session_groups` 使用 video `/assets/custom-sidebar-sections-BWkTNg2i.mp4` + poster
  `/assets/custom-sidebar-sections-Bt5BugUT.png`；`gif` 有 `Animate preview` 按钮；`Preview ${name}`。
- 元数据 `<dl data-experiment-metadata>`：`Added`、`Added by`、`Review date`（过期显示 `(Overdue)` + `text-danger`）、
  `Eligible audience`、`Default on`，以及 `resolutionMetadata`（`ExP key`、`Behavior`、`ExP assignment` / `Local ExP override` / `ExP fallback`、
  `Your setting`、`Effective` / `Effective (preview)`、`Preview uses your current account's assignments.` / `Metadata unavailable`）。
- 切换行为：调 `toggle`（普通）或 `toggleAndWait`（`requiresRestart` 或 `noodles` / `remote_host_codespaces`），
  发送遥测 `settings.changed`，属性 `setting_key: feature_flag.<id>`、`value_state: enabled|disabled`、`source: experimental_settings`、
  `experiment_group`、`experiment_visibility`、`requires_restart`；需要重启时弹 `experimentRestartPrompt` toast。
- 预览通过 `preview_experiments` 拉取只读快照（role/platform），当前实现映射为 `flags_evaluate` 的
  `accessLevel`/`platform` 参数并按 `experimentAccessVersion` 缓存 key。

## 3. ExP 标志检查器（ExpFlagsSettings-BgS49i_W.js）

- 导出 `ExpFlagsSettings`。当 `managed_settings_ui` 关闭时只渲染 flags 面板；开启时显示
  `ExP and settings views` 分段控件（`ExP flags` / `Enterprise managed settings`）。
- 元信息 `exp-flags-inspector`：title `ExP flags`，description
  `Inspect App ExP assignments and temporarily override their boolean input.`。
- 头部说明：`Force App ExP inputs on or off while testing. Overrides change ExP input only; platform, access, parent, policy, consent, and remote safety gates still apply.`
- 信息框：`Temporary for this running app. Shared across windows and accounts. Cleared when the app restarts.` +
  `Baseline account: <accountId ?? 'No active ExP account'> · <Assignment attempt complete|Awaiting assignments>. Overrides are not account-scoped. Existing sessions may keep captured capabilities.`
- 搜索：`Search ExP flags`、placeholder `Filter ${L} flags by name, ID, or ExP key…`、按钮 `Clear all overrides`（禁用提示
  `An ExP update is pending.` / `No temporary overrides to clear.`）、计数 `Updating temporary ExP inputs...` /
  `${w===0?'No':w} active ${w===1?'override':'overrides'}`、粘性 `data-settings-header`。
- 错误条：`{error} Retry to refresh the current state.` + `Retry`；加载 `Loading ExP flags...`；空 `No matching ExP flags` /
  `Try a name, flag ID, or ExP key.` / `Clear search`。
- 行：select 选项 `Use ExP/default`、`Force on`、`Force off`；说明
  `Effective <On|Off> · Baseline <On|Off|unassigned>[ · <source>]`、`Feature remains <On|Off>. <explanation>`、
  `Details` / `Details for ${name}` 折叠区含 `Why this state`、`When changes apply`、`Technical details`
  （`Flag ID`、`ExP key`、`Experimental list`（`Listed when accessible`/`Hidden`）、`Saved setting access`（`Not user configurable`）、`Parent flag`），
  以及数据表 `Baseline ExP`、`Saved preference`、`Local default`（`Not reported by this backend`）、`ExP input rule`。
- 规则文案：
  - `Override`：`An ExP input replaces the saved preference or local default when present.`
  - `EnableOnly`：`An On ExP input can enable the feature. An Off input cannot turn off an enabled local preference or default.`
  - `DisableOnly`：`An Off ExP input can disable the feature. An On input cannot enable a locally disabled feature or bypass a remote safety veto.`
  - savedChoiceWins：`An ExP input replaces the local default when present. A saved preference takes precedence.`
- 临时覆盖是进程级内存态（不落盘，重启清空）；持久覆盖走 `set_experiment_override`。

## 4. 受众标签（ExperimentAudienceLabel / staffAudience）

- `staffAudience-C6CDtzGu.js`：`AUDIENCE_LABELS = { dev:'Dev', github_staff:'Staff (GH)', microsoft_staff:'MSFT', staff:'GH+MSFT', all_users:'Public' }`；
  `isStaffAudience(a) = a === 'staff' || 'github_staff' || 'microsoft_staff'`。
- `ExperimentAudienceLabel`：`github_staff` → 图标 + `Staff`（sr-only 全称 `Staff (GH)`）；`microsoft_staff` → 图标 + `MSFT`；
  `staff` → 无图标 `GH+MSFT`；全部使用 `Label variant="rainbow"`（`.label-rainbow` 类）。
- `dev` 用 `Label variant="accent"` 显示 `Dev`；`all_users` 返回 null。

## 5. 特性高亮活动（useAppFeatureHighlightCampaigns）

- 存储键：`feature-highlights`（`{completed: string[]}`）、`feature-highlight-shown-today`（`{campaignId, campaignIds?, shownAt}`，按本地日判断）。
- 活动 ID 与文案（逐字）：
  - `customize-launch-v1`：`name: Customize`、title `Make Copilot yours`、description `Add MCP servers, skills, plugins, and canvases for the way you work.`、action `Customize`，仅 `/` 路由；
  - `year-in-review-2026-v1`：`name: GitHub App'd`、title `Your 2026 had range`、description `Look back on your year, revisit your favorite models, and share your results.`、action `Get GitHub App'd`，主按钮发 `app.year-in-review.open`（`telemetrySurface: home_feature_highlight`）；
  - `auto-tiers-launch-v1`：title `New Auto tiers`、description `Steer how Auto balances cost and quality for your task, without switching models manually.`、action `Choose a tier` / `Switch to Auto`；
  - `voice-control-intro-v1`：`name: Voice control`、title `Control the app by voice`、`Dev` 标签、`Try it`，主按钮发 `voice.control.intro`（`from: highlight`）。
- Banner：`aside.relative.w-[440px].max-w-full.overflow-hidden.rounded-large.surface-floating`，关闭按钮 `aria-label="Close banner"`，次按钮 `Not now`。
- 日期工具依赖 `isSameDay-*`（按本地日比较）。

## 6. 遥测与日志

- 路由页浏览（pageViewTelemetry-BWGkDEnf.js）：
  - `handle.pageViewTelemetry = false` 关闭；否则 `{deferUntilReady, routePattern}`；`routePattern` 由父 `path` 与子 `path` 拼接（index 路由继承父路径）。
  - `pageViewReplacedPathname` 写入 location state 覆盖实际记录的 pathname（`createReplacedPathnameState`）。
  - 读取顺序：从最深 match 向上找第一个有效 handle；遇 `false` 立即返回 null。
- 事件（App-CadoFbyw.js）：`app.page_viewed`，属性 `{route_pattern}`；`deferUntilReady` 路由等待页面调用 ready 回调
  （`pageViewTelemetryReady-DLBN5alE.js` 的 context 提供）；相同 pathname 去重。
- `newSessionModelDefaultTelemetry`：
  - `settings.changed`，属性 `{setting_key:'new_session_model_default.mode', value_state, source:'sessions_settings'}`；
  - `session.preferred_model_resolved`，属性 `{outcome}`。
- `perf-timeline-BrntT81x.js`：Performance / DevTools track 记录（WS Send/Receive、Tauri Invoke、React Profiler、Interaction、Frontend span），
  敏感字段脱敏表（headers/token/prompt/...），仅在 `perfTimeline` 调试开关开启时启用。
- `logger-eUZBk5EM.js`：拦截 console 的环形缓冲（普通日志 500 条、perf 2000 条、批量 50 条、flush 间隔 5000ms），
  序列化 Error 与循环引用，`capturePerf` 收集 `perf_span`。
- 该组 chunk 主要用于本地诊断，还原时只保留与产品行为相关的遥测通道（`telemetry_track`/`telemetry_recent`）与轻量本地缓冲。

## 7. 还原决策与偏差

1. 后端只实现契约命令 `flags_evaluate` / `flags_set` / `flags_list` / `telemetry_track` / `telemetry_recent`
   （原版 `get_experiments_snapshot` / `set_experiment_override` / `get_exp_inspector` / `set_exp_dev_override` /
   `clear_exp_dev_overrides` / `preview_experiments` 语义合并进这五个命令），避免与 R30 命令面重复注册。
2. 实验目录（26 条）与描述为种子数据，部分描述取自 bundle 可见文案（如 `session_groups` 预览描述），其余为合理英文种子；
   真实快照应由后端下发，界面结构与文案均保持原版。
3. `Enterprise managed settings` 标签页在本还原中为只读占位（无 `get_account_managed_settings` 后端），
   保留原版标题/提示文案与结构。
4. `useAppFeatureHighlightCampaigns` 中语音快捷键 glyph 动态拼接简化为固定英文描述；其余文案逐字来自 bundle。
5. 预览视频 `custom-sidebar-sections-BWkTNg2i.mp4` 仅存在于提取目录，`frontend/public/assets/` 只有对应 poster；
   `<video preload="none" poster=...>` 展示 poster，不影响布局。

## 8. T27 收敛核对（以当前真实数据实现为准）

T27 重新对照 `ExperimentalSettingsView-CxmQoCzG.js`、`ExperimentalSettingsLoadingIndicator-n3rCBoay.js`、
`experimentRestartPrompt-C5MFCg0e.js`、`featureFlagStore-Bfx7NE1N.js`、`pageViewTelemetry-BWGkDEnf.js`、
`enabledExperimentsRegistry-Cl2juhGs.js`、`ExperimentAudienceLabel-B-7rogtA.js`、`staffAudience-C6CDtzGu.js`
及 `ModelProvidersSettingsView-DLdCJG2h.js` 核对现实现，下列不一致已修正：

1. 实验设置页说明文案：原实现为自创 `Choose which app features are enabled on this device.`，已改为 bundle 原文
   `Early-access features that may change or be removed. Help shape the product by trying them out and sharing feedback.`
   （`ExperimentsSettings.tsx` + `i18n/catalog.ts`，`tests` 无硬依赖）。
2. 空态 `Clear filters` 按钮：原版在空态始终渲染（`Clear filters` 会重置全部筛选），原实现仅在有搜索词时渲染；已改为始终渲染。
3. 实验行 DOM 属性：原版行节点带 `data-experiment-id`、`data-experiment-visibility`、`data-experiment-parent-id`、
   `data-platform-supported`。本地 flag 均面向所有用户/当前平台、无父实验，已补 `data-experiment-visibility="all_users"`、
   `data-platform-supported="true"`（保留已有 `data-experiment-group`）。
4. 重启提示：`experimentRestartPrompt` 原版在重启失败时弹 error toast `Restart failed` / `Please restart the app manually.`；
   在当前浏览器网页实现（无 Tauri relaunch）中为 `window.location.reload()` 增加 try/catch 并弹出同文案错误 toast。
5. `window.featureFlags` 调试 API：原版 `enable/disable/toggle` 打印
   `` `${ok ? '✅' : '❌'} Feature "${id}" ${ok ? 'enabled' : 'disabled'}` ``，`list()` 空表时打印
   `{'(no flags set)': "Use enable('bundled_git') to enable a flag"}`；已按原样对齐实现（异步 setFlag 完成后打印）。
6. 页浏览遥测 `decorateRoutesWithPageViewTelemetry`：原版第 3 个参数 `a=false` 是默认 `deferUntilReady` 并向下继承
   （`d = typeof deferUntilReady === 'boolean' ? deferUntilReady : a`，子路由递归传 `d`）；原实现固定默认 `false` 且不继承。
   已在 `shared/src/domain/flags.ts` 增加 `defaultDeferUntilReady` 参数并向子路由传播，与 `pageViewTelemetry-BWGkDEnf.js` 一致。
7. 模型提供商设置页不属于本切片（见 `docs/research/41-llm-providers.md`），但同批对齐了文案与交互。

仍未对齐（保留 feat-28 真实数据决策，不伪造 ExP 目录/快照）：
- 原版 ExP 标志检查器（`ExpFlagsSettings`：`get_exp_inspector` / `set_exp_dev_override` / `clear_exp_dev_overrides`）、
  受众/平台/角色预览（`preview_experiments`）、筛选菜单（`Experiment filters`、`Staff only`、`All platforms`、
  `View as role`、`View as platform`、`Show metadata`）、元数据块（`Added` / `Added by` / `Review date` / `Eligible audience` /
  `Default on` / `ExP key` / `Behavior` 等）、右键 `Copy flag name`、预览视频/预览加载态、
  `ExperimentAudienceLabel` / `staffAudience` 受众标签、`reset_experiments` 的 dev access 限制均未重建：
  原因是没有原版后端的 `resolve_experiments_snapshot` 快照与账号/组织身份数据源；这些内容在 feat-28 的“真实数据”改写中被移除，
  当前入口 `flags_evaluate` / `flags_set` / `flags_list` 只承载本地真实 flag（4 条）。
- 原版命令 `resolve_experiments_snapshot` / `set_experiment_override` 未注册别名（响应形状是 experiments map + presentation，
  与当前 `FeatureFlagSnapshot` 不兼容），仅在 `featureFlagStore` 中通过 `flags_*` 提供等价持久化；新增实验需在
  `shared/src/domain/flags.ts` 的 `FEATURE_FLAGS` 中声明。
- 本子系统遥测事件 `app.page_viewed` / `settings.changed` / `session.preferred_model_resolved` 属性名按 bundle 逐字保留，
  但只写入本地 `records(collection='events')`（需 `telemetry.enabled`），不是原版远端 telemetry。
