# 子系统 18 — Spaces / 画布宿主（redo-18）

## 范围与文件

| 文件 | 职责 |
|---|---|
| `shared/src/domain/canvases.ts` | 画布与空间契约：常量、类型、路径/标题 ID、加载标签、会话交接解析、默认空间/默认布局解析 |
| `backend/src/commands/canvases.ts` | WS 命令 `canvases_list` / `canvases_open` / `canvases_close` / `canvases_save_state` / `canvases_registry`，读写 SQLite `records` 表 |
| `frontend/src/stores/canvasStore.ts` | `canvasStore`（画布实例、实例顺序、注册表、`hydrated`/`registryLoaded`）+ `canvasActions` + hooks |
| `frontend/src/features/canvas/**` | `CanvasHost`、`AppCanvasView`、`ExtensionCanvasView`、`CanvasRegistryList`、`CanvasLoadingOverlay` |
| `frontend/src/pages/SpacesPage.tsx` | `/spaces/:spaceId?` 路由页面（默认导出）：调用 R35 空间 RPC（`spaces_list/get/create/update/save/delete`、`widgets_catalog`），使用 `features/widgets` 的 `WidgetCard`/`WidgetPalette` 渲染 Dashboard tab 栏 + 空间网格 + 追加/重命名/复制/移动/删除/列宽调整 |

## 共享契约（`@shared/domain/canvases`）

- 命令常量：`CANVAS_COMMANDS = { list: 'canvases_list', open: 'canvases_open', close: 'canvases_close', saveState: 'canvases_save_state', registry: 'canvases_registry' }`
- 画布类型：`CanvasInstance`（`instanceId/canvasId/extensionId/scope/presentation/lifetime/title/url?/ownerId?/sessionId?/projectId?/hostId?/status/generation/reloadRevision?/error?/inWindow?/createdAt/updatedAt/closedAt?/state?`）
- `CanvasScope = 'app' | 'extension' | 'builtin'`；`CanvasPresentation = 'route' | 'window' | 'embedded' | 'dialog'`；`CanvasLifetime = 'persistent' | 'transient'`；`CanvasStatus = 'opening' | 'ready' | 'reconnecting' | 'unavailable' | 'closing' | 'error'`
- 注册表：`CanvasRegistryEntry { extensionId, canvasId, displayName, description, scope, icon?, url?, pluginId?, projectId?, hostId?, enabled?, builtin? }`，快照 `{ entries, scopes }`
- 路径函数：`appCanvasPath`（`/app-canvases/{id}`）、`builtinCanvasPath`（`/app-canvases/builtin/{id}`）、`canvasWindowPath`（`/canvas-window/{id}`）、`isCanvasWindowPath`、`appCanvasHeadingId`（`app-canvas-heading-{id}`）
- 加载文案：`canvasLoadingLabel(title?, verb?)` → `Loading {subject}…` / `Restarting {subject}…`（`app canvas`、`canvas`、空值回退为 `canvas`）
- 内置画布：`BUILTIN_CANVAS_IDS`、`OFFICE_CANVAS_IDS`、`BUILTIN_CANVAS_ARTWORK`（`/canvas-icons/*` 与 full-bleed/contained）、`resolveBuiltinArtwork({ scope, canvasId, extensionId })`（含 Office 插件映射）
- 会话交接：`CANVAS_SESSION_HANDOFF_CHANNEL = 'canvas-session-handoff'`、`parseCanvasSessionHandoff`
- 文案常量：`CANVAS_ERROR_MESSAGES`、`CANVAS_MENU_LABELS`、`EXTENSION_CANVAS_URL_NOT_ALLOWED_MESSAGE` 等，逐字取自原版 bundle
（空间与 widget 数据契约、默认空间/布局、`SpaceWidget`/`SpaceWidgetCatalog`/`WidgetDataset` 等由 R35 维护在 `shared/src/domain/spaces.ts`，本文件不再重复定义。）

## 后端 RPC（`backend/src/commands/canvases.ts`）

注册函数：`registerCommands(registry, { db, broadcast })`。存储集合（`records` 表 `collection` 字段）：

