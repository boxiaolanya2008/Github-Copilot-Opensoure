# 56 — 输入栏工作区选择与“在指定工作区新建对话”原版调研（R6-09）

本文记录原版 Copilot 桌面端提取产物（`github-app-no-soure/files/github-exe-extracted/assets/`）中
输入栏底部工作区/仓库选择器、"New session in <workspace>" 新建会话行为与相关 CSS 的实现依据，
以及重建实现（`frontend/src/features/composer/MessageComposer.tsx`、`WorkspaceSwitcherMenu.tsx`）的对应关系与差异。
原版文件仅作为只读数据用于取证。

对应截图：#14（底栏 `source ⌄` 触发器）、#15（选择器展开后的工作区/会话菜单）。

## 1. 原版代码位置与关键符号

| 原版符号 | 文件 | 作用 |
|---|---|---|
| `rt`（导出名 `t`，`SidebarRepositoryPicker` 同类 memo 组件） | `repository-picker-Jrrak9Kj.js` | 底栏仓库/工作区选择器：触发器 `aria-label=\`Repository: ${Be}\``，菜单 `w-72`，搜索框 `Search repositories`，`Chat`（无仓库）选项、仓库 radio 列表、空态 `No matching repositories`，以及由 `repository.add-github` / `repository.add-from-url` / `repository.add-folder` 生成的添加入口 |
| `it` | `repository-picker-Jrrak9Kj.js` | 仓库图标：无选中/`neutral` 时用默认仓库图标 `R`，否则用颜色图标 `q` |
| `et` / `Pe` / `Je` | `repository-picker-Jrrak9Kj.js` | 添加仓库动作表：`{key:'github', command:'repository.add-github'}`、`{key:'clone', command:'repository.add-from-url'}`、`{key:'folder', command:'repository.add-folder'}`；`onClick` 通过命令面板执行对应命令 |
| `Me` / `De` / `Oe` / `ke` | `repository-picker-Jrrak9Kj.js` | 工作区类型标签：`worktree` → `New worktree`（`Separate directory for each session`）、`local` → `Current checkout`（`Work in the existing checkout`），`workspace` 类型映射为 `local` 并显示 `Workspace` |
| `Sm` / `al`（`Environment:` 选择器） | `composer-DIv7Hazy.js` | 输入栏组件 `Sm` 与运行环境选择器 `al`：`Run on` 标题、`Environment: ${label}` 触发标签、`Choose environment` 占位 |
| `Q5`（仓库组快捷动作） | `App-CadoFbyw.js` | 仓库组行内操作 `data-testid="repository-group-actions"`：`label: g ?? "New session"`、`accessibleLabel: m ?? \`New session in ${ie}\``、`dataTestId: "repository-group-create-from-action"` |
| `workspace.create` / `chat.create` | `store-BUnuLOjE.js` | 动作定义：`workspace.create` label `New session`（`Create a new session.`，`mod+n`），`chat.create` 对应 `New chat` |
| `"repository.add-folder"` 等 | `store-BUnuLOjE.js` | 文案：`Add local folder or repository`（`Add a repository from a folder on this computer.`）、`Add from GitHub`（`Add a repository from GitHub.`）、`Add from URL`（`Add a repository by cloning its URL.`）、`repository-picker.open` label `Add repository` |
| `Browse folders...` 空态按钮 | `router-CRF5z5Cx.js` | 无工作区空态：`aria-label="Browse folders..."` 的文件夹图标按钮 + 文案 `Browse folders...`，提示 `Start with a local folder or a repository.` |
| `_box_15krb_17` / `_row_15krb_18` | `composer-CoBxeWEg.css` | 输入框盒/行间距令牌：`--inset: calc(var(--spacing) * 2)`、`--control: calc(var(--spacing) * 7)`（28px 即 `h-7`）、`--icon: calc(var(--spacing) * 4)`（16px）、`--trigger-padding: calc(var(--spacing) * 2)`（即底栏按钮 `px-2`） |
| `_fits_1v2cx_6` | `composer-CoBxeWEg.css` | 底栏按钮自适应收缩规则：`[data-fit~=name]` 最大宽度 `--fit-name-cap`，配合 `data-fit-hide~=label` 隐藏标签 |
| `.surface-floating` / `.z-context-menu` | `styles/original/app-base.part1.css` | 浮层菜单表面与层级工具类，由 `ComposerMenu` 直接复用 |
| `composer-extras-C8inzfFZ.css` | `assets/` | 输入框富文本渲染与源码行 rail 模块样式，不涉及底栏选择器 |

