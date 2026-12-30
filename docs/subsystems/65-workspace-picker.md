# 65 — Workspace picker（工作区选择弹窗与下拉）

`frontend/src/features/workspacePicker/`：`/new` 页与 Composer 页脚共用的工作区选择器，R6-20 按原版 bundle
还原 `Where to work` 弹窗结构（最近工作区、`Workspace folders`、`Open folder` 原生选择、`Clone repository`、
`Create new workspace`、工作区行“新建会话”）。研究依据见 `docs/research/65-workspace-picker.md`，
模块说明见 `frontend/src/features/workspacePicker/README.md`。

## 文件

| 文件 | 职责 |
|---|---|
| `index.tsx` | 导出 `WorkspacePicker`、`WorkspacePickerDialog`、`WorkspacePickerPanel`、API、strings、hooks、类型 |
| `WorkspacePicker.tsx` | `WorkspacePickerPanel` 四视图（`list` / `folder` / `github` / `create`）与 `WorkspacePicker` 下拉触发 |
| `WorkspacePickerDialog.tsx` | 模态封装（`Dialog` portal、`role="dialog"`、`aria-modal="true"`、Escape、Tab 焦点环、焦点还原） |
| `api.ts` | `list_workspaces`、`workspaces.open`、`workspaces.pickDirectory`、`pick_local_folder`、`list_repositories`、`list_accounts` 封装与归一化；`repositoryFullNameFromUrl` |
| `useFolderPicker.ts` | 原生文件夹对话框流程与回退 |
| `strings.ts` / `types.ts` | `WORKSPACE_PICKER_STRINGS` 与类型契约 |
| `README.md` | 模块说明 |

## 导出契约（保持向后兼容）

- `WorkspacePicker({ value, onChange, onNewSession?, className?, disabled?, placement?, selectedWorkspace? })`
  — `onChange(workspaceId | null, workspace?)` 在选择/打开/清除后触发；`onNewSession(workspaceId)` 接收行尾 `New session` 动作。
- `WorkspacePickerDialog({ open, onClose, onSelect, onNewSession?, value? })`
  — `onSelect(workspace, path)` 在选择/打开后触发并关闭；`onNewSession(workspaceId)` 触发后关闭；未传 `onNewSession` 时回退到 `onSelect`。
- `WorkspacePickerPanel({ value, onSelect, onConnectGithub, onNewSession?, onWorkspacesLoaded?, maxHeightClassName?, showHeading? })`。
- `WORKSPACE_PICKER_STRINGS`、`prepareSettingsTab(tab)`、`pickLocalFolder`、`useFolderPicker`、`repositoryFullNameFromUrl` 及既有 API 助手。

## 面板视图

| 视图 | 内容 | 后端命令 |
|---|---|---|
| `list` | `Where to work`；`Recent workspaces` 列表（加载/错误+Retry/空态）；`Workspace folders` 分组：`Open folder`（原生，行尾 `Browse folders...`）、`Clone repository`、`Create new workspace` | `list_workspaces({ include_archived: false })`、`list_accounts({})` |
| `folder` | 目录浏览回退：路径输入、根切换、`..`、子目录、`Select folder` / `Open` | `workspaces.pickDirectory({ path? })`、`workspaces.open({ path })` |
| `github` | `Clone repository`：`Repository URL` 输入（`Clone`，支持 `owner/repo` / HTTPS / SSH / `.git`）；`GitHub repositories` 列表；未登录 `Connect GitHub` | `workspaces.open({ repoFullName, branch? })`、`list_repositories({})` |
| `create` | `Create new workspace`：`Workspace` 名称 + `Local folder` 路径（可 `Select folder` 原生选择），`Create` | `workspaces.open({ path, name })` |

## 状态与可访问性

- 加载 `Loading sessions…`、错误 `role="alert"` + `Retry`、空态 `No sessions yet` / `Sessions you open will appear here.`。
- 克隆中 `Cloning...`，完成提示 `Repository cloned to this computer.`。
- 无内置/种子工作区或仓库，列表完全来自后端响应。
- 下拉：`aria-haspopup="menu"`、`aria-expanded`、Escape / 外部点击关闭；弹窗：portal、`role="dialog"`、`aria-modal="true"`、Tab 焦点环、关闭焦点还原。

## 未完成 / 交接

- `MessageComposer` 当前调用 `<WorkspacePickerDialog open onClose onSelect>`（`onSelect(workspace)`），
  如需由调用方在所选工作区直接创建会话，可传 `onNewSession={(id) => ...}`，本模块不做路由跳转或会话创建。
- `docs/INDEX.md` 为自动生成索引，登记时运行 `node tools/audit-coverage.mjs --write-index`。

## 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`
- `npx vitest run tests/workspace-picker.test.ts`
- `npx vitest run tests/composer-menu.test.ts tests/composer-menu-v3.test.ts`
