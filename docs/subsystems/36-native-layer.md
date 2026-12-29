# S36 子系统：原生桌面仿真层（native layer）

## 1. 目标与边界

在浏览器重建的原版 Copilot 桌面端中提供**与 Tauri 宿主同形**的原生能力接口，使壳层与业务组件可以在
真实 Tauri 环境、桌面仿真模式和普通浏览器三种运行时下使用同一套调用：

- 真实 Tauri：`window.__TAURI_INTERNALS__` 存在时，`invokeTauri` 直接转发到 Tauri。
- 桌面仿真：`window.__COPILOT_DESKTOP_SIM__ = true`、URL `?desktop=1` 或 `localStorage['copilot:desktop-sim']='1'`
  时，`invokeTauri` 命中 `registerSimulatedTauriCommand` 注册的处理器。
- 普通浏览器：高层能力自行回退到 Web API（Clipboard API、`window.open`、`<input type=file>`、object URL 下载、
  CSS 变量、Fullscreen API 等），不抛错。

不负责：Toast/通知展示（redo-22）、GitHub URL 解析（redo-33）、后端 RPC 命令注册（redo-29/30/04）、
应用更新完整状态机 UI（由后续设置/更新面板按本层纯函数组装）。

## 2. 文件结构

| 文件 | 职责 |
|---|---|
| `frontend/src/lib/native.ts` | 全部原生仿真 API、纯函数、React hooks、内置 Tauri 命令仿真 |
| `frontend/src/features/window/index.tsx` | `WindowChrome`、`TitleBar`、`ZoomControls`、`TrafficLights`、`WindowResizeHandles`、`useActiveTone` 等窗口 UI |
| `frontend/src/features/window/README.md` | 子模块说明 |
| `docs/research/36-native-layer.md` | 源 chunk 调研与标识符对照 |

## 3. `@/lib/native` 公开接口

### 3.1 运行时与平台

| 导出 | 说明 |
|---|---|
| `isDesktopRuntime()` | 真实 Tauri 或显式桌面仿真时为 `true` |
| `enableDesktopSimulation(enabled?)` | 切换 `window.__COPILOT_DESKTOP_SIM__` 与 localStorage 标记 |
| `invokeTauri<T>(command, args?)` | 原生调用；无宿主且无仿真处理器时抛 `TauriEnvironmentError`（消息与原版一致） |
| `registerSimulatedTauriCommand(command, handler)` | 注册/注销仿真命令处理器 |
| `detectDesktopPlatform()` / `getDesktopPlatform()` | 读取 `html[data-platform]`，缺失时按 navigator 推断 |
| `isMacOsPlatform()` / `isWindowsPlatform()` / `isLinuxPlatform()` | 平台判断 |
| `getFileManagerLabel(desktopEnvironment?)` | Finder / Explorer / Dolphin / Thunar / Files |
| `getOsInfo()` | 先 `wsInvoke('get_os_info')`，失败按 navigator 推断 `{ name, version, platform }` |
| `getAppVersion()` | Tauri `plugin:app|version`；浏览器取 `<meta name="app-version">` 或 `VITE_APP_VERSION`，默认 `0.2.0` |
| `setWindowTitle(title)` | Tauri `plugin:window|set_title`；浏览器写 `document.title` |
| `getHomeDirectory()` / `convertFileSrc(path, protocol?)` | path 插件 / asset 协议转换，浏览器降级为 `null` / 原路径 |
| `LogicalSize` / `PhysicalSize` / `LogicalPosition` / `PhysicalPosition` | DPI 单位互转类 |
| `getCurrentWindow()` / `getAllWindows()` | `DesktopWindowHandle`（最小化/最大化/全屏/标题/关闭/聚焦/拖拽/尺寸调整/`onResized`/`onFocusChanged`/`onCloseRequested`） |

内置仿真处理器：`set_windows_custom_titlebar`、`sync_native_traffic_lights`、`sync_windows_custom_titlebar_zoom`、
`open_external_url`、`plugin:app|version`、`check_for_store_update`、`reveal_current_window`、`get_app_close_work`、
`plugin:dialog|open|save`、`read_clipboard_text`、`write_clipboard_text`。

### 3.2 外部链接

- `isSafeExternalUrl(url)` / `isHttpUrlWithHost(url)`：与源 `h()` 等价的校验（协议白名单、控制字符、空白、
  U+0085、引号、主机名 `%` 拒绝、`URL` 可解析）。
