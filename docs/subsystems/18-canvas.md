# 子系统 18 — Spaces / 画布宿主（实时更新，feat-22 真实化）

> 以 [13-canvas.md](13-canvas.md) 为唯一最新契约。本文保留子系统索引并概述范围。

## 范围与文件

| 文件 | 职责 |
|---|---|
| `shared/src/domain/canvases.ts` | 9 种内置画布定义（document/editor/chart/gist/browser/terminal/word/excel/powerpoint）、`CanvasInstance`、注册表快照 `createCanvasRegistrySnapshot()`、各画布状态类型与 `createDefaultCanvasState` / `normalizeCanvasState` / `read*State`、路径与文案常量 |
| `backend/src/commands/canvases.ts` | WS 命令 `canvases_registry/list/get/open/update/save_state/close/delete`，单集合 `records.canvases` 持久化（实例内嵌 `state`），无演示注册表种子 |
| `frontend/src/stores/canvasStore.ts` | `canvasStore` + `canvasActions`（真实命令，无本地假实例回退）+ hooks |
| `frontend/src/features/canvas/**` | `CanvasGalleryPage`（`/canvases` 画布类型列表）、`CanvasHost`、`AppCanvasView`、`CanvasEditors`（`CanvasSurface` 各类型可编辑表面，自动保存到 `canvases_save_state`）、`CanvasRegistryList`、`ExtensionCanvasView`、`CanvasLoadingOverlay` |
| `frontend/src/pages/SpacesPage.tsx` | `/spaces/:spaceId?`：空态 `No dashboards yet` + 新建、Dashboard tabs、空空间 `Build your space` + 添加 widget，全部经 `stores/spacesStore.ts` |

## 主要变化（v3）

- 移除演示插件画布（word-agent / excel-agent / powerpoint-agent）与 `canvas_states` / `canvas_instances` / `canvas_registry` 种子集合；注册表直接由 `CANVAS_TYPE_DEFINITIONS` 生成。
- `canvases_open` 每次创建新实例并初始化默认状态；新增 `canvases_get`、`canvases_update`、`canvases_delete`。
- `canvases_save_state` 归一化并写入实例记录；`CanvasSurface` 中 9 种画布均可真实编辑并重开恢复。
- 画布入口：`/canvases` 路由（缺失/不可用状态的 `Open canvas` 按钮进入），画布标题菜单按原版 bundle 对齐：路由模式 `Open in new window` / `Start new session` / `Restart` / `Customize…` / `Close canvas`，窗口模式 `Back to main window` / `Start new session` / `Reload canvas` / `Customize…` / `Close window`。
- 对齐 bundle（T22）：`CANVAS_ERROR_MESSAGES` 文案改为原版（`This app canvas is not open. Open a canvas from Debug tools.`、`This canvas is unavailable. Open it again to recover.`、`This canvas is closing.` 等）；`ExtensionCanvasView` 原生宿主补 `tabIndex={0}`；`CanvasArtwork` 图标规则对齐（`contained` → `shrink-0 object-contain`，`full-bleed` → `shrink-0 object-cover rounded-small`，固定 `width/height`）应用于 `AppCanvasView`、`CanvasGalleryPage`、`CanvasRegistryList`。
- 详细命令表、state 形状与验证见 [13-canvas.md](13-canvas.md)。

## 已知差异

- 原版基于 Tauri 原生 WebView 窗口；浏览器还原使用路由 + `window.open`。
- 原版 Office 插件画布由独立 `features/office` 实现（feat-26 负责），画布内置 `word/excel/powerpoint` 使用本模块的可编辑持久化表面。
