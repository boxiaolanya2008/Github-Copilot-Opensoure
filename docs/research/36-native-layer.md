# R36 调研：原生桌面仿真层（Tauri compat / window / zoom / focus / clipboard / appUpdate）

来源目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。本切片覆盖桌面壳层之外的原生能力：
Tauri 兼容桥、窗口控制、缩放、DPI、焦点管理、剪贴板、下载、拖拽坐标、外部链接反馈、应用更新流程。

## 1. 切片清单与职责

| 源 chunk | 大小 | 还原职责 | 本项目落点 |
|---|---|---|---|
| `tauri-compat-C4PMOC9T.js` | 1.9 KB | 纯 re-export 门面，导出 60+ 个原生能力 | `frontend/src/lib/native.ts` 统一导出 |
| `tauri-compat-SrNRcmqA.js` | 22 KB | Tauri 调用守卫、剪贴板、外部链接校验、文件对话框、多窗口 IPC、退出准备协议、文件管理器标签、可守卫刷新 | `frontend/src/lib/native.ts` |
| `window-B-jN6thU.js` | 11 KB | `@tauri-apps/api/window` 的 Window 类（窗口插件全部方法、事件常量、拖拽事件类型） | `getCurrentWindow()` 仿真句柄 |
| `window-B7MBnk5J.js` | 0.5 KB | 窗口模块 re-export + `dpi` 类 | 同上 + `Logical/PhysicalSize/Position` |
| `dpi-CfJI3agM.js` | 2 KB | `LogicalSize` / `PhysicalSize` / `LogicalPosition` / `PhysicalPosition` 与 `toPhysical/toLogical` | `frontend/src/lib/native.ts` 同名类 |
| `windowFocusAndVisibility-CAOSnmlm.js` | 214 B | `window.focus` + `document.visibilitychange` 订阅 | `subscribeWindowFocusAndVisibility` |
| `windowBlurOrHidden-CgSIoEnl.js` | 300 B | `window.blur` + `visibilitychange`（非 visible 时回调） | `subscribeWindowBlurOrHidden` |
| `windowResizing-64qW5Ylu.js` | 1.9 KB | `windowResizing` data 属性、rAF / settle(170ms) 调度、微任务合并 | `createResizeScheduler` / `beginWindowResize` / `isWindowResizing` |
| `windowsCustomTitlebar-C7J2bo3x.js` | 2.4 KB | Windows 自绘标题栏颜色同步、去重、失败回滚与重试；窗口遮罩层数 | `syncWindowsCustomTitlebarColors` / `bootstrapWindowsCustomTitlebar` |
| `windowsCustomTitlebar-DaJeSDIz.js` | 77 B | re-export `bootstrapWindowsCustomTitlebar` | 同上 |
| `useZoom-7dqUbkAW.js` | 4.3 KB | 缩放档位、快捷键解析、CSS 变量、原生同步、事件 `app-zoom-change` | 缩放 API + `useZoomShortcuts` / `useZoomLevel` |
| `useZoom-0y8u-Qxk.js` | 101 B | re-export `initializeAppZoom` | `initializeAppZoom` |
| `copyAndToast-CxnxkT-8.js` | 294 B | 复制链接后 toast 成功/失败 | 文档记录；toast 归 redo-22 |
| `useCopyToClipboard-Cqek6WpN.js` | 1 KB | `copied` 状态（1500ms）+ aria-live 播报 | `useCopyToClipboard` |
| `downloadBlob-DMS_hNCE.js` | 205 B | Blob 触发下载并延迟释放对象 URL | `downloadBlob` |
| `tauriDragDrop-B6C7_QFm.js` | 367 B | 物理坐标转逻辑坐标（macOS 用 dpr，其他用 zoom） | `toLogicalDragPosition` |
| `appUpdate-D-QsVIXi.js` | 16.7 KB | 更新通道、更新状态机、通知/菜单文案、错误分类 | 纯函数与文案常量（状态机见 §9） |
| `appUpdate-akBGVHj_.js` | 77 B | re-export `performUpdateAction` | `features/window` 可由 native 纯函数组合 |
| `openExternalUrlFeedback-B8-Y70sq.js` | 6.4 KB | 打开失败 toast、URL 脱敏、GitHub URL 解析器集合 | 脱敏/反馈格式函数；GitHub URL 解析归 redo-33 |
| `focus*` 14 个 chunk | 0.2–5.2 KB | 焦点陷阱选择器、可编辑检测、移除后焦点回退、列表键盘导航、末页加载焦点交接、深链焦点 | `useFocusTrap`、`useHotkey` 及焦点工具（部分模式记录于 §8） |

