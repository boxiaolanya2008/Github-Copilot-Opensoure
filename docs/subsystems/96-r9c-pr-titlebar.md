# S96 子系统：R9-C Pull Requests 页签与桌面标题栏

> 第九轮 C 域子系统文档，按章节维护：R9-C-01（Pull requests 页签/搜索框）与 R9-C-02（桌面标题栏双击最大化/还原）。

## R9-C-01 Pull requests 列表页布局（页签 / 搜索框 / 顶部按钮）

### 归属文件

- `frontend/src/features/pullRequests/PullRequestListView.tsx`：列表页头部、工具栏、搜索表单、分段页签、预设行与列表滚动区。
- `frontend/src/pages/PullsPage.tsx`：`pulls-page` 全高 flex 列外壳。
- `tests/r9c-pr-tabs.test.ts`：结构 / class 契约测试。
- `frontend/src/features/pullRequests/README.md`：模块说明。
- `docs/research/96-r9c-pr-titlebar.md`、`docs/subsystems/96-r9c-pr-titlebar.md`：本文件（与 R9-C-02 共同维护）。

### 结构契约（data-testid）

- `pr-list-page`（根，`data-my-work-detail-pane`、`data-content-leading-inset`）
- `pr-list-header` > `pr-list-header-actions`（含 `Create pull request` 按钮与 `data-window-caption-spacer`）
- `pr-list-toolbar`（`flex flex-col gap-2`）> `pr-list-toolbar-row`（`flex flex-wrap items-center gap-2`）
- `pr-list-search-form`（`relative flex min-w-48 flex-1 basis-48 items-center`）> `pr-list-search-input`（`aria-label="Search pull requests"`，placeholder `Search pull requests…`）
- `pr-list-state-tabs`（`role="tablist"`，`flex max-w-full shrink-0 flex-wrap items-center`）> `pr-state-tab-open|closed|merged|all`（`role="tab"`、`aria-selected`）
- `pr-list-presets` > `pr-list-preset-{slug}`
- `pr-list-content`（`min-h-0 flex-1 overflow-y-auto`）

### 布局约束

- 头部、工具栏、搜索表单、页签、预设与内容区不得使用 `absolute` / `fixed` / `sticky` / 负 margin / 固定 `top` 等叠层定位（搜索框内装饰 `SearchIcon` 的 `absolute left-2` 除外）。
- 所有 utility class 必须存在于预编译的 `frontend/src/styles/original/**`（如 `min-w-48` 存在，`min-w-[12rem]` 不存在）。
- 窄宽度下搜索框占满整行、分段页签换行到下一行，不压缩输入框、不互相遮挡。
- 桌面端 Windows 通过 `data-window-caption-spacer` 复用原版 `--windows-caption-clearance` 规则，右上按钮不落入窗口控制按钮区域。

### 验证命令

- `npx vitest run tests/r9c-pr-tabs.test.ts`
- `npx tsc --noEmit -p frontend/tsconfig.json`

## R9-C-02 桌面标题栏双击最大化/还原

### 归属文件

- `desktop/main.cjs`：`copilot:window-drag`、`copilot:window-toggle-maximize` IPC 处理。
- `desktop/preload.cjs`：`window.copilotDesktop = { isDesktop, platform, openExternal, toggleMaximize, startDragging, onDeepLink }`；Windows 原生拖拽区样式注入；拖拽 `mousedown` 回退。
- `frontend/src/features/window/index.tsx`：`useCustomTitlebarDoubleClick()`、`WindowChrome` 挂载。
- `frontend/src/shell/AppShell.tsx`：`AppShell` 挂载 `useCustomTitlebarDoubleClick()`。
- `frontend/src/shell/SidebarHeaderBar.tsx`、`frontend/src/shell/WorkspaceHeader.tsx`：拖拽区 `data-tauri-drag-region` 标注（标题栏/侧栏头部）。
- `tests/r9c-titlebar.test.ts`：源码契约测试。

### 契约

- 渲染层双击 `[data-tauri-drag-region]`（值为 `false` 或内部交互元素/滚动条除外）→ `window.copilotDesktop.toggleMaximize()` → `ipcRenderer.send('copilot:window-toggle-maximize')` → 主进程 `win.isMaximized() ? win.unmaximize() : win.maximize()`。
- 主进程 `copilot:window-drag` 在最大化时直接返回，不在 `mousedown` 上还原，保证双击还原不被第一次点击抵消；`startDragging` 调用前做存在性判断。
- 仅桌面运行时且 `html[data-windows-custom-titlebar]`、非 macOS 生效；macOS 保持系统默认；Web 模式安全无报错。
- Windows 由 preload 注入 `-webkit-app-region: drag/no-drag` 原生标题栏拖拽区；`data-tauri-drag-region="false"` 与按钮/输入等交互元素为 `no-drag`。

### 行为与边界

- 双击按钮、输入框、链接、`[role="button"]`、`[contenteditable="true"]`、滚动条不触发最大化切换。
- macOS：preload 不注入样式；前端 `isMacOsPlatform()` 与桥 `platform === 'darwin'` 双重门控。
- 已知限制：Electron 窗口实例无法在单元测试中真实最大化，测试为源码契约断言。

### 验证命令

- `npx vitest run tests/r9c-titlebar.test.ts`
- `npx tsc --noEmit -p frontend/tsconfig.json`
