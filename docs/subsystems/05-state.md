# 05 状态层与全局 store（R05 / redo-05）

写入范围：`frontend/src/lib/store.ts`、`frontend/src/lib/utils.ts`、`frontend/src/stores/appStore.ts`、
`frontend/src/stores/uiStore.ts`。调研记录见 [05-state.md](../research/05-state.md)。

## 1. `@/lib/store` — 轻量状态框架

```ts
import { createStore, useStore, createPersistedStore, shallowEqual } from '@/lib/store';

interface CounterState { count: number; increment: () => void; }
const counterStore = createStore<CounterState>({
  count: 0,
  increment: () => counterStore.setState((state) => ({ count: state.count + 1 })),
}, 'CounterStore');

function Counter() {
  const count = useStore(counterStore, (state) => state.count);
  return <span>{count}</span>;
}
```

- `createStore<T extends object>(initial: T, name?: string): Store<T>`：`getState()`、`setState(partial | updater)`、`subscribe(listener(state, previous))`；`setState` 仅在顶层键发生 `Object.is` 变化时替换 state 并通知订阅者（通知前对监听器集合做快照，回调内可安全退订）。
- `useStore(store, selector, isEqual = shallowEqual)`：基于 `useSyncExternalStore`；按 `(state, selector)` 缓存结果并使用可配置比较函数，默认浅比较，兼容内联对象 selector。
- `createPersistedStore(initial, options): PersistedStore<T>`：`options = { key, version?, name?, storage?, partialize?, migrate?, merge? }`；存储格式与原版 zustand persist 一致：`{"state": <partial>, "version": <n>}`；版本不同且提供 `migrate` 时迁移，否则回退初始值；写入失败静默降级；监听 `storage` 事件实现跨标签页同步；额外提供 `key`、`rehydrate()`、`clearStorage()`、`destroy()`。
- `shallowEqual(a, b)`：顶层键/数组元素逐一 `Object.is`。

## 2. `@/lib/utils` — 通用工具

| 函数 | 签名 | 说明 |
|---|---|---|
| `cx` | `(...values: ClassValue[]) => string` | 合并 className，支持字符串、数字、假值、对象 `{ cls: boolean }`、嵌套数组 |
| `uid` | `(prefix?: string) => string` | 优先 `crypto.randomUUID()`，否则时间戳+随机数；带 `prefix` 时形如 `prefix-<id>` |
| `formatDate` | `(value: DateInput \| null \| undefined, options?: { dateOnly?: boolean }) => string` | 原版格式 `Jan 5, 2026` / `Jan 5, 2026 · 2:03 PM`（`en-US`，无效值 `Invalid Date`） |
| `timeAgo` | `(value: DateInput \| null \| undefined, options?: { now?: DateInput; short?: boolean }) => string` | 原版 `just now` / `5m ago` / `2h ago` / `3d ago` / `4mo ago` / `1y ago`；`short` 为 `now` / `5m` ...；无效值返回 `''` |
| `formatBytes` | `(bytes: number, options?: { wholeKilobytes?: boolean }) => string` | 原版 1024 进制 `512 B` / `1.5 KB` / `2 KB`（`wholeKilobytes`）/ `1.0 MB` |
| `truncate` | `(text: string, maxLength: number, ellipsis = '…') => string` | 超长截断并追加省略号，总长度不超过 `maxLength` |
| `debounce` | `<A extends unknown[]>(fn, waitMs) => DebouncedFunction<A>` | 返回函数带 `cancel()` 与 `flush()` |

## 3. `@/stores/appStore` — 全局应用状态

导出：`appStore`（原始 store）、`useAppStore()` / `useAppStore(selector, isEqual?)`、`initializeAppStore()`、
`selectActiveAccount`、`selectIsConnected`、`selectSetting`、`resolveThemeTone`、`applyThemeToDocument`。

### 状态字段

| 字段 | 类型 | 说明 |
|---|---|---|
| `socketStatus` | `SocketStatus` | 由 `onSocketStatus` 实时同步，初值 `getSocketStatus()` |
| `bootstrapStatus` / `bootstrapError` | `'idle' \| 'loading' \| 'ready' \| 'error'` / `string \| null` | `bootstrap()` 调用 `bootstrap_app_state` 的结果 |
| `bootstrapValues` | `Record<string, string>` | `bootstrap_app_state.values`（按 store 名的 JSON 字符串快照） |
| `userSettings` | `Record<string, unknown> \| null` | `bootstrap_app_state.userSettings` |
| `graphicsCompatibilityMode` | `boolean` | 后端返回的兼容模式标志 |
| `settings` / `settingsStatus` / `settingsError` | `Record<string, unknown>` / 状态 / `string \| null` | `loadSettings()` 调用 `get_settings`、`updateSetting(key, value)` 调用 `update_setting` |
| `accounts` / `activeAccount` | `AppAccount[]` / `AppAccount \| null` | 账户列表与当前账户；供 R07 账户流写入 |
| `theme` | `ThemeState` | `{ themeName, mode, tone, source, lightTheme, darkTheme, colorVisionProfile }` |
| `hasCompletedOnboarding` | `boolean` | 与 `localStorage['copilot-onboarding']` v2 同步 |
| `sidebarSelection` | `{ kind: SidebarSelectionKind; id: string } \| null` | 侧栏当前选中项（`nav`/`session`/`workspace`/`project`/`canvas`/`customize`） |