补充：`App-CadoFbyw.js` 内含原生标题栏相关的真实 DOM/CSS 约定（macOS 红绿灯按钮、Windows caption 指标、窗口缩放拖拽条），由 `features/window/index.tsx` 还原。

## 2. tauri-compat：运行时守卫与命令面

### 2.1 环境检测

- `isTauri()`（源 `stores-core` 的 `M`）：`typeof window < 'u' && window.__TAURI_INTERNALS__` 且非浏览器预览。
- `invokeTauri(command, args)`：非 Tauri 环境抛出
  `invokeTauri() was called outside a Tauri environment. Guard this call with isTauri() or use a browser-specific implementation.`
- 原生能力调用均先 `isTauri()` 守卫，否则走浏览器分支或静默返回 `null`。
- 本项目扩展：`isDesktopRuntime()` 在真实 `__TAURI_INTERNALS__` 之外允许显式浏览器仿真
  （`window.__COPILOT_DESKTOP_SIM__ = true`、URL `?desktop=1` 或 `localStorage['copilot:desktop-sim']='1'`），
  仿真模式由 `registerSimulatedTauriCommand` 注册的处理器响应 `invokeTauri`。

### 2.2 剪贴板（`tauri-compat-SrNRcmqA.js`）

- 写入文本（源 `V`）：
  1. 依次尝试 `write_clipboard_text`（2s 超时；浏览器已连接时 `queueIfDisconnected:false`）；
  2. 失败回退 `navigator.clipboard.writeText`；
  3. 未连接时先 `writeText`，失败再走 `write_clipboard_text`（`queueIfDisconnected:true`）。
  4. 使用递增请求序号 `isCurrent` 丢弃过期结果。
- 写入 HTML（源 `Ne`）：`write_clipboard_html`，失败回退 `ClipboardItem({"text/html", "text/plain"})`，再回退纯文本写入。
- 写入图片（源 `Pe`）：`fetch(url)` 取 blob → SVG 通过 `<img>` + canvas 转 PNG → 分块 32768 字节转 base64
  → `write_clipboard_image { data_base64 }` → 回退 `navigator.clipboard.write(new ClipboardItem({"image/png": png}))`。
- 读取文本（源 `je`）：`read_clipboard_text`（2s）→ 非 Tauri 回退 `navigator.clipboard.readText()` → `null`。
- 读取内容（源 `Me`）：`read_clipboard_content` → 回退 `navigator.clipboard.read()` 同时取 `text/plain` 与 `text/html`。
- 主选区（源 `Fe`/`Ie`）：`read_primary_selection` / `write_primary_selection`，失败返回 `null`/`false` 并 `console.debug`。

### 2.3 外部链接

- 校验函数 `h(e)`（源 `tauri-compat` 内部）：
  - 必须以 `http://` 或 `https://` 开头（大小写不敏感）；
  - 任一字符为 `"`、U+0085、纯空白字符、控制字符（≤31）或 DEL（127）即拒绝；
  - 原始主机名（去 userinfo、去端口、支持 IPv6 `[...]`）不得含 `%`；
  - `new URL()` 可解析且 `protocol` 为 `http:`/`https:`、`hostname` 非空。
- `openExternalUrl(url)`：非法仅 `console.warn`；Tauri 调用 `open_external_url { url }`，后端以 `Refusing to open ` 开头报错时吞掉；浏览器 `window.open(url, '_blank', 'noopener,noreferrer')`。
- `openExternalUrlStrict(url)`：非法抛 `Can't open an invalid or unsafe URL: <JSON>`；浏览器先 `window.open('', '_blank')`，被拦截抛 `The browser blocked opening the link.`，成功后清空 `opener` 再赋值 `location.href`。
- `open_path`（默认应用打开路径）与 `plugin:opener|reveal_item_in_dir`（文件管理器定位）。

