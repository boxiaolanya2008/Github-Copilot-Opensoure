# S96 子系统：R9-C Pull Requests 页签与桌面标题栏

> 第九轮 C 域子系统文档，按章节维护：R9-C-01（Pull requests 页签/搜索框）与 R9-C-02（桌面标题栏双击最大化/还原）。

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