- `canvas_registry`：种子 7 个内置画布（`extensionId='builtin'`）+ 3 个示例 Office 插件画布；首次访问自动幂等写入。
- `canvas_instances`：画布实例（`id = instanceId`）。
- `canvas_states`：画布保存状态（`id = instanceId`，`{ instanceId, canvasId, state, savedAt }`）。

| 命令 | 请求字段 | 响应 | 广播事件 |
|---|---|---|---|
| `canvases_registry` | `{ scope?, extensionId?, enabledOnly? }` | `{ entries, scopes }` | — |
| `canvases_list` | `{ scope?, ownerId?, sessionId?, includeClosed? }` | `{ instances }`（默认只返回未关闭实例，按 `createdAt` 升序，附带已保存的 `state`） | — |
| `canvases_open` | `{ canvasId, extensionId?, title?, url?, scope?, presentation?, lifetime?, ownerId?, sessionId?, projectId?, hostId?, inWindow?, state? }` | `{ instance, created }`（同 `canvasId+extensionId+ownerId+sessionId+presentation` 的去重复用） | `{ type: 'canvas_opened', instance }` |
| `canvases_close` | `{ instanceId, discardState? }` | `{ instanceId, closed: true }` | `{ type: 'canvas_closed', instance_id, instance }` |
| `canvases_save_state` | `{ instanceId, state: object \| null }` | `{ instanceId, savedAt }` | `{ type: 'canvas_state_saved', instance_id, state }` |

- `canvasId`/`instanceId` 非空字符串校验，失败抛 `CommandError`（`code: 'bad_request'`）；不存在的实例在 `close/save_state` 抛 `not_found`（`This canvas is no longer available`）。
- `url` 仅接受 `http:` / `https:`（合法则入库，否则忽略）。
- `scope` 未指定时：内置画布 id 且 `extensionId` 为空或 `builtin` → `builtin`，否则 `app`。
- `presentation` 缺省 `route`，`lifetime` 缺省 `persistent`。

## 前端 Store（`frontend/src/stores/canvasStore.ts`）

- 状态：`instances`（`Record<instanceId, CanvasInstance>`）、`instanceOrder`、`registry`（默认回退 7 个内置画布）、`hydrated`、`registryLoaded`。
- `canvasActions`：`hydrate`（标记 hydrated 并刷新注册表/实例）、`refreshRegistry`（`canvases_registry`）、`refreshInstances`（`canvases_list`）、`openCanvas`（`canvases_open`，失败时生成本地实例：有 `url` 则 `ready`，否则 `unavailable`）、`closeCanvas`（本地移除 + `canvases_close`）、`updateInstance`、`saveCanvasState`（`canvases_save_state`，失败保留本地 `state`）。
- 不持久化空间/布局；空间与 widget 持久化由 R35 后端 `records collection='spaces'` 与 kv 负责。
- hooks：`useCanvasStore(selector)`、`useCanvasInstance(instanceId)`。

## 前端组件（`frontend/src/features/canvas`，入口 `index.tsx`）

- `CanvasHost({ instanceId?, mode?: 'route'|'window'|'embedded', className? })`
  - 无 `instanceId` 时取 `useParams().instanceId`；缺失实例时触发 `refreshInstances()`。
  - `route`：渲染全部路由型实例槽（`data-app-builtin-canvas-slot`，非活跃 `hidden` + `inert` + `aria-hidden`），容器 `relative h-full min-h-0 min-w-0 overflow-hidden` + 活跃 `z-[1]` / 否则 `pointer-events-none`。
  - `window` / `embedded`：直接渲染单个 `AppCanvasView`。
- `AppCanvasView({ instanceId, isVisible?, mode?, hostHeader?, onLoadingStateChange? })`
  - `data-testid`：`app-canvas-view` / `app-canvas-window` / `app-canvas-surface`。
  - 头部：`CanvasTitleMenu`（sr-only `h1#app-canvas-heading-{id}` + 标题按钮 + 菜单）、`data-canvas-header-tint` 色调层、窗口模式含 `data-window-caption-padding` 的 44px header，路由模式 `data-f6-nav` header。
  - 菜单动作：`Open in new window`（`window.open` 打开 `/canvas-window/{id}`，被拦截则同页导航）、`Back to main window`、`Start new session`（`/new`）、`Restart` / `Reload canvas`（递增 `reloadRevision`）、`Customize…`（`/settings`）、`Close canvas`（`closeCanvas` 后回 `/`，窗口模式 `window.close()`）。
  - 内容：内置画布渲染 `BuiltinCanvasSurface`（有 `url` 用 iframe，否则显示图标与标题）；其它画布渲染 `ExtensionCanvasView`；不可用状态显示原版文案 + `Try again`；叠加 `CanvasLoadingOverlay`。