### 2.4 文件对话框

- Tauri `plugin:dialog|open` / `plugin:dialog|save`。
- 取消判定（源 `G`）：错误消息匹配 `/operation was cancel(?:ed|led) by the user/i` 或 `/\(os error 1223\)/i` → 返回 `null`，其他错误继续抛出。
- 浏览器模式原版直接 `console.warn('[browser-mode] File dialogs are not available outside Tauri')` 并返回 `null`；
  本还原层补齐浏览器仿真：`open` 生成隐藏 `<input type=file>`（支持 `multiple`/`accept`/`webkitdirectory`），`save` 优先 `window.showSaveFilePicker`，否则返回 `defaultPath`。

### 2.5 多窗口与退出准备协议（记录，未接后端）

- 会话窗口路径：`/session-window/:workspaceId`、`/project-window/:projectId`（`encodeURIComponent` 编码）。
- 画布窗口 IPC：`open_app_canvas_window`、`retarget_app_canvas_window`、`complete_pending_app_canvas_window`、
  `close_pending_app_canvas_window`、`move_app_canvas_to_main_window`、`focus_app_canvas_window`、
  `list_app_canvas_windows`、`list_app_session_windows`、`focus_main_window_and_navigate`、`reveal_main_window`。
- 退出准备握手：`start_app_exit_preparation` → `wait_for_app_exit_preparation{generation}` →
  `claim_app_exit_preparation{generation}` → `complete_app_exit_preparation` /
  `cancel_app_exit_preparation` / `abort_app_exit_preparation`；`register_app_exit_participant`、
  `unregister_app_exit_participant`、`request_app_exit`、`request_app_exit_confirmation`、`restart_app`、
  `install_store_update`、`get_app_close_work`、`flush_performance_trace`、`linux_desktop_environment`。
- 重启确认文案（原版逐字）：标题 `Restart anyway?`，单会话 `An agent is still working. Restarting will stop it.`，
  多会话 `Agents are still working in ${count} sessions. Restarting will stop them.`，按钮 `Restart` / `Cancel`。
- 关闭清理：`waitForExitCleanup` 超时 5000ms，日志 `[window] Close cleanup timed out.` / `[window] Close cleanup failed:`；
  可守卫刷新标记 `window.__COPILOT_GUARDED_RELOAD__` 与错误 `[window] Cleanup changed during suspension; retry.`。
- 文件管理器标签：macOS `Finder`、Windows `Explorer`、Linux 按 `XDG_CURRENT_DESKTOP` 解析：含 `KDE` → `Dolphin`，含 `XFCE` → `Thunar`，否则 `Files`。
- `get_app_version` 走 `@tauri-apps/api/app` 的 `getVersion()`；`get_os_info` 走 wsInvoke；`getHomeDirectory` 走 path 插件 `homeDir()`。

## 3. 窗口仿真（window-* / dpi / 窗口样式）

### 3.1 Window 类（`window-B-jN6thU.js`）

- 构造 `new Window(label, options)`，`plugin:window|create`；`getCurrentWindow()` 读
  `window.__TAURI_INTERNALS__.metadata.currentWindow.label`，`getAllWindows()` 调 `plugin:window|get_all_windows`。
- 方法面：`scaleFactor / innerPosition / outerPosition / innerSize / outerSize / isFullscreen / isMinimized /
  isMaximized / isFocused / isDecorated / isResizable / isMaximizable / isMinimizable / isClosable / isVisible /
  title / theme / isAlwaysOnTop / center / requestUserAttention / setResizable / setMaximizable / setMinimizable /
  setClosable / setTitle / maximize / unmaximize / toggleMaximize / minimize / unminimize / show / hide / close /
  destroy / setDecorations / setShadow / setEffects / setAlwaysOnTop / setContentProtected / setSize / setMinSize /
  setMaxSize / setSizeConstraints / setPosition / setFullscreen / setFocus / setIcon / setSkipTaskbar /
  setCursorGrab / setCursorVisible / setCursorIcon / setBackgroundColor / setCursorPosition /
  setIgnoreCursorEvents / startDragging / startResizeDragging / setBadgeCount / setBadgeLabel / setOverlayIcon /
  setProgressBar / setVisibleOnAllWorkspaces / setTitleBarStyle / setTheme`。