### 关于术语

原版选择器面向的是“仓库/项目”（`repository-picker`，触发器标签 `Repository: <repo>`；菜单空仓库选项文案 `Chat`），
选择结果用于新建会话的 `projectId` / 工作目录；原版侧边栏仓库组的“在指定仓库新建会话”文案为
`New session in ${ie}`（`ie` 为仓库名），`label` 仍为 `New session`。
重建项目的后端把仓库与本地文件夹统一为 workspace 实体（`list_workspaces` / `workspaces.open` / `create_session` 的
`workspaceId` + `cwd`），因此重建选择器显示当前 workspace 名称（如 `source`），菜单行为与原版对齐。

## 2. 原版 DOM、testid 与逐字文案

- 选择器触发器：`button`，`aria-label="Repository: <名称>"`，内含仓库图标 + `span.truncate[data-fit="name"]` 名称 + 可选 `sr-only` 描述；
  空闲/无仓库时为 `Chat` 或 `Select repository`。重建触发器 `data-testid="composer-workspace-button"`，
  `aria-label` 为 `` `Workspace: ${selectedWorkspace?.name ?? 'New session'}` ``，文本为当前工作区名称，空闲时为 `New session`。
- 菜单：`w-72`，顶部搜索框 `Search repositories`，仓库列表 `role="menuitemradio"`（`aria-checked`），带路径/描述行；
  空态 `No matching repositories`；添加动作项（`Add local folder or repository` / `Add from GitHub` / `Add from URL`）。
- 侧边栏仓库组动作：`data-testid="repository-group-actions"` 内的 `New session` 按钮，`aria-label` 为
  `New session in <workspace 名称>`，`data-testid="repository-group-create-from-action"`。
- 空态浏览文件夹：`Browse folders...`（`aria-label` 与可见文本一致）。
- 新建会话快捷键命令：`workspace.create`（label `New session`，`mod+n`）。

## 3. 重建实现要点

### 3.1 文件清单

| 文件 | 变更 | 说明 |
|---|---|---|
| `frontend/src/features/composer/WorkspaceSwitcherMenu.tsx` | 新建 | 菜单内容组件 `WorkspaceSwitcherMenu`；会话创建辅助 `createSessionInWorkspace` / `createNewSession`；动态加载 `workspacePicker/api` 的 `loadWorkspacePickerApi` |
| `frontend/src/features/composer/MessageComposer.tsx` | 修改 | 底栏工作区按钮/菜单改为内置 `WorkspaceSwitcherMenu`（无 `workspacePicker` prop 时始终启用，不再被动态 `WorkspacePicker` 覆盖）；接入 `Open folder…`（原生 `pick_local_folder` → `workspaces.open` → 建会话）、`Browse folders`（`WorkspacePickerDialog`）、`New session in <名称>` 与工作区切换；保留模型/模式/环境菜单、附件、发送、斜杠菜单 |
| `docs/research/56-composer-workspace.md` | 新建 | 本文 |
| `docs/subsystems/56-composer-workspace.md` | 新建 | 子系统登记文档 |

`frontend/src/features/workspacePicker/**`（`WorkspacePicker`、`WorkspacePickerPanel`、`WorkspacePickerDialog`、`api.ts` 的
`pickLocalFolder` / `openPickerWorkspaceByPath`、`useFolderPicker`）未改动，仅被复用。