- `ExtensionCanvasView({ canvas, isVisible?, background?, loadingLabel?, showLoadingOverlay?, onLoadingStateChange?, onRetry?, onError? })`
  - 原版 DOM：根 `relative h-full w-full overflow-hidden bg-default|bg-muted` → `data-extension-canvas-native-host` 宿主 div（`h-full w-full focus-visible:outline-2 focus-visible:outline-focus-default`，含 `data-native-webview-label`、`data-native-canvas-resize`、`role="group"`）→ 合法 http/https URL 用 `<iframe>` 承载。
  - URL 缺失/非法 → `This extension canvas URL is not allowed.` 错误层 + 可选 `Try again`。
  - 加载层由 `CanvasLoadingOverlay` 输出 `data-canvas-loading-overlay="loading"|"exiting"` 与 180ms 退出淡出。
- `CanvasLoadingOverlay`：支持 `variant="overlay"`（原版动态遮罩）与 `variant="static"`（`flex size-full items-center justify-center p-6`）。
- `CanvasRegistryList({ scope?, extensionId?, onOpen?, className? })`：遍历 `registry`，`data-canvas-registry` / `data-canvas-registry-entry="{extensionId}:{canvasId}"`，默认点击调用 `openCanvas`。
- `PreviewCardHandle`（原版）为弹出句柄类，此处由页面内菜单/对话框承担，不单独导出。

## 页面（`frontend/src/pages/SpacesPage.tsx`）

- 默认导出 `SpacesPage`，对应 `/spaces/:spaceId?`。
- 数据源：挂载时并发 `wsInvoke('spaces_list') + wsInvoke('widgets_catalog')`；后端不可达回退 `[{id:'default',name:'My Work'}]` + `widgetCatalog()`。切换空间时 `spaces_get({spaceId})` 获取 `{space, datasets}`，不可达且为默认空间时回退 `defaultSpaceRecord()`。
- 变更：`spaces_save({spaceId, space})`（布局/widget 增删改）、`spaces_create({name})`、`spaces_update({spaceId, name})`、`spaces_delete({spaceId})`、`spaces_reorder({ ids })`（Dashboard 重新排序，乐观更新后以返回值覆盖）；失败时保持本地乐观状态。
- 加载态：`Loading Dashboards...`；空态：`No dashboards yet` + `New dashboard`。
- 共享部件：按钮/图标按钮/加载指示/菜单浮层/对话框表面使用 redo-40 的 `@/components/ui`（`Button`/`IconButton`/`Spinner`）与原创 token（`surface-floating`、`surface-overlay`、`bg-primary-backdrop`、`z-dialog`/`z-context-menu`/`z-popup`）；`AppCanvasView`/`ExtensionCanvasView` 的 `Try again`/`Close window` 同样使用 `Button`。
- `DashboardTabs`（原版 tab 栏结构/属性 `data-space-tabs-caption-offset`、`data-space-id`、`role="tab"`、`aria-selected`）：
  - 双击/菜单 `Rename` → 原位输入（`aria-label="Dashboard name"`，maxLength 80）；右键菜单：`Rename`、`Duplicate`、`Reorder`、`Delete`。
  - `+` 按钮 `aria-label="New dashboard"` → `spaces_create` 并导航 `/spaces/{id}`。
  - `Duplicate` → `spaces_create({name: "{name} copy"})` 后以重新映射的 widget id/布局 `spaces_save`。
  - `Reorder` → 排序模式（左右移动按钮），每次移动调用 `spaces_reorder({ ids: 新顺序 id 列表 })` 持久化顺序。
  - `Delete` → 确认对话框：`Delete dashboard?` / `Delete "{name}" and all its widgets? This cannot be undone.` / `Cancel` / `Delete dashboard` → `spaces_delete`。