- 事件：`onResized`、`onMoved`、`onCloseRequested`（可 `preventDefault`）、`onDragDropEvent`（enter/over/drop/leave）、
  `onFocusChanged`、`onScaleChanged`、`onThemeChanged`；枚举 `ProgressBarStatus`、`UserAttentionType`、
  `Effect`/`EffectState`、`TitleBarStyle`。
- 本还原层只仿真壳层实际用到的调用（最小化、最大化、全屏、标题、关闭、聚焦、拖拽、resize/焦点订阅），
  其余插件方法未实现，类型与行为见 `docs/subsystems/36-native-layer.md`。

### 3.2 DPI

`LogicalSize`/`PhysicalSize`/`LogicalPosition`/`PhysicalPosition` 支持单参数对象、双参数数值、
`{ Logical: {...} }` / `{ Physical: {...} }` 包装；`toPhysical(scale)` / `toLogical(scale)` 互转，`toJSON` 返回同形对象。

### 3.3 窗口聚焦 / 失焦 / 缩放调度

- `subscribeWindowFocusAndVisibility(fn)`：`window.focus` + `document.visibilitychange`。
- `subscribeWindowBlurOrHidden(fn)`：`window.blur` + `visibilitychange`（`visibilityState !== 'visible'` 才触发）。
- 窗口缩放中标记：`document.documentElement.dataset.windowResizing` 存在即视为平台正在缩放；
  模块级计数 `beginWindowResize()` 提供幂等释放函数，`isWindowResizing()` = data 属性或计数 > 0。
- `createResizeScheduler(callback, { deferWindowResize = true, settleMs = 170 })`（源 `c`）：
  - `schedule()`：清 settle 定时器；若处于延迟条件（`deferWindowResize && data.windowResizing`）则取消 rAF、generation+1、
    以「data 属性存在则 settleMs，否则 40ms」轮询等待，直到标记消失后 rAF 执行；否则用微任务合并（同帧多次只执行一次）。
  - `cancel()`：generation+1、清定时器与 rAF。
- 原版另有 `l(e, t=170, n=a)`（不禁用延迟、直接 rAF 的简单版），本层由 `createResizeScheduler({deferWindowResize:false})` 等价覆盖。

### 3.4 Windows 自绘标题栏（`windowsCustomTitlebar-*` + App caption 指标）

- 原生侧命令 `set_windows_custom_titlebar` 参数：
  `{ enabled, zoom, backgroundColor, foregroundColor, borderColor, overlayActive, overlayColor }`；
  颜色元组顺序为 `[alpha, r, g, b]`，各通道 0–255。
- 颜色来源 CSS 变量：`--background-color-default`、`--text-color-muted`、`--border-color-muted`、
  `--background-color-overlay-backdrop`；叠加透明度公式 `1 - (1 - a) ^ max(1, backdropCount)`。
- 去重签名 `JSON.stringify([enabled && !fullscreen, zoom, bg, fg, border, overlayActive, overlayColor])`；
  失败重试两次，仍失败则回滚为 `enabled:false`（日志 `[window] Failed to update the custom Windows title bar:` /
  `[window] Failed to clean up the custom Windows title bar:`）；全屏时只发送禁用。
- 标题栏尺寸（源 `tooltip-C0RqIly-.js` 的 `ts` / `rs` / `is`，由 App 启动调用 `bootstrapWindowsCustomTitlebar`）：
  `captionHeight: 40`、`captionButtonWidth: 46`、`captionButtonCount: 3`、`captionGap: 4`；
  写入 `--windows-titlebar-height`、`--windows-caption-controls-width`、`--windows-caption-gap`（按 dpr 向上取整），
  并切换 `html[data-windows-custom-titlebar]`。原版 CSS 依赖该属性为 `[data-window-caption-anchor]`、
  `[data-window-caption-padding]`、`[data-window-caption-spacer]`、`[data-window-caption-clearance]` 预留 caption 空间。