### 3.2 菜单结构（`ariaLabel="Workspace"`）

1. `New session`（`menuitemradio`，未选择工作区时选中）：清空当前工作区选择，停留在输入栏（沿用已有契约）。
2. `WorkspaceSwitcherMenu`：
   - 加载/错误/空态提示（`Loading workspaces…`、错误文案、`No workspaces yet. Open a folder from Workspaces to add one.`）；
   - 标题 `Workspaces` + 工作区列表（名称 + 路径描述，`role="menuitemradio"`，当前项带 `CheckIcon`）；
   - 分隔线；
   - `New session in <当前工作区名称>`（无选中工作区时为 `New session in a new workspace`）——调用 `createSessionInWorkspace`（或 `createNewSession`）创建绑定该工作区的会话并导航 `/chats/<id>`；
   - `Browse folders` —— 打开 `WorkspacePickerDialog`（内部提供 Open folder / Browse folders / GitHub repositories 面板）。
3. `Open folder…`（保留在 `MessageComposer`）：先动态加载 `workspacePicker/api` 调原生 `pick_local_folder`
   （`pickLocalFolder`），再 `workspaces.open`（`openPickerWorkspaceByPath`）得到 workspace，刷新列表、切换工作区并创建该工作区会话；
   原生选择器不可用或被取消时回退打开 `WorkspacePickerDialog`（无对话框模块时回退隐藏 folder input）。

### 3.3 选择工作区后的行为

- 立即调用 `onWorkspaceChange(workspace.id)` 并更新内部受控值（兼容 `workspaceId` 受控/非受控用法），关闭菜单。
- 通过 `createSessionInWorkspace(workspace)` 创建绑定该工作区的会话：
  - 若后续合并的 `sessionStore.createSessionInWorkspace` / `sessionActions.createSessionInWorkspace` 存在（R6-08 约定），直接调用；
  - 否则调用现有 `sessionActions.createSession({ workspaceId, workspace_id, session_type: 'general_chat', cwd })`，
    后端 `create_session`（`backend/src/commands/sessions.ts`）已支持 `workspace_id`/`workspaceId` 与 `cwd` 并广播 `session_created`。
- 创建成功后 `navigate('/chats/<sessionId>', { state: { workspaceId, workspacePath } })`；
  失败时在菜单内显示错误并以 `navigate('/new?workspace=<id>', { state: ... })` 回退（保留所选工作区上下文）。
- `WorkspacePickerDialog` 返回的 `{ id, name, path }` 走同一 `handleWorkspacePick` 流程。
- 未改动：模型菜单（`useComposerModels`）、模式菜单、环境菜单（`Computer`）、`+` 附件菜单、拖拽/粘贴附件、发送/停止、`/` 斜杠菜单、`@` `#` `&` 提及菜单。

### 3.4 与现有测试契约的关系

- `tests/composer-menu-v3.test.ts` 的 MessageComposer 源契约全部保留：`data-testid="composer-workspace-button"`、
  `` aria-label={`Workspace: ${selectedWorkspace?.name ?? 'New session'}`} ``、`onClick={() => setOpenMenu(openMenu === 'workspace' ? null : 'workspace')}`、
  `<ComposerMenu ... open={openMenu === 'workspace'}`、`ariaLabel="Workspace"`、`New session</ComposerMenuItem>`、
  `setWorkspaceDialogOpen(true)`、`<WorkspacePickerDialog ... open={workspaceDialogOpen} ... onClose={() => setWorkspaceDialogOpen(false)} ... onSelect=`、
  `Open folder`、`overflow-visible transition-[grid-template-rows`。
- `tests/composer-menu.test.ts`、`tests/slash-menu.test.ts`、`tests/ui-controls.test.ts` 无改动且通过。

## 4. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json` → 退出码 0。
- `npx vitest run tests/composer-menu.test.ts tests/composer-menu-v3.test.ts tests/slash-menu.test.ts tests/ui-controls.test.ts`
  → 4 files passed，71 tests passed。