### 动作

- `bootstrap(): Promise<void>`：调用 `bootstrap_app_state`（超时 10s），解析 `values`；若 `values['copilot-onboarding']` 含引导完成标记会同步本地存储与 `hasCompletedOnboarding`；失败时记录 `bootstrapError`，不抛出。
- `loadSettings(): Promise<void>` / `updateSetting(key, value): Promise<void>`：`updateSetting` 乐观更新 `settings`，RPC 失败时回滚并重新抛出错误。
- `setSettings(settings)` / `setAccounts(accounts)` / `setActiveAccount(account | null)`。
- `setTheme(patch)` / `setThemeMode(mode)` / `applyTheme()`：解析 tone（`system` 跟随 `prefers-color-scheme`），写入 `document.documentElement` 的 `data-theme-source`、`data-theme-tone`、`data-color-mode`、`data-light-theme`/`data-dark-theme`、`data-high-contrast`、`data-color-vision-profile`、`style.colorScheme`，并持久化到 `copilot.first-paint-theme.v2`；模块加载时应用初始主题，`system` 模式下监听系统配色变化。
- `completeOnboarding()` / `resetOnboarding()`：写 `copilot-onboarding` v2。
- `selectSidebarItem(kind, id)` / `clearSidebarSelection()`。
- `saveAppStateValue(key, value)` → `set_app_state_value`；`mergeAppStateValue(key, value, baseValue?)` → `set_app_state_value_merged`，同步更新 `bootstrapValues[key]`。
- `initializeAppStore()`：`connectSocket()` 后依次执行 `bootstrap()` 与 `loadSettings()`。

主题/引导存储键（与原版兼容，勿改）：
- `copilot.first-paint-theme.v2`：`{ themeName, mode, backgrounds: {}, appearance: { source, variants: { light, dark }, colorVisionProfile? } }`（`public/first-paint-theme.js` 读取）。
- `copilot-onboarding`：`{ state: { hasCompletedOnboarding }, version: 2 }`。

## 4. `@/stores/uiStore` — 壳层 UI 状态

导出：`uiStore`、`useUiStore()` / `useUiStore(selector, isEqual?)`、`selectToasts`、`selectRightPanel`。

对应原版 `ShellUiStore`（`useWebSocketTransport-B_zITPWP.js`），不持久化；`isSidebarCollapsed` 初始值读取 URL `?sidebar=collapsed`。

### 状态与动作

- 布局：`isSidebarCollapsed`、`isPanelPresentMode`、`isFullscreen`（同步 `html[data-fullscreen]`）、`isAppWindowActive`、`viewHeaderTone`、`isFeedbackRequested`、`createProjectMode`；动作 `setSidebarCollapsed`、`toggleSidebar`、`revealSidebar(): boolean`（返回此前是否折叠）、`reconcileSidebarCollapseForOnboarding(hasCompletedOnboarding)`、`setPanelPresentMode`、`setFullscreen`、`setAppWindowActive`、`setViewHeaderTone`、`setCreateProjectMode`、`requestShellFeedback`（请求反馈时展开侧栏；再次折叠自动撤销请求）。
- 命令面板：`showQuickOpen` 及原版 `quickOpen*` 字段、`paletteIntents`；动作 `setShowQuickOpen`（关闭时清空文件仓库/工作区上下文）、`openCommandPalette(initialValue?, intent?)`、`closeCommandPalette`、`toggleCommandPalette`、`clearQuickOpenInitialValue`、`setQuickOpenIntent`、`setQuickOpenFileRepository`、`setQuickOpenFileWorkspace`、`setQuickOpenCanvasTarget`、`setQuickOpenCanvasStartOptions`、`setQuickOpenCanvasPageRequested`、`setQuickOpenBulkActions`、`setQuickOpenResourceEnvironmentRequest`、`setQuickOpenCommandChoice`、`setQuickOpenBulkActionsPage`、`setPaletteIntent`。
- 全局弹层：`showKeyboardShortcuts`（`keyboardShortcutsContexts` 打开时写入、关闭回退 `['global']`）、`showAbout`、`showInstallCanvas`、`showCredits`、`showLicenseNotices`、`showPerformanceReport`、`showSessionUsage`、`sessionUsageSessionId`；动作 `setShowKeyboardShortcuts`、`setShowAbout`、`setShowInstallCanvas`、`setShowCredits`、`setShowLicenseNotices`、`setShowPerformanceReport`、`setShowSessionUsage`、`openSessionUsageDialog(sessionId)`。
- 右侧面板：`rightPanel: { isOpen: boolean; tab: string | null }`；动作 `openRightPanel(tab?)`、`closeRightPanel()`、`toggleRightPanel(tab?)`、`setRightPanelTab(tab)`。
- toast 队列：`toasts: UiToast[]`（`{ id, title, description?, tone, durationMs, createdAt }`）；动作 `pushToast(input): string`（返回 id）、`dismissToast(id)`、`clearToasts()`。R22 的 `notificationStore` 可复用或并存，渲染由通知层负责。

