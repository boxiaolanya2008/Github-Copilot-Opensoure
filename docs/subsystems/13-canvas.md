# 13 — 画布 / 空间 / 小组件（真实持久化版，feat-22）

> 本文件记录 v3 功能补全后的真实实现：无演示空间、无假画布、无假数据。
> 相关文件：`shared/src/domain/canvases.ts`、`shared/src/domain/spaces.ts`、`backend/src/commands/canvases.ts`、`backend/src/commands/spaces.ts`、`frontend/src/stores/canvasStore.ts`、`frontend/src/stores/spacesStore.ts`、`frontend/src/features/canvas/**`、`frontend/src/features/widgets/**`、`frontend/src/pages/SpacesPage.tsx`。

## 1. 画布（Canvases）

### 类型与默认状态
`CANVAS_TYPE_IDS`（9 种内置画布，`canvases_registry` 直接返回，无插件演示条目）：

| canvasId | 名称 | 可编辑内容（`state` 形状） |
|---|---|---|
| `document` | Document | `{ title, content }` |
| `editor` | Code editor | `{ language, content }` |
| `chart` | Chart | `{ title, chartType: 'bar'\|'line', rows: [{ label, value }] }` |
| `gist` | Gist draft | `{ filename, description, content }` |
| `browser` | Browser | `{ url }`（仅 http/https，iframe 预览） |
| `terminal` | Terminal | `{ workspaceId, cwd }`（复用 `features/terminal` 真实终端 `TerminalPane`） |
| `word` | Word document | `{ title, content }` |
| `excel` | Spreadsheet | `{ sheetName, rows: string[][] }` |
| `powerpoint` | Presentation | `{ slides: [{ id, title, body }] }` |

- `createDefaultCanvasState(canvasId)` / `normalizeCanvasState(canvasId, raw)` 在 shared 中统一定义与校验（截断长度、行数、列数上限；`excel` 默认 8×4；`powerpoint` 至少 1 页）。
- `read*State(state)` 辅助读取类型化状态；`CANVAS_EDITOR_LANGUAGES` 为代码编辑器语言选项。
- 路径常量：`appCanvasPath(id)` → `/app-canvases/{id}`、`builtinCanvasPath`、`canvasWindowPath`、`CANVAS_GALLERY_ROUTE_PATH = '/canvases'`。

### 后端命令（`backend/src/commands/canvases.ts`）
存储：SQLite `records` 表 `collection = 'canvases'`（`id = instanceId`，实例记录内直接带 `state`），不再使用 `canvas_instances` / `canvas_states` / `canvas_registry` 种子集合。

| 命令 | 入参 | 返回 | 广播 |
|---|---|---|---|
| `canvases_registry` | `{ scope?, extensionId?, enabledOnly? }` | `{ entries, scopes }` | — |
| `canvases_list` | `{ scope?, ownerId?, sessionId?, includeClosed? }` | `{ instances }` | — |
| `canvases_get` | `{ instanceId }` | `{ instance }`；不存在 → `not_found` | — |
| `canvases_open` | `{ canvasId, title?, state?, presentation?, lifetime?, ownerId?, sessionId?, projectId?, hostId?, inWindow? }` | `{ instance, created: true }`；未知 `canvasId` → `bad_request`；每次打开创建新实例，状态初始化为默认状态 | `canvas_opened` |
| `canvases_update` | `{ instanceId, title?, state? }` | `{ instance }` | `canvas_updated` |
| `canvases_save_state` | `{ instanceId, state: object \| null }` | `{ instanceId, savedAt }`；state 存入实例记录 | `canvas_state_saved` |
| `canvases_close` | `{ instanceId }` | `{ instanceId, closed: true }`；标记 `status='closing'` + `closedAt` | `canvas_closed` |
| `canvases_delete` | `{ instanceId }` | `{ instanceId, deleted: true }`；永久删除记录 | `canvas_deleted` |

