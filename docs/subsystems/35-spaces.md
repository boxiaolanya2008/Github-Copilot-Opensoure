# 35 — 空间与小组件（Spaces & Widgets）

## 职责

- 空间（仪表盘）数据域：空间记录、记录型/内置/自定义小组件、列布局与尺寸，以及给小组件渲染用的演示数据集。
- 后端命令：空间 CRUD/保存、小组件目录、数据源安装。
- 前端小组件组件库：卡片外壳、小组件主体（13 种内置 kind + 记录列表 + 自定义 list/chart/stat）、目录列表、添加面板、数据源安装对话框。
- 画布宿主与 `pages/SpacesPage.tsx` 由 redo-18 负责（`features/canvas/**`），本模块只提供可复用组件与数据契约。

## 文件

| 文件 | 内容 |
|---|---|
| `shared/src/domain/spaces.ts` | 类型、命令常量、内置 kind/标签、默认空间 fixture、布局算法（`createSpaceLayout`/`compactLayout`）、目录构造 `widgetCatalog()` |
| `backend/src/commands/spaces.ts` | `registerCommands(registry, { db, broadcast })`；空间记录持久化、演示数据集生成、目录与数据源安装 |
| `frontend/src/features/widgets/index.tsx` | 统一导出 `WidgetBody`、`WidgetCard`、`WidgetCatalogList`、`WidgetPalette`、`WidgetSourceInstallDialog`、`WidgetStateMessage` |
| `frontend/src/features/widgets/WidgetBody.tsx` | 小组件主体渲染（`WidgetBodyProps`） |
| `frontend/src/features/widgets/WidgetCard.tsx` | 卡片外壳：`[data-widget-card]`、`[data-widget-header]`、`[data-widget-title]`、菜单、重命名、删除确认 |
| `frontend/src/features/widgets/WidgetCatalogList.tsx` | 目录条目列表（可搜索） |
| `frontend/src/features/widgets/WidgetPalette.tsx` | `Add widget` 按钮 + 弹出目录 |
| `frontend/src/features/widgets/WidgetSourceInstallDialog.tsx` | 数据源安装对话框（`Add {label}`，提交 `spaces_install_widget_source`） |
| `frontend/src/features/widgets/WidgetStateMessage.tsx` | 原版 `SpaceWidgetState` 空/错状态组件 |
| `docs/research/35-spaces.md` | 源 bundle 调研记录 |

## 共享契约（`@shared/domain/spaces` / 相对路径 `shared/src/domain/spaces.ts`）

> 注意：`shared/src/index.ts` 目前只导出 `protocol` 与 `commands`，本模块后端通过相对路径 `../../../shared/src/domain/spaces` 导入，前端通过别名 `@shared/domain/spaces` 导入。

### 命令（`SPACE_COMMANDS`）

| 命令 | 入参 | 返回 |
|---|---|---|
| `spaces_list` | `{}` | `{ spaces: {id,name}[], lastSpaceId: string \| null }` |
| `spaces_get` | `{ spaceId? \| id? }` | `{ space: SpaceRecord, datasets: Record<widgetId, WidgetDataset> }`；不存在抛 `This dashboard no longer exists.` |
| `spaces_create` | `{ name? }`（默认 `New dashboard`） | `{ space, datasets }`；广播 `space_created` |
| `spaces_update` | `{ id \| spaceId, name }` | `{ space, datasets }`；空名抛 `A dashboard name cannot be empty.`；>80 字符抛 `A dashboard name must contain between 1 and 80 characters.`；广播 `space_updated` |
| `spaces_save` | `{ spaceId? \| id?, space }`（或直接传 `SpaceRecord` 字段） | 归一化布局并保存，返回 `{ space, datasets }`；广播 `space_updated` |
| `spaces_delete` | `{ id \| spaceId }` | `{ deleted: true, lastSpaceId, spaces }`；广播 `space_deleted` |
| `spaces_reorder` | `{ ids: string[] }`（现有空间 id 的完整排列） | `{ spaces: SpaceSummary[] }`；顺序持久化到 kv `spaces:order`，非法排列抛 `Cannot reorder dashboards at invalid positions.`；广播 `spaces_reordered` |
| `widgets_catalog` | `{}` | `SpaceWidgetCatalog`：18 条条目（5 条默认记录视图 + 13 个内置 kind）加上已安装数据源的 custom 条目，`sources: [{ server }]` |
| `spaces_install_widget_source` | `{ server: { name, label, config } }` | `{ sources, catalog }`；写 kv `spaces:widget-sources`；广播 `widget_sources_changed` |

存储：
- `records(collection='spaces', id=spaceId, data=SpaceRecord JSON)`。
- `kv`: `spaces:datasets:<spaceId>`（数据集缓存）、`spaces:seeded`（只播种一次；删除全部空间后保持空）、`spaces:order`（仪表盘标签显示顺序，`spaces_list` 按此排序）、`spaces:last-space-id`、`spaces:widget-sources`。
- 首次 `spaces_list` 播种原版默认空间 `default / My Work`（5 个记录 widget + 默认三列布局）。

