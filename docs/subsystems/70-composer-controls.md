# 70 — Composer Controls（输入栏底栏交互控件）

## 1. 范围

- `frontend/src/features/composer/MessageComposer.tsx`：composer 输入框与底栏装配；`showFooter` 区域使用 `ComposerFooter`，左侧工作区/环境/仓库控件，右侧模型、模式、上下文、状态圆点。
- `frontend/src/features/composer/ComposerFooter.tsx`：底栏行容器，右侧控件默认组合与 `modelSlot`/`modeSlot` 插槽。
- `frontend/src/features/composer/ComposerModeMenu.tsx`：模式按钮与单选菜单（`interactive`/`plan`/`autopilot`），`set_session_mode` 持久化与失败回滚。
- `frontend/src/features/composer/ComposerContextMenu.tsx`：上下文圆形仪表、用量弹层、`Compact conversation` 行；可自管理调用 `get_session_usage`。
- `frontend/src/features/composer/WorkspaceSwitcherMenu.tsx`：工作区单选列表、新建会话入口、浏览文件夹入口，以及 `createSessionInWorkspace` 等会话创建辅助。
- `frontend/src/features/composer/composerStrings.ts`：模式标签/描述/顺序、占位符、模式色调。
- `frontend/src/features/composer/index.tsx`：composer 模块导出。
- `frontend/src/pages/NewSessionPage.tsx`：`/new` 页面，预选工作区（`?workspace=` / 路由 state）并创建会话。
- 原版依据与差异见 [docs/research/70-composer-controls.md](../research/70-composer-controls.md)；底栏契约见 [65-composer-footer.md](./65-composer-footer.md)。

## 2. 交互契约

### 2.1 底栏控件（`MessageComposer` `showFooter`）

- 根行 `data-testid="composer-footer"`：`ComposerFooter` 负责 `pt-1 pb-[5px] pr-2 pl-2` 内边距，`MessageComposer` 不再套重复 padding。
- 左侧 `children`（`footerStart` 优先）：
  - 工作区：`data-testid="composer-workspace-button"`，`aria-label="Workspace: <name|New session>"`，打开 `ComposerMenu ariaLabel="Workspace"`；含 `New session` 项、`WorkspaceSwitcherMenu`（工作区单选、`New session in <name>`、`Browse folders`）和 `Open folder…`。
  - 环境：`aria-label="Environment: <label>"` 菜单，默认单项 `Computer`。
  - 仓库：`Repository: <repositoryLabel>` 标签。
- 右侧：
  - 模型：`modelSlot` 内 `data-testid="composer-model-button"`，`aria-label="Model: <label>"`，打开模型 `ComposerMenu`（加载/错误/空态/设置入口/重试/选项）。
  - 模式：`modeSlot` 内 `ComposerModeMenu`，`data-testid="composer-mode-button"`、`data-mode`、`aria-label="Mode: <Label>"`；选择后调用 `onModeChange`，带 `sessionId` 时调用 `set_session_mode`，失败回滚。
  - 上下文：`ComposerContextMenu` 接收 `sessionId`，`usage === undefined && onRefresh === undefined` 时自管理拉取 `get_session_usage`。
  - 状态圆点：`data-testid="composer-status-dot"`，`data-status` 为 `idle`/`working`/`error`（分别对应 `bg-success-emphasis`、`bg-attention-emphasis animate-pulse`、`bg-danger-emphasis`）。
- 所有控件为真实 `<button>` + 弹层菜单，支持键盘（菜单内方向键/Enter/Escape，`ComposerMenu` 以 portal 固定定位并处理外部点击）。

### 2.2 `NewSessionPage` 工作区预选

- 读取 `useSearchParams().get('workspace')`，回退 `location.state.workspaceId`；`location.state.workspacePath` 仅在 state 的 id 与请求 id 匹配时采用。
- 通过 `listPickerWorkspaces()` 按 id 解析完整 `PickerWorkspace`（名称、路径、分支）并传入 `WorkspacePicker` 的 `selectedWorkspace`；解析前保留 state 路径作为 `cwd` 兜底。
- 发送时 `create_session` 携带 `cwd`、`workspaceId`/`workspace_id`，成功后路由 state 带 `workspaceId` 与 `workspacePath`。
- 用户手动切换工作区会清空预设路径；`workspaceId` 为 `null` 时清空。

### 2.3 兼容性

- 既有测试字面量保留：`composer-workspace-button`、`Workspace: ${selectedWorkspace?.name ?? 'New session'}`、`composer-model-button`、`aria-label={`Mode: `、`MODE_LABELS`、`WorkspaceSwitcherMenu`、`New session in`、`Open folder`、`overflow-visible transition-[grid-template-rows`。
- slash 菜单、mention、附件（点击/粘贴/拖拽/文件夹）、发送/停止、`onSubmitCommand` 逻辑不变。

## 3. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`
- `npx vitest run tests/composer-menu.test.ts tests/composer-menu-v3.test.ts tests/slash-menu.test.ts tests/ui-controls.test.ts tests/r6-mode-context.test.ts tests/r6-workspace-sidebar.test.ts`