### 前端
- `stores/canvasStore.ts`：`canvasStore`（`instances` / `instanceOrder` / `registry` / `registryLoaded` / `loading` / `error`）+ `canvasActions`：`hydrate`、`refreshRegistry`、`refreshInstances`、`loadInstance`、`openCanvas`（失败抛错并写 `error`，不再生成本地假实例）、`closeCanvas`、`deleteCanvas`、`updateCanvasTitle`、`updateInstance`（仅本地 `reloadRevision` 等 UI 状态）、`saveCanvasState`（乐观更新本地 + `canvases_save_state`）。hooks：`useCanvasStore`、`useCanvasInstance`。
- `features/canvas/CanvasEditors.tsx`：`CanvasSurface({ canvas })` 按 `canvasId` 分发到 9 个编辑器；通过 `usePersistedDraft` 400ms 防抖 + 失焦/卸载 flush 调 `canvasActions.saveCanvasState`，重开画布恢复已保存内容。
- `features/canvas/CanvasGalleryPage.tsx`（路由 `/canvases`）：画布类型列表（`CanvasRegistryList`，点击创建并跳转 `/app-canvases/{id}`）+ 当前已打开画布列表（打开 / 删除确认）。空态 `No open canvases yet.`。
- `features/canvas/CanvasHost.tsx`：路由/窗口/嵌入宿主；挂载时 `hydrate`，缺失实例调 `loadInstance`。
- `features/canvas/AppCanvasView.tsx`：标题栏菜单（打开新窗口、Open canvas list、Start new session、Restart/Reload、Customize、Close canvas），内置画布渲染 `CanvasSurface`，非内置走 `ExtensionCanvasView`。
- `features/canvas/CanvasRegistryList.tsx`、`ExtensionCanvasView.tsx`、`CanvasLoadingOverlay.tsx` 保留原导出。
- 路由（`frontend/src/router/routes.tsx`）：`/canvases` → `CanvasGalleryPage`；`/app-canvases/builtin/:instanceId`、`/app-canvases/:instanceId`、`/canvas-window/:instanceId` → `CanvasHost`。

## 2. 空间与小组件（Spaces & Widgets）

### 数据契约（`shared/src/domain/spaces.ts`）
- 小组件目录仅包含真实可用类型（仅描述，不预置数据）：
  - 本地可编辑：`notes`（Notes）、`todo`（To-do list）、`clock`（Clock）、`quick-links`（Quick links）——内容保存在 widget 自身的 `content` 字段并随空间持久化。
  - `activity`（Activity）——后端从真实 `records` 集合 `workspaces` / `sessions` 聚合最近 12 条条目。
  - 记录型（`type:'widget'`）：Pulls created / Pulls mentioned / Issues assigned / Issues mentioned / Requested reviews——通过 GitHub Search API 实时查询，未登录或无数据返回真实空态。
  - 自定义来源（`type:'custom'`）：仅在配置了 widget source 时出现于目录；无数据源时显示空态。
- `content` 形状：`SpaceNotesContent { text }`、`SpaceTodoContent { items: [{ id, text, done }] }`、`SpaceClockContent { timezone, format: '12h'|'24h' }`、`SpaceQuickLinksContent { links: [{ id, title, url }] }`；`normalizeWidgetContent(kind, raw)` 负责校验与截断（链接仅接受 http/https）。
- `WidgetDataset = records | activity | custom`；`records` 带 `signedIn?: boolean`、`error?: string`、`totalCount?: number`。
- 布局与变更辅助：`createSpaceLayout`、`compactLayout`、`replaceSpaceWidget`、`renameSpaceWidget`、`removeSpaceWidget`、`addSpaceWidget`、`cloneWidgetWithId`、`duplicateSpaceRecord`、`widgetCatalog()`。
- 首次启动不再创建默认空间（`defaultSpaceRecord` / `DEFAULT_SPACE_*` 已删除）。

### 后端命令（`backend/src/commands/spaces.ts`）
存储：`records` 表 `collection = 'spaces'`；排序存 `kv['spaces:order']`，最近空间存 `kv['spaces:last-space-id']`；记录型数据集缓存存 `kv['spaces:datasets:v2:<spaceId>'] = { [widgetId]: { signature, dataset } }`（仅缓存真实拉取结果，签名变化或 `refresh:true` 时重拉）。

| 命令 | 行为 |
|---|---|
| `spaces_list` | `{ spaces, lastSpaceId }`；空库返回 `{ spaces: [], lastSpaceId: null }` |
| `spaces_get` | `{ space, datasets }`；`spaceId` 缺省取 last/first；空间不存在 → `not_found`；`refresh: true` 强制重拉记录型数据集 |
| `spaces_create` | `{ name? }` → 空空间（空 widget 列表、单列空布局），广播 `space_created` |
| `spaces_update` | `{ spaceId \| id, name }` 校验 1–80 字符，广播 `space_updated` |
| `spaces_save` | `{ spaceId \| id, space }` 校验并归一化 widget 内容/布局后持久化，返回 `{ space, datasets }`，广播 `space_updated` |
| `spaces_delete` | 删除空间与数据集缓存，返回 `{ deleted, lastSpaceId, spaces }` |
| `spaces_reorder` | `{ ids }` 必须为现有空间完整排列，返回 `{ spaces }` |
| `widgets_catalog` | 返回 shared `widgetCatalog()` 条目 + 已安装 widget source 对应条目（`spaces_install_widget_source` 持久化 `kv['spaces:widget-sources']`） |