- `SpaceContent`：
  - `data-space-view` `role="tabpanel"` + sr-only `h1`；`data-space-grid`（原版网格 class）→ 工具栏（`WidgetPalette`，`Add widget`）→ `data-space-scroll` → 列（`data-space-column={i}`，minWidth 320，列间距 12px 与列宽调整按钮，列宽写回 `layout.columnWidths`）或空态（`data-space-empty`：`Build your space` / `Track issues, pull requests and any data from your connected sources.` + `WidgetPalette`）。
  - 卡片：`features/widgets` 的 `WidgetCard`（`data-widget-card` / `data-widget-id` / `data-widget-title` / `data-widget-title-text` / `data-widget-options`），传入 `datasets[widget.id]` 与 `menuActions`（Rename / Duplicate / Move to / Delete）及 `onChange`（写回 widget 并 `spaces_save`）。
  - 添加：按 catalog entry 的 `family` 用 `createRecordWidget` / `createBuiltinWidget` / `createCustomWidget`，id 冲突时追加 `-2` 等后缀，`createSpaceLayout` 重新计算布局后保存。
  - 移动：源空间移除并保存；`spaces_get` 目标空间后追加并 `spaces_save`（目标已存在同 id 则跳过）；对话框 `Move {name}` 列出其他空间。
  - 删除：`createSpaceLayout` 清理布局后保存；删除确认由 `WidgetCard` 内置（`Delete {name} widget?` / `This will remove the widget from your space. Your issues and pull requests will not be deleted.`）。

## 路由接入（redo-02 已接入 `frontend/src/router/routes.tsx`）

已注册：`spaces/:spaceId?` → `SpacesPage`；`app-canvases/builtin/:instanceId`、`app-canvases/:instanceId` → `<CanvasHost mode="route" />`；`canvas-window/:instanceId` → `<CanvasHost mode="window" />`。原版路由：
- `spaces/:spaceId?` → `SpacesPage`（默认导出）
- `app-canvases/:instanceId` → `CanvasHost`（`mode="route"`）
- `app-canvases/builtin/:instanceId` → `CanvasHost`（`mode="route"`，实例 `scope: 'builtin'` 自动走内置表面）
- `canvas-window/:instanceId` → `CanvasHost`（`mode="window"`）

## 验证

- 隔离类型检查（仅本切片文件）：
  `npx tsc --noEmit -p <tsconfig 包含 shared/src/domain/canvases.ts、backend/src/commands/canvases.ts、frontend/src/stores/canvasStore.ts、frontend/src/features/canvas/index.tsx、frontend/src/pages/SpacesPage.tsx>` → 通过。
- 后端命令冒烟（`:memory:` db + `CommandRegistry`）：`canvases_registry` 返回 10 条；`canvases_open` 新建后重复打开去重；`canvases_save_state` 写入并在 `canvases_list` 回读；`canvases_close` 后 `canvases_list` 为空；事件依次为 `canvas_opened`、`canvas_state_saved`、`canvas_closed`。
- 全量 `npx tsc --noEmit -p shared|backend|frontend` 当前会被其他并行成员的进行中文件语法错误阻断（`shared/src/mock/pullRequests.ts`、`backend/src/commands/repositories.ts`），与本切片无关。

## 已知差异 / 后续

- 原版基于 Tauri 原生 WebView（`extension-canvas` 原生宿主、截图封盖、窗口移动），浏览器还原用 `iframe` + `window.open` 仿真。
- 原版拖拽（dnd-kit）/ 键盘拖拽 / 跨列 resize 手柄 / 响应式 Framer Motion 动画未逐一复刻；保留相同 grid/column/card DOM 与属性，列宽/高度调整用简化按钮。
- 原版 Tab 组件 `Pf`、widget 选择器 `Cd`、排序对话框 `mf`、重命名输入 `Xd`、对话框原语等在其它 chunk 中，本项目以相同类名/属性/文案的轻量实现替代。
- 原版 widget 内部列表/图表由 R35 `features/widgets`（`WidgetCard`/`WidgetBody`/`WidgetPalette`/`WidgetCatalogList`）与 `backend/src/commands/spaces.ts` 提供，SpacesPage 已接入；拖拽排序（dnd-kit）未复刻，列宽调整以按钮实现。