### 类型摘要

- `SpaceRecord`：`{ id, name, widgets: SpaceRecordWidget[], builtinWidgets: SpaceBuiltinWidget[], customWidgets: SpaceCustomWidget[], layout: SpaceLayout, updatedAt? }`
- `SpaceLayout`：`{ columns: string[][], columnWidths: number[], sizes: Record<id, {columns:1, rows:1..6}>, weights: Record<id, number> }`
- `SpaceWidget = SpaceRecordWidget | SpaceBuiltinWidget | SpaceCustomWidget`
- `BuiltinWidgetKind`：`ci-speed | issue-flow | backlog-aging | pr-volume | automations | merge-queue | actions | deployments | visual-timeline | code-scanning | trending-repositories | trending-developers | contributions`
- `WidgetDataset`（按 `type` 判别）：`records | chart | automations | deployments | actions | merge-queue | security-alerts | trending | visual-timeline | contributions | custom`
- 辅助函数：`defaultSpaceRecord()`、`createSpaceLayout()`、`compactLayout()`、`normalizeWidgetSize()`、`createRecordWidget()`、`createBuiltinWidget()`、`createCustomWidget()`、`findWidget()`、`widgetDisplayName()`、`trimWidgetName()`、`widgetIdsOf()`、`isBuiltinWidgetKind()`。

### 数据集生成（后端演示数据）

`spaces_get` / `spaces_save` / `spaces_update` 会为每个尚未有数据集的 widget 生成确定性演示数据（不依赖随机数）：记录视图按 `author:@me`/`mentions`/`assignee`/`review-requested` 生成 issue/PR 行；图表类生成 12 个月序列；贡献图生成 52 周热力日历；其余内置 kind 返回各自领域行。删除/移动 widget 后数据集自动裁剪。

## 前端组件接口

```ts
WidgetBody({ widget, data?, onChange?, onRetry?, loading? })
WidgetCard({ widget, data?, size?, maximized?, menuActions?: { onRename?, onDuplicate?, onEditLayout?, onMoveTo?, onDelete? }, onChange? })
WidgetCatalogList({ catalog, onSelect?, searchable?, className? })
WidgetPalette({ catalog, onAdd, align?, disabled?, label?, className? })
WidgetSourceInstallDialog({ source: { server: { name, label, config } }, onClose, onInstalled?, finalFocus? })
WidgetStateMessage({ icon?, children, actions?, id?, messageRef? })
```

- `WidgetBody` 渲染规则：记录型 → 列表行（`Open`/`Closed`/`Merged`/`Draft`/`Queued` 状态 + `Load more`）；内置 → 按 `kind` 渲染图表/列表/日历/时间线；自定义 → 按 `spec.blocks` 里的 `list`/`table`/`chart`/`stat` 渲染；无数据 → `No data for this widget yet.`。
- `WidgetCard` 使用原版 class 与骨架：`data-widget-card`、`data-widget-header`、`data-widget-title`、`data-widget-title-text`、`data-widget-drag-handle`、`data-widget-options`；删除确认文案逐字来自 bundle。
- `WidgetSourceInstallDialog` 表单字段/选项/按钮文案逐字取自 `useMcpCatalogPolicy`（`Name`/`Source`/`Local`/`HTTP`/`SSE`/`Command`/`Arguments`/`URL`/`OAuth`/`No authentication`/`Add server`/`Cancel`），提交调用 `spaces_install_widget_source`。
- 基础部件复用 redo-40 的 `@/components/ui`：`WidgetCard` 用 `IconButton`/`Menu`/`MenuItem`/`ConfirmDialog`，`WidgetPalette` 用 `Popover`+`IconButton`，`WidgetCatalogList` 用 `Input`，`WidgetBody` 用 `Button`/`Select`，`WidgetSourceInstallDialog` 用 `Dialog`/`Input`/`Select`/`Button`；原版 `data-widget-*` 属性与文案保持不变。

## 验证

- `npx tsc -p shared/tsconfig.json --noEmit`：本域文件无错（仓库内其他成员文件存在独立报错）。
- `npx tsc -p backend/tsconfig.json --noEmit`：`commands/spaces.ts` 无错。
- `npx tsc -p frontend/tsconfig.json --noEmit`：`features/widgets/**` 无错。
- 内存数据库冒烟：`spaces_list` 返回 `default / My Work`；`spaces_get` 返回 5 个记录 widget、三列布局与 5 份 datasets；`widgets_catalog` 返回 18 条目录项；`spaces_create` → `spaces_save`（追加 contributions）→ `spaces_update` → `spaces_delete` 全部成功，删除后 `lastSpaceId` 回到 `default` 且仅剩 1 个空间；`spaces_reorder` 后 `spaces_list` 顺序持久化，非法 id 集合抛 `Cannot reorder dashboards at invalid positions.`。
