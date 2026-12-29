# R05 调研：原始状态层（store 框架、appStore / UI 状态、持久化键与工具函数）

来源：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据），重点切片
`stores-core-B9-ANKEp.js`、`store-BUnuLOjE.js`、`schemas-MgEdzpKQ.js`、`immer-DVzSOhz4.js`、
`core-CuZVhgoJ.js`、`event-bT9ixKH3.js`、`event-D4ipcCYP.js`、`window-B-jN6thU.js`、`window-B7MBnk5J.js`、
`onboardingStore-D0c5WrQK.js`、`firstPaintTheme-DCN5lDeJ.js`、`shellUiStore-CTSzRyz5.js`、
`sidebarStore-B3Txerv4.js`、`useWebSocketTransport-B_zITPWP.js`、`formatBytes-CoNO5eYi.js`、
`time-ago-format-1OEl4uEw.js`、`helpers-Dpun0veK.js`、`featureFlagStore-Bfx7NE1N.js`。

## 1. 原版状态框架（`stores-core-B9-ANKEp.js`）

`stores-core` 是原版的 zustand 二次封装，导出映射（minify → 语义）：

| 导出符号 | 语义 | 说明 |
|---|---|---|
| `t` (`Gi`) | `createStore` | 支持 `createStore(initializer)`、`createStore(name, initializer)`；未命名时自动生成 `AnonymousStore1..N` 名称；接入 devtools（`name`、`serialize:{map,set}`、`trace:false`）与 action 调试包装 |
| `Bt` | store hook 创建器（zustand `create`） | `F('StoreName')(initializer)` 形式创建 React hook store；store 名称如 `ShellUiStore`、`SidebarStore`、`OnboardingStore`、`GithubStore` |
| `Ft` | `persist` 中间件 | 支持 `name`/`version`/`storage`/`migrate`/`merge`/`partialize`/`onRehydrateStorage` |
| `d` / `J` / `G` 等 | JSON 存储适配与写入 | `mi/hi` = JSON get/set（带 try/catch），`yi` = 写入并广播给订阅者，`oi`/`si` = 订阅 localStorage 的 `storage` 事件（跨窗口同步） |
| `xi` | 调试开关表 | `debug.zustand.action-debugging`、`debug.zustand.console-logging` 等 `debug.*` 键，通过 `localStorage` 读写 |
| `Li` | 调试控制 API | `enableActionDebugging/disableActionDebugging/setConsoleLoggingEnabled/...` |
| `Ui` | action 包装器 | 遍历 state 上的函数属性，包装为可记录调用的 action（调试模式） |

要点：
- 原版 store 的 setter 习惯是 `e(patchOrUpdater)`，即 `setState` 同时接受对象与 `(state) => partial` 函数；`e` 在 action 内部返回部分状态。
- 持久化采用 zustand persist 的 JSON envelope：`localStorage[key] = JSON.stringify({ state: <partial>, version: <n> })`，版本不匹配时走 `migrate`。
- 跨标签页同步依赖 `window.addEventListener('storage')`。
- `schemas-MgEdzpKQ.js` 为打包的 Zod（`ZodCustom`、`lazy`、`pipe` 等），用于设置/状态数据结构校验。
- `immer-DVzSOhz4.js` 为打包的 Immer（`immer-draftable`、`immer-state`），部分复杂 store 使用不可变草稿更新。
- `store-BUnuLOjE.js`（421 KB）是以 `stores-core` + `schemas` 为基础的大型聚合模块（设置/主题/画布等），导出 `drainSettingsWrites` 等。

## 2. Tauri 原生桥接切片（非业务状态）

| 文件 | 内容 |
|---|---|
| `core-CuZVhgoJ.js` | `window.__TAURI_INTERNALS__.invoke/transformCallback/convertFileSrc`、Channel、Resource 关闭等 IPC 原语；`isTauri()` 检测 |
| `event-bT9ixKH3.js` / `event-D4ipcCYP.js` | Tauri 事件插件：`listen/once/emit/emitTo/unlisten`；`TauriEvent` 枚举（`tauri://resize`、`tauri://close-requested`、`tauri://focus`、`tauri://blur`、`tauri://theme-changed`、`tauri://drag-*` 等） |
| `window-B-jN6thU.js` / `window-B7MBnk5J.js` | Tauri Window API（`LogicalSize/PhysicalSize/Effect/ProgressBarStatus/currentMonitor/...`）及 DPI 重导出 |