- 原版 DOM 属性：`[data-window-chrome-content]`（根内容容器）、`[data-window-header="split"]`、
  `[data-window-dialog-position]`、`[data-window-caption-anchor]`、`[data-tauri-drag-region]`。

### 3.5 macOS 自定义红绿灯（源 `App-CadoFbyw.js` 的 `ude` / `J7`）

- 仅 `platform === 'macos'` 渲染；容器类名 `group fixed z-[200] flex`，
  `data-tauri-drag-region="false"`，`data-testid="custom-traffic-lights"`；
  style：`left:0; top:0; padding: calc((44px * var(--zoom-level, 1) - 14px) / 2) 8px 7px 19px; gap: 9px;
  transform: scale(calc(1 / var(--zoom-level, 1))); transformOrigin: 'top left'; overflow: visible; willChange: 'transform'`。
- 按钮直径 14，`rounded-full`；颜色：Close `#FF736A`、Minimize `#FEBC2E`、Zoom `#19C332`；
  非激活态填充 `white`（暗色主题）或 `black`（亮色主题）15% 透明；描边同色 10% 透明 0.5px。
- 类名状态：激活 `opacity-100`，悬停显现 `opacity-0 group-hover:opacity-100`，图标 `opacity-0 group-hover:opacity-100`，
  可交互 `flex items-center justify-center rounded-full active:brightness-90`。
- 颜色激活条件 `isAppWindowActive && !isFullscreen`；Minimize 在全屏时不悬停显色（`revealsColorOnHover: !isFullscreen`）。
- 行为：Close → `window.close()`；Minimize → `window.minimize()`；Zoom → 全屏时 `setFullscreen(false)`，
  按住 Alt 时 `toggleMaximize()`，否则 `setFullscreen(true)`；Alt 状态经 pointer 事件与全局 keydown/keyup/blur/visibilitychange 同步。
- aria-label：`Close`、`Minimize`；绿钮 `Exit Full Screen` / `Zoom`（按住 Alt）/ `Enter Full Screen`。
- 图标路径：关闭 `tde`（X）、进入全屏 `nde`（斜向双箭头）、退出全屏 `rde`（对角箭头）、Minimize 为 `4,7 → 10,7` 圆头线，
  Alt 缩放为减号+加号组合。

### 3.6 窗口顶部/侧边缩放手柄（源 `vfe`）

仅当 Windows、Tauri、且未最大化时渲染：
`div[aria-hidden][class="pointer-events-none fixed inset-x-0 top-0 z-[10001] h-[calc(8px/var(--zoom-level,1))]"]`
内含三个 `pointer-events-auto` 手柄：`NorthWest`（左 8px，`cursor-nwse-resize`）、`North`（中间，`cursor-ns-resize`）、
`NorthEast`（右 8px，`cursor-nesw-resize`）；左键按下调用 `startResizeDragging(direction)`。

## 4. 缩放（`useZoom-*`）

- 档位常量：`[0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]`；范围 `[0.75, 2]`，默认 `1`。
  归一化：先 clamp 再取最近档位（`Math.round(x*100)/100` 保留两位）。
- 持久化设置键：`appearance.zoom`；变更事件：`CustomEvent('app-zoom-change')`。
- 上下档：向上取第一个更大档位否则 `2`；向下取第一个更小档位否则 `0.75`。
- 原生同步：桌面端遍历全部 webview `setZoom(level)`（浏览器预览 webview 走 `syncBrowserPreviewAppZoom`），
  随后按平台调用 `sync_native_traffic_lights`（macOS）或 `sync_windows_custom_titlebar_zoom`（Windows），参数 `{ zoom }`。