- 记录型数据集：无 active GitHub 账户 → `{ type:'records', items: [], totalCount: 0, signedIn: false }`；有账户则请求 `GET /search/issues?q=<转换后的查询>&per_page=20&sort=updated`（`@me` 替换为登录名，`state:` → `is:`，`repos` 追加 `repo:` 限定），失败返回空 + `error`。
- `activity` 数据集：读取 `records` 中 `workspaces` 与 `sessions`（跳过已归档会话），按 `updatedAt` 倒序取前 12 条，返回 `url`（`/workspaces/:id` 或 `/chats/:id`）与相对时间标签；无记录返回空数组。
- 所有演示数据生成器（`DEMO_REPOS`、`demoRecords`、`demoChart`、`demoContributions`、`demoCustomDataset`、默认 `My Work` 种子空间）已删除。

### 前端
- `stores/spacesStore.ts`：`spacesStore`（`spaces` / `lastSpaceId` / `catalog` / `activeSpaceId` / `activeSpace` / `datasets` / `initialized` / `loadingList` / `loadingSpace` / `error`）+ `spacesActions`：`init`、`refreshSpaces`、`refreshCatalog`、`openSpace`、`createSpace`、`renameSpace`、`saveActiveSpace`、`deleteSpace`、`reorderSpaces`（乐观更新，失败回滚）、`duplicateSpace`、`addWidget`、`renameWidget`、`updateWidget`、`duplicateWidget`、`removeWidget`、`moveWidget`、`setError`。所有写操作失败写 `error` 并在页面顶部提示，不再本地伪造空间。
- `features/widgets/WidgetBody.tsx`：
  - `notes`：受控 textarea，500ms 防抖 + 失焦/卸载保存到 `widget.content.text`；
  - `todo`：勾选、添加、删除任务，立即保存 `widget.content.items`；
  - `clock`：每秒取当前时间，`Intl.DateTimeFormat` 支持本地与常见 IANA 时区、12/24 小时制，选择持久化；
  - `quick-links`：新增/删除链接（title 可选、URL 自动补全 `https://` 并校验 http/https），持久化 `widget.content.links`；
  - `activity`：渲染真实 workspace/session 条目（React Router `Link` 跳转），空态 `No activity yet`；
  - 记录型：未登录提示 `Sign in to GitHub to see your pull requests and issues.`、错误显示 GitHub 错误信息、空列表 `Nothing to show`、超出 20 条显示 `Showing N of M`。
  - 已删除 13 种 GitHub 演示内置小组件（charts/automations/deployments/actions/merge-queue/security-alerts/trending/changelog/contributions）及其假数据渲染。
- `features/widgets/WidgetCard.tsx`、`WidgetPalette.tsx`、`WidgetCatalogList.tsx`、`WidgetSourceInstallDialog.tsx`、`WidgetStateMessage.tsx` 保留原有导出与交互。
- `pages/SpacesPage.tsx`：改用 `spacesStore`；首次加载显示 `Loading Dashboards...`；空库空态 `No dashboards yet` + `New dashboard`；新建后进入重命名态；空空间显示 `Build your space` + `WidgetPalette`；Dashboard tab 栏保留重命名 / 复制 / 排序 / 删除确认；列宽调整与 widget 增删改/移动全部走真实命令；`error` 以顶部可关闭提示条展示。
- 进入画布类型列表：`/canvases`，或画布标题菜单 / `AppCanvasView` 缺失实例页的 `Open canvas list`。

## 3. 验证
- `npx tsc --noEmit -p shared` 0 错误；`npx tsc --noEmit -p backend` 仅其他成员进行中的 `flags.ts` 报错；`npx tsc --noEmit -p frontend` 本切片相关文件 0 错误（剩余为 `features/pulse` 其他成员报错）。
- Node 冒烟（`:memory:` SQLite + `CommandRegistry`，tsx）：`canvases_registry` 返回 9 种类型；`canvases_open/save_state/get/update/close/delete` 持久化与事件正确；`spaces_list` 空库返回空；`widgets_catalog` 含 notes/todo/clock/quick-links/activity 且无演示数据；`spaces_create/save_space/get_space` 持久化本地 widget 内容、清理非法链接；activity 数据集来自真实 workspaces/sessions 记录；无 GitHub 账户时 record 数据集返回 `signedIn:false` 空列表；重命名/重排/删除均通过。

## 4. 归档说明（T30，2026-12-29）

- 本文档为 S13/画布与空间宿主的现状说明，与 `docs/research/18-canvas.md`、`docs/subsystems/18-canvas.md`（S18 画布宿主调研/登记）互补：S13 记录画布与空间持久化的真实实现，不涉及演示数据。
- `OnboardingWaveCanvas` 的渐变颜色变量解析由 T01 负责（`docs/research/18-canvas.md` / 对应子系统文档），本文件不重复记录。