这些模块只用于桌面原生层，Web 还原版由 `frontend/src/lib/native.ts`（R36）模拟；状态层只依赖其中的窗口焦点/主题变更语义（`setAppWindowActive`、系统配色监听）。

## 3. 持久化键清单（从 chunk 中 grep 到的真实键）

| 键 | 形状 / 版本 | 使用方 |
|---|---|---|
| `copilot-onboarding` | `{ state: { hasCompletedOnboarding: boolean }, version: 2 }`；`migrate: (e,t) => t < 2 ? { hasCompletedOnboarding: false } : e` | `onboardingStore-D0c5WrQK.js`（`completeOnboarding` / `resetOnboarding`） |
| `copilot.first-paint-theme.v2` | `{ themeName, mode: 'light'\|'dark'\|'system', backgrounds: { light?: '#rrggbb', dark?: '#rrggbb' }, appearance: { source: 'github'\|'external', variants?: { light, dark }, visualMode?, colorVisionProfile? } }` | `firstPaintTheme-DCN5lDeJ.js`（首屏绘制前读取，`public/first-paint-theme.js` 同构） |
| `copilot:browser-websocket-port` | 字符串端口（`localStorage` 或 `sessionStorage`，`sessionStorage` 优先） | `stores-core` 浏览器 WebSocket 配置 |
| `copilot:browser-websocket-token` | 字符串 token | 同上 |
| `copilot:browser-websocket-url` | `ws://`/`wss://` URL | 同上 |
| `copilot:browser-preview-explicit-opt-in` | `'1'` | 浏览器预览显式开启标记（`sessionStorage`） |
| URL 查询参数 `copilot_browser_preview=1` / `copilot_onboarding=complete` | 浏览器预览开关 / 引导完成提示 | `stores-core` 启动时读取 |
| `copilot:powerpoint-canvas` | JSON | `store-BUnuLOjE.js` |
| `data-visual-refresh` 等 DOM 属性 | `data-theme-source` / `data-color-mode` / `data-light-theme` / `data-dark-theme` / `data-theme-tone` / `data-high-contrast` / `data-theme-tone` / `style.colorScheme` | `firstPaintTheme` 与 `featureFlagStore` 主题应用逻辑 |
| `debug.*` | 调试开关 | `stores-core` 的 `xi` 表 |

后端同步的 app state 命令（由 redo-29 在 `backend/src/commands/app.ts` 提供）：
`bootstrap_app_state` → `{ values: Record<string,string>, userSettings, checksStorageBootstrap, graphicsCompatibilityMode }`；
`set_app_state_value` / `set_app_state_value_merged` / `set_app_state_value_if_unchanged` / `get_app_state`。
原版 `bootstrap_app_state` 用于拉取按 store 名保存的状态快照（`values[storeName]` 为 JSON 字符串）。

## 4. 原版 ShellUiStore（`useWebSocketTransport-B_zITPWP.js`，被 `shellUiStore-*` 重导出）

初始状态（`defaultShellUiState`）字段与语义：

- 布局：`isSidebarCollapsed`（初始值来自 URL `?sidebar=collapsed`）、`isPanelPresentMode`、`isFullscreen`、`isAppWindowActive`、`viewHeaderTone`、`isFeedbackRequested`、`createProjectMode`
- 命令面板：`showQuickOpen`、`quickOpenInitialValue`、`quickOpenIntent`（如 `add-github-repo`、`go-to-file`、`open-canvas`、`resume-session-by-id`、`start-from-canvas`、`bulk-actions`）、`quickOpenFileRepository`、`quickOpenFileWorkspace`、`quickOpenCanvasTarget`、`quickOpenCanvasStartOptions`、`quickOpenCanvasPageRequested`、`quickOpenBulkActions`、`quickOpenResourceEnvironmentRequest`、`quickOpenCommandChoice`、`quickOpenBulkActionsPage`、`paletteIntents: { openCreateIssue: false }`
- 全局弹层：`showKeyboardShortcuts`、`showAbout`、`showInstallCanvas`、`showCredits`、`showLicenseNotices`、`showPerformanceReport`、`showSessionUsage`、`sessionUsageSessionId`、`keyboardShortcutsContexts: ['global']`

