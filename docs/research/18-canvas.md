# R18 Spaces / 画布宿主 — 源 bundle 调研

来源目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读）。所有类名、属性名、英文文案均从下列 chunk 的压缩 JS 中逐字抽取。

## 1. 来源切片

| 文件 | 大小 | 作用 |
|---|---:|---|
| `AppCanvasView-C3Dswi1S.js` | 39.8KB | App 画布路由视图、窗口视图、嵌入式表面（`AppCanvasSurface` / `AppCanvasView` / `AppCanvasWindowView`） |
| `AppCanvasView-Deb3P5Hc.js` | 136B | 路由懒加载入口 shim |
| `AppCanvasTitleMenu-DFEwTtuL.js` | 1.4KB | 画布标题菜单（sr-only h1 + 标题按钮 + 菜单） |
| `AppBuiltinCanvasView-BTpuAKjk.js` | 31.4KB | 内置画布宿主（`AppBuiltinCanvasHost` / `AppBuiltinCanvasView` / `AppBuiltinCanvasWindowView`） |
| `appBuiltinCanvases-Dyg6obXP.js` | 10.4KB | 内置画布列表、store（`app-builtin-canvases`）、路径与文件过滤 |
| `ExtensionCanvas-ChWfhXU5.js` | 34.2KB | 扩展 WebView 画布表面、错误文案、加载遮罩、park/screenshot |
| `ExtensionCanvas-DxJWbKIV.js` | 79B | 路由入口 shim |
| `WidgetCanvasSurface-DTs6jA8J.js` | 3.1KB | 会话内小组件画布表面（`widget-canvas-{type}`） |
| `canvasLoadingLabel-DbmIjuEQ.js` | 2.5KB | 画布加载遮罩与标签（`Loading …` / `Restarting …`） |
| `canvasSessionHandoff-D1KC1rYl.js` | 839B | `canvas-session-handoff` 通道与解析 |
| `PreviewCardHandle-Dbt5WVl3.js` | 332B | `PreviewCard` 弹出句柄 |
| `appCanvasPaths-Dz5gpmJ8.js` | 30.6KB | 画布路由常量与路径/标题 ID 函数 |
| `SpaceView-BQC4dodj.js` | 905KB | 空间/Dashboard 视图、网格布局、widget 卡片、空间 tab 栏 |
| `useWebSocketTransport-B_zITPWP.js`（片段 903k–948k） | — | `SpaceStore`（持久化名 `spaces-layout` v10）、默认空间与默认 widget、默认布局 |

图标目录 `github-app-no-soure/files/github-exe-extracted/canvas-icons/` 已复制到 `frontend/public/canvas-icons/`：
`browser.png`、`editor.png`、`excel.svg`、`gists.png`、`powerpoint.svg`、`terminal.png`、`word.svg`。

## 2. 画布路径与标识（appCanvasPaths）

- `Bn = '/app-canvases/:instanceId'`（App 画布路由）
- `Vn = '/app-canvases/builtin/:instanceId'`（内置画布路由）
- `Hn = '/canvas-window/:instanceId'`（独立窗口路由）
- `Wn(id) = '/app-canvases/' + encodeURIComponent(id)`（appCanvasPath）
- `Kn(id) = '/app-canvases/builtin/' + encodeURIComponent(id)`（builtinCanvasPath）
- 标题 id：`app-canvas-heading-${instanceId}`（`Gn`）
- 窗口路径判定：`/^\/canvas-window\/[^/]+\/?$/`

## 3. 加载标签与遮罩（canvasLoadingLabel）

- 通用占位集合：`new Set(['app canvas', 'canvas'])`；标题为空或命中集合时 subject 回退为 `canvas`。
- `verb === 'restarting'` → `Restarting ${subject}…`，否则 `Loading ${subject}…`。
- 遮罩退出动画 `u = 180` ms；`data-canvas-loading-overlay` 取值 `loading` / `exiting`。
- 静态遮罩（`p` 组件）：
  - `data-testid={testId}`、`data-canvas-loading-overlay="loading"`
  - class：`flex size-full items-center justify-center p-6` + `bg-muted`（muted 背景）或 `bg-default`
  - 标签：`<span class="max-w-sm truncate">label</span>`（原版包在 tooltip 内）
- 动态遮罩（`m` 组件）：
  - class：`pointer-events-none absolute z-10 flex items-center justify-center p-6 transition-opacity duration-150 ease-out motion-reduce:transition-none` + `inset-0`（可覆盖）+ 背景类 + `opacity-100` / `opacity-0`
  - `aria-hidden` 在非 loading 时为 `true`；过渡结束且 `propertyName === 'opacity'` 时隐藏。

## 4. ExtensionCanvas（扩展画布表面）

