# 65 — 工作区选择弹窗（R6-20 Workspace Picker 对齐）

第六轮按原版 bundle（`github-app-no-soure/files/github-exe-extracted/assets`）重做工作区选择弹窗/下拉：
`Where to work` 标题、最近工作区列表、`Workspace folders`（原生 `pick_local_folder`）、`Clone repository`、
`Create new workspace`，以及在工作区上直接“新建会话”的动作。对应子系统文档见
`docs/subsystems/65-workspace-picker.md`，模块说明见 `frontend/src/features/workspacePicker/README.md`。

## 1. 原版依据（只读数据）

| 原版 chunk | 观察到的文案 / DOM / class | 本模块对应 |
|---|---|---|
| `normalize-workspace-type-B3pZQB2H.js` | `Where to work`（`aria-hidden` 标题）、`New worktree` / `Current checkout`、`Cloning...`、`Repository cloned to this computer.`、环境/工作区选择器触发器 `Workspace: ${label}` | 面板标题 `Where to work`；克隆提示 `Cloning...` / `Repository cloned to this computer.`；触发器 `Workspace: <name>` |
| `repository-picker-Jrrak9Kj.js` | `Where to work` 作为菜单标题（`role="none"` 容器内 `aria-hidden` 标题 + `[role=menuitemradio]` 选项列表）；触发器工具提示 `Workspace`；`Select repository` / `No matching repositories` | 面板 `role="menu"` / 列表 `role="listbox"` + `option`；行样式 `rounded-medium`、`hover:bg-control-transparent-hover` |
| `router-CRF5z5Cx.js` | `Local folders and repositories`、`Work with your documents, research, or code. Any folder works.`、`Choose a folder...`、`Bring notes, documents, or code. No GitHub repository needed.`、`Browse folders...`、`Select folder`（原生目录选择标题）、`Choose where to clone GitHub repositories`、`Clone location`、`Retry` | `Workspace folders` 分组；`Open folder` 按钮 + `Browse folders...` 子入口；原生选择器标题 `Select a folder`；`Clone location` 提示区；`Retry` |
| `App-CadoFbyw.js` | `Clone repository` 对话框：`Repository URL`、`Use this for non-GitHub repositories or private repos without app access.`、`https://github.com/owner/repo.git`、`GitHub Account`、`Clone`、`Close`；`Add GitHub repository` 对话框；`open a local folder` / `add from URL` | `Clone repository` 视图的 URL 输入（`Repository URL`、`Clone`、占位符与提示文案）；`GitHub repositories` 列表与 `Connect GitHub` 状态 |
| `StartupPermissionPrompt-B3VSX06M.js` | `Open folder`、`Select folder` | `Open folder` 行与 `Select folder` 按钮 |
| `styles/original/app-base.part1.css`、`github-theme.part*.css` | `.surface-floating`、`.surface-overlay`、`--shadow-floating-border-medium`、`.z-context-menu`、`rounded-medium` / `rounded-large`、`text-body-ui` / `text-body-small` / `text-caption`、`border-muted`、`bg-muted` | 弹层与行容器沿用这些原版 class/token |

## 2. 文件清单（本任务唯一 owner）

| 文件 | 内容 |
|---|---|
| `frontend/src/features/workspacePicker/WorkspacePicker.tsx` | `WorkspacePickerPanel` 四视图（`list` / `folder` / `github` / `create`）与 `WorkspacePicker` 下拉触发 |
| `frontend/src/features/workspacePicker/WorkspacePickerDialog.tsx` | 模态弹窗封装：`Dialog`（portal、`role="dialog"`、`aria-modal="true"`、Escape）、Tab 焦点环、关闭后焦点还原、`onNewSession` |
| `frontend/src/features/workspacePicker/api.ts` | 命令封装 + `repositoryFullNameFromUrl` + `openPickerWorkspaceByPath(path, name?)` |
| `frontend/src/features/workspacePicker/strings.ts` | 全部可见文案（原版逐字 + 任务要求的区块名） |
| `frontend/src/features/workspacePicker/types.ts` | `WorkspacePickerProps.onNewSession` 等类型 |
| `frontend/src/features/workspacePicker/index.tsx` | 导出兼容：保留 `WorkspacePicker` / `WorkspacePickerDialog`，新增 `WorkspacePickerPanel`、`repositoryFullNameFromUrl`、`useFolderPicker` 等 |
| `frontend/src/features/workspacePicker/README.md` | 模块说明与四视图/命令表 |

## 3. 与原版的差异

- 原版 bundle 没有独立的“工作区弹窗”组件：工作区/环境选择拆在 composer 的 `Where to work` 菜单
  （`normalize-workspace-type-B3pZQB2H.js`、`repository-picker-Jrrak9Kj.js`）、新会话页的
  `Local folders and repositories` 区块（`router-CRF5z5Cx.js`）与 `Clone repository` 对话框（`App-CadoFbyw.js`）。
  本重建把它们收敛为一个 `WorkspacePickerPanel`（下拉与 `WorkspacePickerDialog` 共用）。
- 下列区块名在原版 bundle 中无逐字字面量，按任务/截图 #14 要求命名：`Recent workspaces`、`Workspace folders`、
  `Create new workspace`、`New session`（行尾动作，取自原版命令 `workspace.create` 的 label `New session`）。
  其余文案均逐字取自上表 chunk。
- `Create new workspace` 使用后端现有 `workspaces.open({ path, name })`（原版为 worktree/环境选择与项目创建流程），
  不新建后端命令、不改 `shared/`、`backend/`。
- `Clone repository` 的 `Repository URL` 复用 `workspaces.open({ repoFullName })`：支持 `owner/repo`、HTTPS/SSH/`.git`
  形式（`repositoryFullNameFromUrl`），并保留 `list_repositories` 的账户仓库列表与 `Connect GitHub` 跳转。
- 原版 `Where to work` 的 `New worktree` / `Current checkout` / 分支子菜单（worktree 目标选择）不属于本轮
  本地文件夹工作区选择，未纳入本弹窗。

## 4. 交互与可访问性

- 触发按钮：`aria-label="Workspace: <name>"`、`aria-haspopup="menu"`、`aria-expanded`；Escape 与点击外部关闭。
- 弹窗：`WorkspacePickerDialog` 通过 `Dialog` 渲染到 `document.body` 的 portal，`role="dialog"`、`aria-modal="true"`、
  Escape 关闭、打开时聚焦、Tab 焦点环、关闭后还原焦点。
- 列表状态：`Loading sessions…`、错误（`role="alert"` + `Retry`）、空态 `No sessions yet` / `Sessions you open will appear here.`；
  仓库/目录同样有加载、错误、空态。
- 原生文件夹选择：`useFolderPicker` → `pick_local_folder({ title: 'Select a folder', initialPath? })`；
  取消静默结束，失败回退 `workspaces.pickDirectory` 目录浏览视图。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`（`workspacePicker/**` 零错误）。
- `npx vitest run tests/workspace-picker.test.ts`（原生 picker 契约、hook、弹窗契约）。
- `npx vitest run tests/composer-menu.test.ts tests/composer-menu-v3.test.ts`（composer 侧 `WorkspacePickerDialog` 集成未被破坏）。