行为：
- `setShowQuickOpen(true)` 只记录；`setShowQuickOpen(false)` 同时清空 `quickOpenFileRepository` / `quickOpenFileWorkspace`。
- `setShowKeyboardShortcuts(show, contexts)` 打开时写入上下文数组，关闭时回退 `['global']`。
- `setFullscreen` 切换 `document.documentElement` 的 `data-fullscreen` 属性。
- 侧栏折叠与引导联动：`reconcileSidebarCollapseForOnboarding()` 在 `!hasCompletedOnboarding` 或 `?sidebar=collapsed` 时折叠；`revealShellSidebar` / `takeShellSidebarReveal` 成对记录是否被自动展开；`requestShellFeedback` 请求打开反馈时展开侧栏，侧栏再次折叠会自动清除 `isFeedbackRequested`。
- `setCreateProjectMode` 的已知取值包含 `'clone'` 与 `null`。
- 本 store 不持久化，仅从 URL 读取初始折叠状态。

相关但独立的原版 store（由工作区领域负责）：
- `RightPanelStore`：按工作区记录 `openByWorkspace`、`tabByWorkspace`、`previewTabByWorkspace`、`previewPreviousTabByWorkspace`（`WorkspaceRightDrawer-*` 内定义 `F('RightPanelStore')`）；另有 `RightPanelBrowserStore`、`RightPanelTerminalStore`。
- `SidebarStore`：持久化侧栏视图模式、排序、筛选（`statusFilters`、`pullRequestFilters`、`environmentFilters`、`sourceFilters`）、`detailFields`、分组展开/折叠、固定工作区、`primaryProjectId`、`canvasOrder`、`cliSessionDaysToShow` 等，含多版本迁移（`onRehydrateStorage` 中重算显式分组）。

## 5. 原版格式化工具

| 工具 | 来源 | 行为 |
|---|---|---|
| `formatBytes` | `formatBytes-CoNO5eYi.js` | 1024 进制；单位 `KB/MB/GB/TB`；`<1024` 输出 `${n} B`；其余 `toFixed(1)`（`wholeKilobytes:true` 时首个单位 `toFixed(0)`）；循环进位直到小于 1024 |
| `timeAgo` | `time-ago-format-1OEl4uEw.js` | 阈值 60s / 60m / 24h / 30d / 12mo；文本 `just now`、`${m}m ago`、`${h}h ago`、`${d}d ago`、`${mo}mo ago`、`${y}y ago`；`short` 模式输出 `now`、`m`、`h`、`d`、`mo`、`y` |
| `formatDate` | `time-ago-format-1OEl4uEw.js` 的 `h(e,{dateOnly})` | `en-US`、`month:'short', day:'numeric', year:'numeric'`，时间 `hour:'numeric', minute:'2-digit', hour12:true`，用 `UTC` 合成日期避免时区偏移，`dateOnly` 时仅日期，否则 `日期 · 时间`；无效值为 `Invalid Date` / `Invalid Date · Invalid Date` |
| `formatHumanTime`、`formatElapsed` | `formatHumanTime-CtCpBvex.js`、`formatElapsed-u0ws5kiJ.js` | 相对时间解析/格式化（如 `5m ago`）、耗时 `5s` / `2m` / `1h 5m`（由 R27 负责更多时间格式化） |

## 6. 还原实现要点

