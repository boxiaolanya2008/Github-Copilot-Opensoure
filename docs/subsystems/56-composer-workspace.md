# 56 子系统 — 输入栏工作区选择器与“在指定工作区新建会话”（R6-09）

实现目录：`frontend/src/features/composer/`。调研记录：[docs/research/56-composer-workspace.md](../research/56-composer-workspace.md)。
原版依据：`assets/repository-picker-Jrrak9Kj.js`（仓库/工作区选择器 `rt`、添加入口 `repository.add-folder`/`add-github`/`add-from-url`）、
`assets/composer-DIv7Hazy.js`（输入栏 `Sm`、环境选择器 `al`）、`assets/App-CadoFbyw.js`（仓库组动作 `New session in ${ie}`，
`data-testid="repository-group-create-from-action"`）、`assets/router-CRF5z5Cx.js`（`Browse folders...`）、
`assets/store-BUnuLOjE.js`（`workspace.create` = `New session` 等文案）、`assets/composer-CoBxeWEg.css`（输入框/底栏间距与 `data-fit` 规则）、
`frontend/src/styles/original/app-base.part1.css`（`surface-floating` / `z-context-menu`）。

## 1. 职责

- 输入栏底栏工作区按钮显示当前工作区名称（如 `source`），空闲显示 `New session`。
- 点击弹出 `ariaLabel="Workspace"` 菜单：`New session`、`Workspaces` 列表（名称 + 路径，当前项勾选）、
  `New session in <工作区名称>`、`Browse folders`、`Open folder…`。
- 选择工作区立即切换（`onWorkspaceChange(workspaceId)`）并创建绑定该工作区的会话、导航 `/chats/<sessionId>`
  （失败回退 `/new?workspace=<workspaceId>`）。
- `New session in <名称>` 在已选工作区上创建新会话并导航；未选工作区时创建普通新会话（`New session in a new workspace`）。
- `Open folder…` 调用原生 `pick_local_folder`（`workspacePicker/api.pickLocalFolder`）+ `workspaces.open`
  （`openPickerWorkspaceByPath`）；不可用时回退 `WorkspacePickerDialog`（无对话框模块时回退 folder input）。
- `Browse folders` 打开 `WorkspacePickerDialog`；其 `onSelect({ id, name, path })` 走同一工作区切换+建会话流程。
- 不新增硬编码数据：工作区列表来自 `list_workspaces`（`useWorkspaceOptions` / `workspacePicker/api`）。

## 2. 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `frontend/src/features/composer/WorkspaceSwitcherMenu.tsx` | `WorkspaceSwitcherMenu`、`loadWorkspacePickerApi`、`createSessionInWorkspace`、`createNewSession`、`WorkspaceSwitcherMenuProps`、`WorkspacePickerApiModule` | 新建。菜单内容组件（列表 + `New session in …` + `Browse folders`）；会话创建兼容层与 `workspacePicker/api` 动态加载 |
| `frontend/src/features/composer/MessageComposer.tsx` | `MessageComposer` | 修改。内置工作区选择器改为始终使用 `WorkspaceSwitcherMenu`（仅当传入 `workspacePicker` prop 时使用自定义节点）；移除动态 `WorkspacePicker` 覆盖与 `workspacePickerLoader` 引用；新增 `useNavigate` 导航、`workspaceActionError` 行内错误、`startSessionInWorkspace` / `handleWorkspacePick` / `handleNewSessionInWorkspace` / `handleOpenFolderMenu` |

## 3. 组件契约

```ts
export interface WorkspaceSwitcherMenuProps {
  workspaces: ComposerWorkspaceOption[]; // { id, name, path? }
  activeWorkspaceId: string | null;
  loading: boolean;
  error: string | null;
  actionError?: string | null;
  onSelectWorkspace: (workspace: ComposerWorkspaceOption) => void;
  onNewSessionInWorkspace: () => void;
  onBrowseFolders: () => void;
}
export function WorkspaceSwitcherMenu(props: WorkspaceSwitcherMenuProps): JSX.Element;

export function createSessionInWorkspace(workspace: Pick<ComposerWorkspaceOption, 'id' | 'path'>): Promise<string>;
export function createNewSession(): Promise<string>;
export function loadWorkspacePickerApi(): Promise<WorkspacePickerApiModule | null>;
```

- 会话创建：优先调用 `sessionStore.createSessionInWorkspace` / `sessionActions.createSessionInWorkspace`
  （R6-08 约定，运行时探测），否则调用 `sessionActions.createSession({ workspaceId, workspace_id, session_type: 'general_chat', cwd? })`。
  返回值取 `session_id` 或 `session.id`，缺失则抛错。