- CSS 变量：仅桌面端 macOS 写入 `--zoom-level: <level>` 与 `--traffic-light-padding: <round(86/level)>px`。
- 快捷键解析（`C(e)`）：macOS 用 `metaKey`，其他平台用 `ctrlKey`；另一个修饰键与 `altKey` 必须未按下；
  - `0` / `Digit0` → `actual-size`（恢复 1）；
  - `+` / `NumpadAdd` / (`Equal` 且 key 为 `=` 或 `+`) → `zoom-in`；
  - `-` / `NumpadSubtract` / (`Minus` 且 key 为 `-` 或 `_`) → `zoom-out`。
- 启动流程：`initializeAppZoom()` 强制同步已存值并等待原生队列刷新；键盘监听在 `document` 捕获阶段注册 `keydown`。

## 5. 复制、下载、拖拽

- `useCopyToClipboard(copyFn = writeClipboardText)`：返回 `{ copied, copyToClipboard }`；
  成功后 `copied=true` 并在 1500ms 后复位；播报默认 `Copied to clipboard`，可传 `announce:false` 关闭，
  `announcementElement` 指定 live region（否则写入全局 `#js-global-screen-reader-notice`）。
- `copyAndToast(text, label)`（源）：成功 toast `{ title: '<label> link copied', description: text, type: 'success' }`；
  失败 `{ title: 'Failed to copy <label 小写> link', description: 'Clipboard access was denied.', type: 'error' }`。toast 由 redo-22 实现。
- `downloadBlob(blob, filename)`：`URL.createObjectURL` → 隐藏 `<a download>` append/click/remove →
  `setTimeout(revokeObjectURL, 0)`。
- 拖拽坐标（源 `tauriDragDrop`）：macOS 用 `devicePixelRatio`（更优先 `position.toLogical(dpr)`），其他平台除以归一化后的 zoom。

## 6. 外部链接反馈（`openExternalUrlFeedback-*`）

- 失败 toast：标题 `Couldn't open link`，描述为脱敏后的错误（先替换原始 URL 与 JSON 转义形式，再把消息中所有
  `scheme://...` 替换为脱敏 URL），可复制；同时 aria-live 播报 `Couldn't open link. <description>`。
- URL 脱敏 `k(url)`：清空 `username`、`password`、`search`、`hash`；无法解析返回 `<unparseable url>`。
- 该 chunk 还包含 GitHub URL 解析器（PR/Issue、owner/repo、gist、tree 分支、tasks、projects 视图、文本内链接提取），
  属于 GitHub 数据域，由 redo-33（`shared/src/domain/github.ts`）负责，本层不重复实现。

## 7. 应用更新（`appUpdate-*`）

- 通道：`stable` / `nightly` / `prerelease`；`classifyReleaseChannel(version)` 去掉前缀 `v` 与 `+build`，
  无 `-` 为 stable，预发布标识按 `.` 分割含 `nightly` 为 nightly，否则 prerelease；标签 `Stable release` / `Prerelease`。
- 存储键：`updates.autoUpdate`、`updates.channel`、`app-update-switched-from`（切换到新版本通道后记录）。
- 状态集合：`up-to-date`、`checking`、`downloading`、`installing`、`manual-download-available`、`restart-pending`、
  `confirm-downgrade`、`store-update-available`、`deferred`。
- 后端/原生命令：`check_for_store_update`、`check_for_update { channel, requestedChannel, trigger, requireNightly? }`、
  `download_update { channel, requestedChannel, confirmDatabaseDowngrade?, requireNightly? }`、
  `clear_pending_update { channel, persistSelection, expectedRevision?, selectedFromNightly? }`、
  `get_active_update_channel`、`set_update_menu_item { label, enabled }`、`install_store_update { generation }`。
- 菜单文案切换：`View Release…`（manual-download）、`Restart Now`（restart-pending）、`Check for Updates…`（默认）、
  `Installing Update…`（安装中）、`Downloading Update…`（下载中）、`Checking for Updates…`（检查中）。
- toast/提示标题原文：`Update available`、`Ready to update`、`Update still in progress`、`Update postponed`、
  `Restart failed`、`Nightly update unavailable`，以及 `<Prerelease|Stable release> needs your confirmation`。