- `frontend/src/lib/store.ts`：保留基线 `createStore`/`useStore` 导出，新增 `shallowEqual`、`createPersistedStore`（zustand persist JSON envelope、`version`/`migrate`/`merge`/`partialize`、`storage` 事件跨窗口同步、`rehydrate`/`clearStorage`/`destroy`）。`useStore` 默认浅比较并对 selector 结果做引用缓存，避免内联对象 selector 触发 `useSyncExternalStore` 无限循环。
- `frontend/src/lib/utils.ts`：`cx/uid/formatDate/timeAgo/formatBytes/truncate/debounce`，其中 `formatBytes`、`timeAgo`、`formatDate` 的输出与原版实现逐字一致。
- `frontend/src/stores/appStore.ts`：连接状态（订阅 `onSocketStatus`，初值 `getSocketStatus()`）、`bootstrap`（`bootstrap_app_state`）、设置（`get_settings`/`update_setting`，乐观更新失败回滚）、账户（`accounts` + `activeAccount`）、主题（`copilot.first-paint-theme.v2` 读写 + DOM 属性同步 + 系统配色监听）、引导完成标记（`copilot-onboarding` v2）、侧栏当前选中（`sidebarSelection`）、app state 值写入（`set_app_state_value` / `set_app_state_value_merged`）。
- `frontend/src/stores/uiStore.ts`：对应原版 `ShellUiStore` 全部字段与分格弹层开关；侧栏折叠/展开、命令面板开关、右侧面板（`rightPanel: { isOpen, tab }`）、toast 队列（`toasts`/`pushToast`/`dismissToast`/`clearToasts`）。

## 7. T09 复核：与 bundle 的差异与修正（2026-12-29）

复核切片：`stores-core-B9-ANKEp.js`、`firstPaintTheme-DCN5lDeJ.js`、`firstPaintThemeSync-B4gq1ivk.js`、
`scheduleIdlePrefetch-B4N-lVJ5.js`（live 主题应用 `Yu/Xu`）、`useWebSocketTransport-B_zITPWP.js`（`ShellUiStore`）、
`onboardingStore-D0c5WrQK.js`、`formatBytes-CoNO5eYi.js`、`time-ago-format-1OEl4uEw.js`。

### 7.1 first-paint 主题快照契约（`firstPaintTheme-DCN5lDeJ.js`）

- 键 `copilot.first-paint-theme.v2`；校验函数（原 `c`）要求：`themeName` 为 string；`imageThemeBackground` 缺省或 `^#[0-9a-f]{6}$`；
  `mode` ∈ light/dark/system；`backgrounds` 与 `appearance` 为对象；`appearance.colorVisionProfile` **必须是 `null` 或匹配
  `^[a-z][a-z0-9_-]*$` 的字符串**（缺省会被判非法）；github 源要求 `variants.light` 匹配 `^light(?:_high_contrast)?$`、
  `variants.dark` 匹配 `^dark(?:_dimmed)?(?:_high_contrast)?$`；external 源要求 `visualMode` 为 `null` 或匹配同一 token 规则。
- 应用（原 `a`/`d`）：`data-theme-source=github`、`data-high-contrast`（variant 以 `_high_contrast` 结尾）、
  `data-color-mode=tone`、`data-<tone>-theme=variant`、移除另一侧主题属性、`data-theme-tone=tone`、移除 `data-visual-mode`、
  `style.colorScheme=tone`；external 源只设置 `data-theme-tone`、`data-high-contrast`（visualMode === high-contrast）、
  `style.colorScheme` 并移除 `data-color-vision-profile`；两种源都会用 `backgrounds[tone]`（六位 hex）写
  `--first-paint-background`。
- `firstPaintThemeSync-B4gq1ivk.js` 写快照时：github 源 `appearance = { source, variants: { light, dark }, colorVisionProfile }`；
  external 源 `appearance = { source, visualMode: visualMode === 'default' ? null : visualMode, colorVisionProfile }`；
  `backgrounds` 至少含当前 tone 的背景色；有图片主题时附带 `imageThemeBackground`。

### 7.2 live 主题应用（`scheduleIdlePrefetch-B4N-lVJ5.js` 的 `Yu/Xu`）