- `openExternalUrl(url)` / `openExternalUrlStrict(url)`：Tauri 走 `open_external_url`，浏览器走 `window.open`。
- `openPathInDefaultApp(path)`：`wsInvoke('open_path', { path })`。
- `revealItemInFileManager(path)`：Tauri `plugin:opener|reveal_item_in_dir`。
- `sanitizeUrlForDisplay(url)` / `formatExternalUrlError(message, url)`：脱敏凭据/查询/片段并清理错误文本中的 URL。

### 3.3 剪贴板

| 导出 | 行为 |
|---|---|
| `writeClipboardText(text)` / `copyText` | 已连接时先 `wsInvoke('write_clipboard_text')`（`queueIfDisconnected:false`）→ 桌面未连接先入离线队列 → `navigator.clipboard.writeText` → 浏览器未连接再入离线队列重试 |
| `writeClipboardHtml(html, text)` | `wsInvoke('write_clipboard_html')` → `ClipboardItem(text/html + text/plain)` → 纯文本写入回退 |
| `writeClipboardImage(source)` | URL 或 Blob；SVG/非 PNG 经 canvas 转 PNG 后 base64 写入 `wsInvoke('write_clipboard_image')` → `ClipboardItem(image/png)` |
| `readClipboardText()` / `readText` | 后端 `read_clipboard_text`（2s）→ 非桌面回退 `navigator.clipboard.readText()` |
| `readClipboardContent()` | 后端 `read_clipboard_content` → `navigator.clipboard.read()` 提取 `text/plain` 与 `text/html` |
| `readPrimarySelection()` / `writePrimarySelection(text)` | `read_primary_selection` / `write_primary_selection`，失败返回 `null` / `false` |
| `useCopyToClipboard(copy?)` | `{ copied, copyToClipboard(text, { announce?, announcementElement? }) }`，1500ms 复位，aria-live 播报 |

### 3.4 文件对话框

- `openFileDialog(options?: FileDialogOptions): Promise<string | string[] | null>`：
  Tauri `plugin:dialog|open`；浏览器隐藏 `<input type=file>`，返回文件名（`multiple` 时为数组）。
- `saveFileDialog(options?): Promise<string | null>`：Tauri `plugin:dialog|save`；浏览器优先 `showSaveFilePicker`，否则返回 `defaultPath`。
- `isDialogCancelError(error)`：取消消息与 `os error 1223` 判定。

### 3.5 缩放

- 常量：`ZOOM_LEVELS = [0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]`、`MIN_APP_ZOOM = 0.75`、`MAX_APP_ZOOM = 2`、
  `APP_ZOOM_STORAGE_KEY = 'appearance.zoom'`、`APP_ZOOM_CHANGE_EVENT = 'app-zoom-change'`、
  `MACOS_TRAFFIC_LIGHT_PADDING = 86`。
- 纯函数：`snapZoomLevel`、`normalizeZoomLevel`、`nextZoomLevel`、`previousZoomLevel`、`resolveZoomShortcut`。
- 状态：`getZoomLevel`、`readStoredZoomLevel`、`applyZoomLevel(level, { forceSync? })`、`setZoomLevel`、`zoomIn`、`zoomOut`、
  `resetZoom`、`initializeAppZoom`、`subscribeZoomChange`、`applyMacOsTrafficLightZoom`、`installZoomShortcuts`、`syncNativeZoom`（内部）。
- Hooks：`useZoomLevel()`（`useSyncExternalStore` 订阅 `app-zoom-change` 与 `storage`）、`useZoomShortcuts(enabled?)`。
- 不变量：档位吸附与两位小数取整；桌面 macOS 才写 `--zoom-level` 与 `--traffic-light-padding = round(86/level)`；
  非桌面 `applyZoomLevel` 仅更新内存/存储并派发事件。

### 3.6 窗口样式与事件

- `WINDOWS_CAPTION_METRICS = { captionHeight: 40, captionButtonWidth: 46, captionButtonCount: 3, captionGap: 4 }`。
- `applyWindowsCustomTitlebar(enabled, pixelRatio?)`：写 `--windows-titlebar-height`、`--windows-caption-controls-width`、
  `--windows-caption-gap` 并切换 `html[data-windows-custom-titlebar]`。
- `resolveWindowsTitlebarColors(backdropCount)`：从 CSS 变量读色，输出 `[alpha, r, g, b]` 元组（0–255）。
- `syncWindowsCustomTitlebarColors(enabled, backdropCount?, isFullscreen?)`：签名去重、串行队列、失败日志；
  `bootstrapWindowsCustomTitlebar({ backdropCount?, isFullscreen? })`：桌面 Windows 且非全屏时执行首次同步。