- 导航：`/chats/<sessionId>`，router state `{ workspaceId, workspacePath }`；创建失败时 `navigate('/new?workspace=<id>', { state })`
  并在菜单内显示错误。
- 菜单项 `role`/`aria`：工作区行 `role="menuitemradio"` + `aria-checked`；`New session` 与列表项描述行为 `description={path}`；
  分隔线 `role="separator"`。
- 菜单浮层仍由 `ComposerMenu` 通过 `createPortal` 渲染到 `document.body`（`surface-floating`、`z-context-menu`，见 R5 契约），
  底栏保持 `overflow-visible`，菜单向上展开且不被裁剪。
- 未传 `workspaceId`/`onWorkspaceChange` 时保持内部状态（非受控）；传入时受控。`footerStart` / `workspacePicker` 自定义入口优先。

## 4. 依赖与边界

- 依赖：`./ComposerMenu`（`ComposerMenuItem`）、`./composerIcons`（`CheckIcon`、`FolderIcon`、`PlusIcon`）、`./types`（`ComposerWorkspaceOption`）、
  `@/stores/sessionStore`（`sessionStore`、`sessionActions`）、`@/features/workspacePicker/api`（经 `import.meta.glob` 动态加载）、
  `@/features/workspacePicker/index`（`WorkspacePickerDialog`，经 `import.meta.glob` 动态加载，沿用既有实现）。
- 不改动：`frontend/src/features/workspacePicker/**`、`frontend/src/features/composer/types.ts`、`ComposerMenu.tsx`、`composerStrings.ts`、
  `useWorkspaces.ts`、`useComposerModels.ts`、`SlashCommandMenu.tsx`、`attachments.ts`（模型/模式/环境/附件/斜杠/提及功能不变）。
- `workspacePickerLoader.ts` 不再被 `MessageComposer` 引用（保留文件，供后续清理/其他入口判断）。
- 已知差异：原版选择器面向 repository/project（`Repository: …`、`Chat` 无仓库项）；重建后端统一为 workspace 实体，
  菜单标题为 `Workspaces`，其余交互（列表、路径、切换、原生文件夹、浏览文件夹、`New session in …`）按原版对齐。
- 文档索引：`docs/INDEX.md` 由 `node tools/audit-coverage.mjs --write-index` 统一重建（本任务未修改 INDEX/ISSUES/PR）。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json` → 退出码 0。
- `npx vitest run tests/composer-menu.test.ts tests/composer-menu-v3.test.ts tests/slash-menu.test.ts tests/ui-controls.test.ts`
  → 4 files passed，71 tests passed。

## 6. R6-22 更新：底栏接入与 `?workspace=<id>` 预选

- `MessageComposer.tsx` 底栏已改为 `<ComposerFooter>`（见 [65-composer-footer.md](./65-composer-footer.md) §6）：
  工作区按钮/`WorkspaceSwitcherMenu`/`WorkspacePickerDialog`/环境/仓库控件整体作为 `children` 传入左侧插槽，
  标记与交互（`data-testid="composer-workspace-button"`、`aria-label={`Workspace: ${selectedWorkspace?.name ?? 'New session'}`}`、
  点击切换 `openMenu === 'workspace'`、`ComposerMenu ariaLabel="Workspace"`、`New session` 项、`Open folder…`、`WorkspacePickerDialog`）保持不变。
- `NewSessionPage.tsx` 解析 `?workspace=<id>`（`useSearchParams`）与 `location.state.workspaceId` / `workspacePath`：
  初始化 `workspaceId`/`workspace`，并通过 `listPickerWorkspaces()` 拉取 `list_workspaces` 匹配对应工作区补全名称/路径/仓库信息
  （state 提供路径时先用 `normalizePickerWorkspace({ id, path })` 占位）；同一 `workspaceId` 传给 `MessageComposer`，
  提交时继续写入 `create_session` 的 `workspaceId`/`workspace_id`/`cwd` 与导航 state。
- 失败回退路径 `navigate('/new?workspace=<id>', { state: { workspaceId, workspacePath } })`（`MessageComposer.startSessionInWorkspace`）
  现在会真正预选该工作区，而不再停留在 `New session`。
- 验收：`npx tsc --noEmit -p frontend/tsconfig.json` 通过；
  `npx vitest run tests/r6-workspace-sidebar.test.ts tests/composer-menu-v3.test.ts tests/composer-menu.test.ts` 通过。