常量：
- `This extension canvas URL is not allowed.`（URL 为空/不合法）
- `Extension canvases require the desktop app.`（非桌面运行时的回退文案）
- Office 恢复文案：`Choose an Office account in Settings > Accounts to open this document.`、`Office is switching accounts. Wait for it to finish, then try again.`、`Open Manage accounts to sign in with Microsoft or use Update authorization, then try again.`、`The app is disconnected. Reconnect before retrying Office.`

DOM（组件 `Zt`）：
- 根：`relative h-full w-full overflow-hidden` + `bg-muted` / `bg-default`
- 原生宿主占位：`<div class="h-full w-full focus-visible:outline-2 focus-visible:outline-focus-default" data-extension-canvas-native-host data-native-webview-label={label} data-native-canvas-resize={ready ? undefined : ''} role="group" aria-label tabIndex={0}>`
- 错误层：`absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center` + 背景类，内含
  - `<p class="max-w-sm text-body-ui text-muted" data-selectable="true">{message}</p>`
  - `Try again` 按钮（`variant="default" size="small"`）
- 加载层：`CanvasLoadingOverlay`（`background`、`immediateHide`、data 属性同上）

## 5. AppCanvasView（组件 `B` / 导出 `Zt` / 路由 `$t`）

- `data-testid`：`app-canvas-surface`（embedded）/ `app-canvas-window`（window）/ `app-canvas-view`（route）
- 根：`flex h-full min-w-0 flex-col overflow-hidden`
- 窗口模式 header：`<header class="relative isolate flex h-11 shrink-0 items-center border-b border-muted pr-3 pl-[calc(var(--traffic-light-padding)+4px)]" data-tauri-drag-region data-window-caption-padding>`
- 路由模式 header：`view-header` 组件（`data-f6-nav`）
- 头部色调层：`aria-hidden="true"`，class `pointer-events-none absolute inset-x-0 top-0 -bottom-px -z-10 forced-colors:hidden` + 显隐/淡入，`data-canvas-header-tint`；分割线 `absolute inset-x-0 bottom-0 h-px bg-current/12 transition-opacity duration-150 ease-out motion-reduce:transition-none` + `data-canvas-header-divider`
- 标题区：`<h1 class="min-w-0 flex-1 truncate text-body-medium font-medium text-default outline-none" id="app-canvas-heading-{id}" tabIndex={-1}>`
- AppCanvasTitleMenu：`<div class="flex min-w-0 flex-1 items-center" data-tauri-drag-region>`，内含 sr-only 标题、标题按钮、菜单（`role` 菜单项）
- 内容区：`relative flex min-h-0 flex-1 flex-col overflow-hidden bg-default`
- 不可用态：`flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center` + `p.max-w-lg.text-body-ui.text-muted` + 按钮组 `flex flex-wrap justify-center gap-2`
- 错误条：`relative z-20 bg-default p-3 text-body-small text-danger` `data-selectable`
- 菜单文案：`Back to main window`、`Open in new window`、`Start new session`、`Reload canvas`、`Restart`、`Customize…`、`Close canvas`、`Close window`
- 状态文案：`Try again`、`Open canvas`、`Reload`、`Refresh canvas state`、`Open Debug tools`、`Restarting {title}.`、`Updating {name}…`、`Update {name} to v{version}`、`Update {name}`
- 其它：`This canvas is no longer available. Try opening it again.`、`This app canvas is not open. Open a canvas from Debug tools.`、`This pull request canvas is not open. Open the pull request again.`、`This canvas is unavailable. Open it again to recover.`、`This canvas is closing.`、`This canvas is opening in a new window.`、`This canvas is opening in the main window.`、`Wait for the app to reconnect.`、`Closing canvas…`

## 6. 内置画布（appBuiltinCanvases / AppBuiltinCanvasView）

- 内置 id 列表：`['browser','terminal','gists','editor','word','excel','powerpoint']`
- Office 类：`editor`、`word`、`excel`、`powerpoint`
- 持久化 store 名：`app-builtin-canvases` v1，仅持久化 `instances`。
- 窗口/路由路径见 `appCanvasPaths`；builtin 图标映射（来自 `store-BUnuLOjE.js`）：
  - `editor`: `/canvas-icons/editor.png`（full-bleed）
  - `browser`: `/canvas-icons/browser.png`（full-bleed）
  - `word`: `/canvas-icons/word.svg`（contained）
  - `excel`: `/canvas-icons/excel.svg`（contained）
  - `powerpoint`: `/canvas-icons/powerpoint.svg`（contained）
  - `terminal`: `/canvas-icons/terminal.png`（full-bleed）
  - `gists`: `/canvas-icons/gists.png`（full-bleed）