- 错误消息常量：
  - `An app update is still in progress. Wait for it to finish, then try restarting again.`
  - `Nightly update access could not be verified. Check your connection and try again.`
  - `The staged update needs revalidation before installation. Check your connection and try restarting again.`
  - `App updates are managed by Microsoft Store.`
  - 延迟前缀 `Update deferred: `；签名校验失败判定：包含 `signature verification failed`、`different key than the one provided`
    或同时包含 `signature` 与 `could not be decoded`；下载签名错误文案
    `Error downloading update: We couldn't verify the update signature. Download and reinstall the latest version from <feedback>/latest.`
  - MS 商店不支持提示：`Microsoft Store updates require the desktop app.`。

## 8. 焦点与可访问性（`focus*` 切片）

- `TabFocusContext`：默认 `true` 的 React context（`displayName = 'TabFocusContext'`）。
- 焦点陷阱选择器（源 `f6Nav`）：`[data-f6-focus-trap][data-open], [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]`；
  `data-f6-nav`、`data-f6-nav-order`、`data-f6-focus-target`、`data-f6-nav-focused`、`data-f6-nav-ring`。
- 可聚焦校验（`focusableTarget`）：`isConnected`、非 `:disabled`、无 `disabled`/`aria-disabled="true"`、
  不在 `[inert], [aria-hidden='true'], [hidden]` 内，且祖先链 `display !== none`、`visibility !== hidden`。
- 可编辑判定（`focusedEditable`）：文本类 input 类型集合 `{'', email, search, tel, text, url}`；可写判定排除
  `button/checkbox/color/file/hidden/image/radio/range/reset/submit` 且 `readOnly=false`；
  非输入可保留焦点选择器 `input, textarea, select, [contenteditable]:not([contenteditable='false']), [role="menu"], [role="menubar"], [data-keeps-typed-keys]`。
- 移除后焦点回退（`focusAfterRemoval`）：优先前一个仍在文档中的兄弟节点，其次后一个，最后 `fallback()`。
- 深链焦点（`settingsDeepLinkFocus`）：可聚焦选择器 `button, [role="switch"], [role="slider"], [role="menuitemcheckbox"],
  [role="menuitemradio"], input, select, textarea, a[href]`，排除标题内与 `[data-deep-link-focus-skip]`；
  聚焦后加 `data-deep-link-focused` 或 `data-deep-link-focused-heading`（`keyboard-only` 环）并在 blur 时移除。
- 标题焦点（`focusPrecedingSectionHeading`）：取前一个兄弟中的标题，`scrollIntoView({ behavior: 'instant', block: 'nearest' })` 后聚焦。
- 列表键盘导航（`useListFocusNavigation`）：ArrowUp/ArrowDown（grid 模式含 ArrowLeft/ArrowRight），跳过 `aria-expanded="true"` 与
  `[data-popup-open][data-pressed]` 触发项，按 `keyAttribute` 维护 active item。
- 加载更多焦点交接（`useLoadMoreFocusHandoff`）：按表格行数（`aria-rowcount`）或 `[role="list"]`（`aria-setsize`/`aria-posinset`）
  定位第 N 项的 `[data-list-item-primary]`；用户已移动焦点则不抢焦点。
- 其他：`useFocusedElementRecord`（记录容器内最后聚焦元素与 `:focus-visible`）、`useFocusedUnmount`（子树卸载时当前焦点在其中则回调）、
  `useRegisterFindFocusTarget`、`redirectLandmarkFocus`、`terminal-focus-requests`（tab 激活请求 Map，结束时回调 `onEnd`）、
  `useCancelDragOnWindowBlur`（blur 或 pointermove buttons=0 时派发 Escape keydown）、
  `homeBannerFocus`（MCP 推荐关闭 7 天 = 10080 分钟、暂停 4 小时 = 14400 秒）。

## 9. 原始标识符 → 还原命名对照