- `subscribeWindowFocusAndVisibility(fn)`、`subscribeWindowBlurOrHidden(fn)`、`isPageActive()`。
- 缩放调度：`hasDocumentResizeFlag()`、`beginWindowResize()`、`isWindowResizing()`、
  `createResizeScheduler(callback, { deferWindowResize?, settleMs? })`、`useResizeSettle(callback, options?)`。
- 拖拽坐标：`normalizeDevicePixelRatio`、`currentDevicePixelRatio`、`toLogicalDragPosition(position, dpr?, zoom?)`。

### 3.7 Hooks 与其他工具

| 导出 | 说明 |
|---|---|
| `clamp(value, min?, max?)` | 默认上下界 `±(2^53-1)` |
| `downloadBlob(blob, filename)` | `<a download>` 点击后释放对象 URL |
| `useDebouncedValue(value, delayMs)` | 值防抖 |
| `useDebouncedCallback(callback, delayMs, { leading?, maxWait?, trailing?, onChangeBehavior? })` | 返回带 `cancel`/`flush` 的函数；卸载时按 `onChangeBehavior` 处理 |
| `useOnClickOutside(targets, handler, enabled?)` | 捕获阶段 `pointerdown`，支持单个或多个 ref |
| `useHotkey(definition, handler, { enabled?, preventDefault?, stopPropagation?, ignoreRepeat?, target? })` | 字符串（`mod+k`、`shift+?`、`escape` 等）或对象定义；`mod` 在 macOS 为 meta，其他平台为 ctrl |
| `useFocusTrap<T>(active, { initialFocusRef?, restoreFocus?, onEscape? })` | 返回容器 ref；自动聚焦首个可聚焦元素、Tab/Shift+Tab 循环、失活恢复原焦点 |
| `getFocusableElements(container)` | 按原版可聚焦校验规则筛选 |
| `usePageActive(callback, intervalMs, enabled?, active?)` | 页面可见且聚焦（`document.visibilityState === 'visible' && document.hasFocus()`）时首次立即执行并定时轮询 |
| `useTrafficLightPointerState()` | 同步 Alt 按键状态（keydown/keyup/blur/visibilitychange） |

### 3.8 应用更新纯函数

- `classifyReleaseChannel(version)` → `'stable' | 'nightly' | 'prerelease'`；`formatReleaseChannelLabel(version)` →
  `Stable release` / `Prerelease`。
- `UPDATE_ERROR_MESSAGES`、`UPDATE_STORAGE_KEYS`、`isNightlyAccessError(error)`、
  `isUpdateSignatureVerificationError(message)`、`extractDeferredUpdateReason(error)`、`describeUpdateFailure(error, action)`。
- `checkForStoreUpdate()`：桌面端 `check_for_store_update`，非桌面抛 `Microsoft Store updates require the desktop app.`。

## 4. `@/features/window` 组件

| 导出 | 结构/行为 |
|---|---|
| `WindowChrome({ children, className? })` | 外层 `div.h-screen.min-h-0` + `div.h-full.min-h-0[data-window-chrome-content]`；补写 `html[data-platform]`；挂载 `initializeAppZoom()` 与 `useZoomShortcuts()`；macOS 渲染 `TrafficLights`，Windows 渲染 `WindowResizeHandles`；按全屏状态同步 Windows 自绘标题栏 |
| `TitleBar({ title?, leading?, trailing?, children?, className?, split?, dragRegion?, tone? })` | `header` 使用 `data-window-header="split"`（`split` 时）、`data-tauri-drag-region`、`data-header-tone`；尾部操作区带 `data-window-caption-anchor`（Windows）与 `data-tauri-drag-region="false"`；Windows 追加隐藏 `[data-window-caption-spacer]` |
| `TrafficLights(props?)` | 仅 macOS 渲染；精确复刻原版 `group fixed z-[200] flex` 容器、style、`data-testid="custom-traffic-lights"`、14px 三色按钮与 SVG 图标；支持 `isFocused`/`tone`/`isFullscreen`/`onClose`/`onMinimize`/`onZoom` 覆盖 |
| `ZoomControls({ className?, showReset? })` | 缩放工具组：`Zoom out` 按钮、百分比显示、`Zoom in` 按钮、`Reset zoom level` 按钮（`zoom === 1` 时禁用） |
| `WindowResizeHandles()` | 桌面 Windows 未最大化时的顶部三向透明手柄（`z-[10001]`，宽度 `8px / var(--zoom-level, 1)`），触发 `startResizeDragging` |
| 默认导出 | `WindowChrome` |