- 插件画布 → 内置图标映射：
  - `plugin:excel-agent:excel-canvas` + `excel-canvas` → excel
  - `plugin:powerpoint-agent:powerpoint-canvas` / `plugin:powerpoint-copilot:powerpoint-canvas` + `powerpoint-canvas` → powerpoint
  - `plugin:word-agent:word-canvas` + `word-canvas` → word
- 文件过滤名：`Word document`(docx)、`Excel workbook`(xlsx)、`PowerPoint presentation`(pptx)
- 宿主 DOM：`relative h-full min-h-0 min-w-0 overflow-hidden` + 活跃 `z-[1]` / 非活跃 `pointer-events-none`；每个实例槽 `absolute inset-0`（非活跃加 `hidden`，`inert`、`aria-hidden`），属性 `data-app-builtin-canvas-slot={instanceId}`
- 视图根：`data-testid` = `app-builtin-canvas-window` / `app-builtin-canvas-view`，class `flex h-full min-w-0 flex-col overflow-hidden`
- 菜单文案：`Show in {label}`、`Back to main window`、`Open in new window`、`Start new session`、`Customize…`、`Open file…`、`Close canvas`
- 错误 toast 文案：`Could not start a new session` / `Could not close {title}` / `Could not open {title} in a new window`

## 7. SpaceView（空间/Dashboard 页面）

路由：`spaces/:spaceId?` → `SpaceView-DiEXaOeI.js`（re-export `SpaceView` / `SpaceContent`）。

`SpaceStore`（zustand persist，name `spaces-layout`，version 10）关键字段：
- `spaces: [{ id: 'default', name: 'My Work' }]`（默认空间 id `default`）
- `layouts: Record<spaceId, { columns: string[][], columnWidths: number[], sizes: Record<id,{columns,rows}>, weights: Record<id,number> }>`
- `widgets`（issue/pr 视图 widget）、`builtinWidgets`、`customWidgets`、`dashboardViewNames`
- `editingSpaceId`、`lastSpaceId`
- 默认布局：3 列空列 `columns: [[],[],[]]`、`columnWidths: [1,1,1]`、`sizes: {}`、`weights: {}`
- 默认 widget（5 个，均为 `type: 'widget'`）：
  1. `section-pulls-authored` — `Pulls created` — `state:open author:@me`（pr）
  2. `section-pulls-mentioning` — `Pulls mentioned` — `state:open mentions:@me`（pr）
  3. `section-issues-assigned` — `Issues assigned` — `state:open assignee:@me`（issue）
  4. `section-issues-mentioning` — `Issues mentioned` — `state:open mentions:@me`（issue）
  5. `section-pulls-review-requests` — `Requested reviews` — `state:open review-requested:@me`（pr）
- 默认布局将 5 个 widget 填入 `[[pulls-authored, pulls-mentioning],[issues-assigned, issues-mentioning],[pulls-review-requests]]`。

