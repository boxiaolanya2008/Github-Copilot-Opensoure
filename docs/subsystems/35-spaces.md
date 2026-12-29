# 35 — 空间与小组件（Spaces & Widgets，feat-22 真实化）

> 最新完整契约见 [13-canvas.md](13-canvas.md) 第 2 节。

## 职责

- 空间（仪表盘）真实持久化：`records` 集合 `spaces`，支持 CRUD / 保存 / 排序 / 复制。
- `widgets_catalog` 返回真实可用的 widget 类型定义（仅描述，不预置数据）：
  - 本地可编辑：`notes`、`todo`、`clock`、`quick-links`（数据持久化在 widget 的 `content` 字段）；
  - `activity`：真实 `workspaces` / `sessions` 记录聚合（无记录为空态）；
  - 记录型：Pulls created、Pulls mentioned、Issues assigned、Issues mentioned、Requested reviews（GitHub Search API，未登录返回 `signedIn:false` 空列表）；
  - 自定义来源（仅安装 widget source 后出现，无数据源时显示空态）。
- 前端组件库 `frontend/src/features/widgets/**` 与 `stores/spacesStore.ts`、`pages/SpacesPage.tsx`。

## 文件

| 文件 | 内容 |
|---|---|
| `shared/src/domain/spaces.ts` | 类型、命令常量、`BUILTIN_WIDGET_KINDS`（notes/todo/clock/quick-links/activity）、内容校验 `normalizeWidgetContent`、布局与 widget 变更辅助、`widgetCatalog()` |
| `backend/src/commands/spaces.ts` | 空间 CRUD、真实 dataset 构建（GitHub Search + 活动聚合）、目录与数据源安装 |
| `frontend/src/stores/spacesStore.ts` | 空间列表/当前空间/数据集/目录状态与全部真实命令 action |
| `frontend/src/features/widgets/**` | `WidgetBody`（本地编辑器 + activity + records 空/错/未登录态）、`WidgetCard`、`WidgetCatalogList`、`WidgetPalette`、`WidgetSourceInstallDialog`（表单 `id="dashboard-mcp-install-${server.name}"`、`name="Add ${server.label}"`）、`WidgetStateMessage` |
| `frontend/src/pages/SpacesPage.tsx` | `/spaces/:spaceId?` 页面：空态、新建/重命名/复制/排序/删除、网格布局、添加/移动/删除 widget |
| `frontend/src/features/canvas/**` | 画布宿主与画布类型列表（见 [13-canvas.md](13-canvas.md)） |

## 命令（`SPACE_COMMANDS`）

`spaces_list`、`spaces_get`、`spaces_create`、`spaces_update`、`spaces_save`、`spaces_delete`、`spaces_reorder`、`widgets_catalog`、`spaces_install_widget_source`。入参/返回与错误码见 [13-canvas.md](13-canvas.md)。

## 已删除的演示数据

- `DEMO_REPOS`、`demoRecords`、`demoChart`、`demoContributions`、`demoCustomDataset` 及 13 种演示 GitHub 内置小组件渲染。
- 首次启动的默认 `My Work` 种子空间与 5 个预置记录 widget；空库时 `spaces_list` 返回空列表，页面显示真实空态。
- 旧 kv 数据集键 `spaces:datasets:*`（新键 `spaces:datasets:v2:*` 仅缓存真实拉取结果，按 widget 签名失效）。
