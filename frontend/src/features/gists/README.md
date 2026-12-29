# features/gists

Gist 画布模块，还原原版 `GistsCanvas-*` 与 `gistsCanvasState-*` 的结构、class 名与文案。

## 导出

- `GistsCanvas`：三栏布局（Gist 列表侧栏 / 文件树 / 编辑器）。支持新建 gist、编辑描述、Public/Secret 可见性、新增/重命名/删除文件与文件夹、自动保存（`Edited` → `Saving...` → `Saved` / `Not saved`）、复制内容、复制链接、在 GitHub 打开、Attach to prompt 回调、删除确认（文案取自原版 chunk）。
- `gistsCanvasState.ts`：`gists-canvas-state` localStorage 持久化（`openGist`、`accountId`、`explorerOpen`、`sortOrder`），校验逻辑对应原版 `gistsCanvasState-*`。
- `gistsModel.ts`：gist 排序、标题、文件树构建（按 `/` 分层）、草稿校验与删除确认文案。
- `gistsApi.ts`：通过后端命令 `gists_list` / `gists_get` / `gists_create` / `gists_update` / `gists_delete`（`backend/src/commands/gists.ts`，走 GitHub Gists REST API）读取、创建、更新与删除 gist。未登录 GitHub 时返回 `github_unauthorized`，画布显示登录引导。

## Props

`GistsCanvasProps`：`openGistId?`、`initialFilename?`、`initialGists?`、`onAttach?(gist, file)`、`onGistChange?(gist)`、`onGistDeleted?(id)`、`className?`。未传 `initialGists` 时从 GitHub 拉取当前账户的 gists；无 token 显示「Sign in to GitHub to continue」引导。