## 5. 与其他模块的契约

- 其他成员统一从 `@/lib/store` 导入 `createStore`/`useStore`（签名保持基线兼容，第二个可选参数为 store 名称）。
- 不建议直接修改 `appStore` 状态对象；通过 `appStore.getState().<action>()` 或 `useAppStore` 使用。
- `frontend/src/protocol/**` 由 R04 维护：状态层仅使用其稳定导出 `wsInvoke`、`getSocketStatus`、`onSocketStatus`、`connectSocket` 与 `SocketStatus` 类型。
- 各领域 store（`settingsStore`、`accountStore`、`sessionStore`、`workspaceStore`、`notificationStore` 等）由对应领域成员实现，不放入本子系统。

## 6. 验证

- `npx tsc --noEmit -p frontend` 通过（本子系统四个源码文件无类型错误）。
- 已运行独立脚本验证 `createStore` 变更检测/订阅、`createPersistedStore` 写入/恢复、`cx`/`uid`/`formatDate`/`timeAgo`/`formatBytes`/`truncate`/`debounce`/`shallowEqual` 输出与原版一致。

## 7. T09 复核修订（2026-12-29）

对照 `firstPaintTheme-DCN5lDeJ.js`、`firstPaintThemeSync-B4gq1ivk.js`、`scheduleIdlePrefetch-B4N-lVJ5.js` 与 `ShellUiStore` 后的变更：

- `@/lib/store`
  - `createStore` 未命名时使用 `AnonymousStore1..N`。
  - `PersistedStore` 新增 `getInitialState()`、`hasHydrated()`、`onHydrate(listener)`、`onFinishHydration(listener)`；
    `rehydrate()` 完成后回写存储并通知两类监听器。
- `@/stores/appStore`
  - `ThemeState` 字段：`themeName, mode, tone, source, lightTheme, darkTheme, visualMode, colorVisionProfile, backgrounds, imageThemeBackground?`。
  - `applyThemeToDocument(theme)`：
    - github 源：`data-theme-source=github`、`data-color-mode=tone`、`data-<tone>-theme=variant`（移除另一侧）、
      移除 `data-visual-mode`、`data-high-contrast` 取 variant 是否以 `_high_contrast` 结尾。
    - external 源：`data-theme-source=external`、移除 `data-color-mode`/`data-dark-theme`/`data-light-theme`、
      `data-visual-mode` 为非 `default` 值或移除、`data-high-contrast` 取 `visualMode === high-contrast`。
    - 公共：`data-theme-tone`、`style.colorScheme`、`data-color-vision-profile`（`none`/`legacy`/非法值视为空并移除）、
      `data-wallpaper-theme`（存在合法六位 hex `imageThemeBackground`）、`--first-paint-background`（取 `backgrounds[tone]` 的合法 hex）。
  - 首屏快照读取严格对齐原版校验：themeName/mode/backgrounds/appearance 结构、`imageThemeBackground` hex、
    github variants 正则（light：`light(?:_high_contrast)?`；dark：`dark(?:_dimmed)?(?:_high_contrast)?`）、
    external `visualMode` 为 null 或 token、`colorVisionProfile` 为 null 或 token（缺省即非法）。
  - 首屏快照写入始终包含 `colorVisionProfile`（null 或 token）；external 源 `visualMode` 为 null 表示 default；
    保留合法 `backgrounds` 与可选 `imageThemeBackground`。
- `@/stores/uiStore`
  - `setShowSessionUsage(show)` 只更新开关，不再清空 `sessionUsageSessionId`。
  - 新增 `revealSidebar()/takeSidebarReveal()` 成对语义（reveal 设置内部标记，take 读取并清除）。
  - 新增 `openQuickOpenBulkActions(page)`（面板已开则仅更新 page；否则写 bulkActions + intent=bulk-actions + 打开）、
    `openQuickOpenCommandChoice(choice)`、`useFeedbackRequest(cb)`。
  - `isFullscreen` 的 `data-fullscreen` 改为订阅比较同步（覆盖直接 `setState`）。
  - 新增 `initializeAppWindowActivity(onChange?)`：监听 focus/blur/visibilitychange；桌面运行时额外调用
    `get_app_window_activity` 校准 `isAppWindowActive`，返回清理函数。
- `@/lib/utils` 核对无差异，未改。
- 验证：`npx tsc --noEmit -p frontend/tsconfig.json` 通过。