| 源符号（chunk） | 还原命名（`frontend/src/lib/native.ts` / `features/window`） |
|---|---|
| `mt()` / `isTauri` | `isDesktopRuntime()` |
| `n()` guard / `g as invokeTauri` | `invokeTauri()` |
| `h(e)` URL 校验 | `isSafeExternalUrl()` |
| `Oe` / `ke` 外部打开 | `openExternalUrl()` / `openExternalUrlStrict()` |
| `V` / `Ne` / `Pe` / `je` / `Me` / `Fe` / `Ie` | `writeClipboardText()` / `writeClipboardHtml()` / `writeClipboardImage()` / `readClipboardText()` / `readClipboardContent()` / `readPrimarySelection()` / `writePrimarySelection()` |
| `Re` / `ze` / `G` | `openFileDialog()` / `saveFileDialog()` / `isDialogCancelError()` |
| `we` / `Te` / `Ee` / `Ge` | `getAppVersion()` / `getOsInfo()` / `getHomeDirectory()` / `setWindowTitle()` |
| `W` / `Le` | `convertFileSrc()` |
| `jt` / `Kt` 等 | `downloadBlob()` / `clamp()` |
| `g`/`b`/`x`/`y`/`w`/`A`/`j`/`M`/`N`/`L`/`R`（useZoom） | `normalizeZoomLevel`/`nextZoomLevel`/`previousZoomLevel`/`snapZoomLevel`/`applyMacOsTrafficLightZoom`/`applyZoomLevel`/`setZoomLevel`/`zoomIn`/`zoomOut`/`resolveZoomShortcut`/`installZoomShortcuts`/`initializeAppZoom` |
| `p`/`f`/`m`（windowsCustomTitlebar） | `syncWindowsCustomTitlebarColors` / `bootstrapWindowsCustomTitlebar` |
| `rs`/`is`/`ts`（caption 指标） | `applyWindowsCustomTitlebar` / `WINDOWS_CAPTION_METRICS` |
| `ude` / `J7`（App 红绿灯） | `TrafficLights` / `TrafficLightButton` |
| `vfe`（窗口拖拽边缘） | `WindowResizeHandles` |
| `c` / `l`（windowResizing） | `createResizeScheduler` / 已合并入同一 API |
| `dV` 系列 | `LogicalSize` / `PhysicalSize` / `LogicalPosition` / `PhysicalPosition` |
| `i`（tauriDragDrop） | `toLogicalDragPosition` |
| `pe` / `me`（appUpdate） | `classifyReleaseChannel` / `formatReleaseChannelLabel` |
| `k` / `A`（openExternalUrlFeedback） | `sanitizeUrlForDisplay` / `formatExternalUrlError` |

## 10. 覆盖结论

- 13 个切片文件（含两个 re-export 门面与 windowsCustomTitlebar 第二入口）已全部阅读并归类。
- 可直接仿真并落地到浏览器的能力：运行时/平台检测、外部链接白名单与脱敏、剪贴板全套、文件对话框、下载、
  复制反馈、缩放档位/快捷键/事件、Windows/macOS 标题栏样式与尺寸变量、红绿灯与缩放手柄、窗口焦点/可见性/缩放调度、
  焦点陷阱与热键 hook、应用更新纯函数与文案。
- 依赖原生宿主或后端协议、仅保留接口/文档的能力：真实 webview 缩放的浏览器层（无 webview API）、
  应用退出准备握手与多窗口 IPC（需要后端对应命令，不在本切片后端范围）、`requestUserAttention`/托盘等窗口插件边缘方法。

## 11. T30 收敛记录（2026-12-29）

- 对照 `windowsCustomTitlebar-C7J2bo3x.js`：`resolveWindowsTitlebarColors` / `syncWindowsCustomTitlebarColors` / `bootstrapWindowsCustomTitlebar`
  的颜色通道顺序 `[255,r,g,b]`（背景/前景）、`[a,r,g,b]`（边框）、叠层 alpha `1-(1-a)^n` 与 payload 去重签名已逐项核对，一致。
- 对照 `SecondaryWindowChrome-8ZCdwuAa.js`：在 `frontend/src/features/window/index.tsx` 补齐 `SecondaryWindowChrome`
  （`relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden` + `data-secondary-window-chrome`）。
- 其余 Tauri 仿真命令与 `registerBuiltinSimulations` 未发现与原版契约的偏差。