## 5. 降级矩阵

| 能力 | 真实 Tauri | 桌面仿真（`?desktop=1`） | 普通浏览器 |
|---|---|---|---|
| `invokeTauri` | `__TAURI_INTERNALS__.invoke` | 注册的仿真处理器 | 抛 `TauriEnvironmentError` |
| 剪贴板文本 | 后端 `wsInvoke`（先）→ Clipboard API | 后端（若已连接）→ Clipboard API → 离线队列 | 后端（若已连接）→ Clipboard API → 离线队列 |
| 外部链接 | `open_external_url` | 仿真处理器 → `window.open` | `window.open(..., 'noopener,noreferrer')` |
| 文件对话框 | 原生 dialog 插件 | `<input type=file>` / `showSaveFilePicker` | 同左 |
| 缩放 | 原生 webview + CSS 变量 | 仅内存/localStorage/事件 | 同左 |
| 标题栏 | Windows 原生标题栏 + 红绿灯 | CSS 变量 + `data-windows-custom-titlebar` | 仅视觉占位（drag region / 红绿灯仅在 macOS 数据属性时） |
| 全屏 | 窗口插件 | Fullscreen API + 仿真标记 | Fullscreen API |

## 6. 不变量与安全注意

- 外部 URL 必须先通过 `isSafeExternalUrl`，非法值不得传给 `window.open` 或 `invokeTauri`。
- 剪贴板 HTML/图片写入前不得信任输入：图片经 canvas 重新编码为 PNG；HTML 仅限主进程/Clipboard API 处理。
- 仿真命令只在内置处理器白名单中响应，未知命令直接抛环境错误，避免静默吞掉编程错误。
- `useFocusTrap` 的 Tab 循环与 `useHotkey` 的 `defaultPrevented` 检查防止重复处理同一事件。
- 缩放快捷键使用捕获阶段且检查 `event.defaultPrevented`，多次安装互不干扰。

## 7. 已知限制

- 多窗口 IPC、应用退出准备握手（`start_app_exit_preparation` 等）、性能追踪 flush、可守卫刷新仅记录于调研文档，
  未在层内主动调用后端命令；后续接入需要对应后端命令实现。
- 浏览器无法获得真实文件路径，`openFileDialog` 只返回文件名；`saveFileDialog` 在无 `showSaveFilePicker` 时返回 `defaultPath`。
- `copyAndToast` 未在本层调用 toast（避免依赖 redo-22 尚未落地的通知 store），仅保留其文案约定于文档。
- `getAppVersion` 浏览器值来自 meta/环境变量，默认取根 `package.json` 的 `0.2.0`。
- 普通浏览器不应用 `--zoom-level`（与原版「非 Tauri 不写 CSS 变量」一致），只有桌面模式或 macOS 桌面仿真会反映缩放布局。

## 8. 验证

- 针对性类型检查：`npx tsc --noEmit -p frontend`，本层文件（`frontend/src/lib/native.ts`、`frontend/src/features/window/index.tsx`）零错误。
- 运行时验证建议：在 `localStorage` 写入 `copilot:desktop-sim=1` 或访问带 `?desktop=1` 的页面后检查
  `html[data-windows-custom-titlebar]`、`--windows-titlebar-height`、`--windows-caption-controls-width` 与缩放快捷键
  `Ctrl/Cmd +`、`Ctrl/Cmd -`、`Ctrl/Cmd 0` 对 `appearance.zoom` 与 `app-zoom-change` 事件的更新。

## 9. T30 收敛（2026-12-29）

- `frontend/src/lib/native.ts` 对照 `windowsCustomTitlebar-C7J2bo3x.js` 核对：`resolveWindowsTitlebarColors` 通道顺序、`syncWindowsCustomTitlebarColors` payload/去重、`bootstrapWindowsCustomTitlebar` 守卫均一致，无需改动。
- `frontend/src/features/window/index.tsx` 新增 `SecondaryWindowChrome`（原版 `SecondaryWindowChrome-8ZCdwuAa.js`）：`relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden` + `data-secondary-window-chrome`，可在次级窗口复用。
- 验证：`npx tsc --noEmit -p frontend/tsconfig.json` 0 错误。