- github 源：`data-theme-source=github`，写 `data-color-mode` 与 `data-<tone>-theme`，移除另一侧、移除 `data-visual-mode`。
- external 源：`data-theme-source=external`，**移除** `data-color-mode`/`data-dark-theme`/`data-light-theme`；
  visualMode 非 `default` 时写 `data-visual-mode`，否则移除；`data-wallpaper-theme` 由图片主题开关。
- 两源公共：`data-high-contrast`、`data-color-vision-profile`（空则移除）、`data-theme-tone`、`style.colorScheme`。

### 7.3 `ShellUiStore`（`useWebSocketTransport-B_zITPWP.js`）

- `setShowSessionUsage(t)` 仅写 `{ showSessionUsage: t }`，**不**清空 `sessionUsageSessionId`。
- `revealShellSidebar` 仅在折叠时置内部 reveal 标记并展开；`takeShellSidebarReveal` 读取并清除该标记（成对语义）。
- `isFullscreen` 的 `data-fullscreen` 通过 `subscribe` 与上次值比较后同步（直接 setState 也会生效）。
- `openQuickOpenBulkActions(page)`：面板已开时只更新 `quickOpenBulkActionsPage`；未开时写 `quickOpenBulkActions`、
  intent=`bulk-actions` 并打开。`openQuickOpenAtChoice(choice)`：写 `quickOpenCommandChoice` 并打开。
- `useShellFeedbackRequest(cb)`：当 `isFeedbackRequested && !isSidebarCollapsed` 时清除标记并调用 cb。
- `initializeAppWindowActivity(cb)`：桌面运行时通过 `get_app_window_activity` 与焦点/可见性事件同步 `isAppWindowActive`。
- 原版 `ShellUiStore` 无 `rightPanel`/`toasts`/`openCommandPalette` 等字段；这些是本重建项目扩展（右侧面板/通知层复用），保留。

### 7.4 `stores-core` persist 中间件

原版 persist 暴露 `getInitialState/hasHydrated/onHydrate/onFinishHydration/rehydrate/clearStorage/getOptions/setOptions`；
JSON envelope 为 `{ state, version }`，合并默认 `{ ...current, ...persisted }`；版本不一致且无 `migrate` 时使用初始值。
`createStore` 未传名称时自动生成 `AnonymousStore1..N`。

### 7.5 共同点（未改动）

- `formatBytes`（1024 进制、`wholeKilobytes`）、`timeAgo`（阈值与 `short` 文本）、`formatDate`（en-US + UTC 合成）与 bundle 逐字一致。
- `onboardingStore` 版本 2、存储键 `copilot-onboarding` 与迁移 `t<2 ? { hasCompletedOnboarding: false } : e` 一致。

### 7.6 修正记录

- `frontend/src/lib/store.ts`：`createStore` 匿名名称；`createPersistedStore` 补齐 `getInitialState/hasHydrated/onHydrate/onFinishHydration`，`rehydrate` 后回写与通知。
- `frontend/src/stores/appStore.ts`：`ThemeState` 增加 `visualMode/backgrounds/imageThemeBackground`；读校验严格对齐原版正则；
  `applyThemeToDocument` 区分 github/external 属性集（external 移除 color-mode/light/dark theme、写 visual-mode、`--first-paint-background`）；
  `writeFirstPaintTheme` 始终写入 `colorVisionProfile`（null 或 token），修复此前 github 源缺字段导致原版校验失败的问题。
- `frontend/src/stores/uiStore.ts`：`setShowSessionUsage` 不再清空 sessionId；新增 `takeSidebarReveal`、`openQuickOpenBulkActions`、
  `openQuickOpenCommandChoice`、`useFeedbackRequest`、`initializeAppWindowActivity`；全屏属性改由订阅同步。
- 未改动：`frontend/src/lib/utils.ts`（核对无差异）。
- 遗留（非本任务文件）：`frontend/src/stores/settingsStore.ts`（T06）另有一套 `applyThemeToDocument`，与本节主题属性契约存在重叠，后续由 T06 对齐。