页面 DOM（`oB` / `Vz` / `lB` / `wz` / `Km` / `qm` / `lz`）：
- 根：`@container relative flex h-full min-h-0 min-w-0 flex-1 flex-col`
- Tab 栏包裹：`absolute top-2 right-64 left-[var(--content-leading-inset)] z-raised flex h-8 min-w-0 items-center justify-start @max-[40rem]:static @max-[40rem]:shrink-0`，属性 `data-tauri-drag-region`、`data-content-leading-inset`、`data-space-tabs-caption-offset`
- 内层：`min-w-0 max-w-full`，`data-space-tabs-caption-padding`；行：`relative flex min-w-0 max-w-full items-center gap-1`；tabs：`aria-label="Dashboards"`，每项 `data-space-id={id}`，激活态下隐藏占位 `invisible min-w-16 max-w-[12rem] shrink-0 truncate whitespace-pre px-3 py-1 text-body-ui`
- 编辑输入：`aria-label="Dashboard name"`，class `h-full w-full rounded-small bg-default px-2 py-1 text-left text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default`，外层 `absolute z-raised flex min-w-0 items-center bg-default`
- 新建按钮：`aria-label="New dashboard"` / `description="New dashboard"`（`+` 图标）
- 菜单项：`Rename`、`Duplicate`、`Reorder`、`Delete`
- 删除对话框：`Delete dashboard?`、`Delete "{name}" and all its widgets? This cannot be undone.`、`Cancel`、`Delete dashboard`
- 加载：`flex flex-1 items-center justify-center p-8` + `Loading Dashboards...`
- 空态：`flex flex-1 flex-col items-center justify-center gap-3 p-8 pt-16` + `<h1 class="text-title-small">No dashboards yet</h1>` + `New dashboard`
- Space 视图：`data-space-view`，`role="tabpanel"`，`aria-label={name}`，class `flex h-full min-h-0 flex-col`，内含 `<h1 class="sr-only">{name}</h1>`
- 网格：`data-space-grid`，class `relative flex min-h-0 min-w-0 flex-1 flex-col gap-2 bg-muted px-3 py-2 [[data-theme-tone=light]_&]:bg-[color-mix(in_srgb,var(--background-color-muted)_50%,var(--background-color-default))]`
- 工具栏：`@container flex min-h-8 shrink-0 flex-wrap items-center justify-end gap-2`（`data-tauri-drag-region`、`data-window-caption-padding`）
- 滚动区：`relative flex min-h-0 min-w-0 flex-1 scroll-px-[32px] overflow-auto`，`data-space-scroll`
- 列容器：`flex min-h-0 min-w-full flex-1`；列：`data-space-column={index}`，class `flex min-h-0 shrink-0 flex-col overflow-y-auto rounded-large`，style `flex: <width> 1 0px; minWidth: 320`；`ul` 的 `aria-label` 为 `Column N`（或 `Moving widget`），style `minHeight = 列内项数*96 + (项数-1)*12`
- 空态：`data-space-empty`，class `flex min-h-0 min-w-0 flex-1 items-center justify-center rounded-large p-8 text-center text-body-ui text-muted`（非空时追加 `border border-dashed border-default`），文案 `Build your space`、`Track issues, pull requests and any data from your connected sources.`
- widget 卡片槽：`li.contents` → `<div data-widget-id={id} class="relative flex min-h-0 min-w-0 flex-1" style="flex: weight 1 0px; minHeight: 96">` → `<div data-widget-card={id} class="@container/widget group/widget relative isolate flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-large border border-muted bg-default">`
- widget 头部：`flex min-h-9 min-w-0 shrink-0 touch-none items-center gap-x-2 px-3 py-1`；标题 `h2.flex.min-w-0.flex-1.items-center.gap-1.5.text-body-ui.font-semibold`；标题按钮 `data-widget-title data-widget-drag-handle`，内含 `[data-component=content]`、`[data-component=label]`、`data-widget-title-text`
- 选项按钮：`data-widget-options`，`aria-label="Options for {name} widget"`；菜单项：`Rename`、`Duplicate`、`Move to`、`Edit layout`、`Delete`
- widget 重命名输入：`aria-label="Widget name"`，maxLength 80
- 删除 widget 对话框：`Delete {name} widget?`、`This will remove the widget from your space. Your issues and pull requests will not be deleted.`、`Cancel`、`Delete`
- 添加按钮：`Add widget`（`data-space-add`）；空态按钮文案同样为 `Add widget`
- 其它属性/常量：`space-empty-drop-target`、`space-column-${i}`、`space-parked-source`、`[data-space-add]`、`[data-widget-focus-key]`、`[data-widget-drag-placeholder]`、`[data-widget-drag-handle]`、`[data-space-dashboard-tabs]`
- 列宽最小 320px、列数上限 5、widget 最小高度 96px、行间距 12px。

## 8. 其它常量

- `canvas-session-handoff` IPC 通道；入参需含 `entry.canvasId`（string）与 `entry.extensionId`（string）。
- WidgetCanvasSurface 渲染失败：`Failed to render "{title}"`；未知 widget：`Unknown widget "{type}".`；无数据：`No data for this widget yet.`；根 `div.h-full.overflow-auto` + `data-testid="widget-canvas-{type}"`。
- 画布路由重定向守卫：路由型画布在切换 pathname 时经 blocker 确认（`/canvas-window/` 之间切换除外）。

## 9. T22 核对补记（AppCanvasView / ExtensionCanvas / CanvasArtwork）

- `CanvasArtwork` 导出组件 `j`（图标）：有 icon 时渲染 `<img src alt="" width height draggable={false}>`，`iconTreatment==='contained'` → `shrink-0 object-contain`；否则 `shrink-0 object-cover`（`rounded` 默认 true 时追加 `rounded-small`）；无 icon 时回退 `glyph`。
- `AppCanvasView` 不可用/未打开文案按状态区分：`This app canvas is not open. Open a canvas from Debug tools.`（route/embedded 的 PR 画布为 `This pull request canvas is not open. Open the pull request again.`）、`This canvas is unavailable. Open it again to recover.`、`This canvas is closing.`、`Closing canvas…`、`Waiting for the app to confirm canvas availability.`；窗口模式未打开态按钮为 `Close window`；`Try again or return to Debug tools.` / `Try again.` 对应错误条。
- 菜单：窗口模式 `Back to main window` / `Start new session` / `Reload canvas` / `Customize…`（无 `Show in`）；路由模式 `Open in new window` / `Start new session` / `Restart` / `Customize…` / `Close canvas`。`Open canvas` 属于不可用态的恢复按钮文案。
- `extension canvas` 原生宿主元素带 `tabIndex={0}`、`role="group"`、`data-extension-canvas-native-host`、`data-native-webview-label`、`data-native-canvas-resize`。
