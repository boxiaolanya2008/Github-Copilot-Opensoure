# 96 R9-C PR 页签与桌面标题栏（第九轮 C 域）

> 本文件由 R9-C-01（Pull requests 页签/搜索框重叠，图16）与 R9-C-02（桌面标题栏双击最大化/还原）共同维护，按章节区分。

## R9-C-02 桌面标题栏双击最大化/还原

### 问题现象

Windows 桌面端（Electron，`titleBarStyle: 'hidden'` + `titleBarOverlay`）在顶部标题栏/拖拽区双击时窗口不能正确最大化/还原：
最大化状态下双击后仍保持最大化，普通状态下也缺少可靠的原生标题栏行为。

### 根因

1. `desktop/preload.cjs` 在拖拽区 `mousedown` 立即发送 `copilot:window-drag`；`desktop/main.cjs` 收到后若窗口已最大化就立刻 `unmaximize()`，随后渲染层派发的 `dblclick` 再发 `copilot:window-toggle-maximize` 把它最大化回去——最大化双击等于空操作。
2. 前端标题栏没有 `-webkit-app-region: drag`，Chromium 不把拖拽区当原生 caption，原生双击最大化/还原与拖动都依赖脆弱的 JS/IPC 代理；且 `dblclick` 逻辑只存在于 preload，未暴露 `toggleMaximize` 给渲染层，也没有对滚动条/输入框/按钮做统一排除。
3. `BrowserWindow.startDragging` 在部分平台不存在，未做存在性判断会直接抛错；最大化时在 `mousedown` 上还原也会打断双击手势。

### 修复

- `desktop/main.cjs`
  - `copilot:window-drag`：最大化时不再 `unmaximize()`（避免吞掉双击的第一次点击）；`startDragging` 仅在函数存在时调用。
  - `copilot:window-toggle-maximize`：`isMaximized() ? unmaximize() : maximize()`，最大化时还原、普通时最大化。
- `desktop/preload.cjs`
  - `window.copilotDesktop` 新增 `toggleMaximize()` / `startDragging()`，分别发送 `copilot:window-toggle-maximize` / `copilot:window-drag`。
  - 仅 Windows（`process.platform === 'win32'`）在 `DOMContentLoaded` 后注入 `#copilot-desktop-titlebar-regions` 样式：`[data-tauri-drag-region]:not([data-tauri-drag-region="false"])` 为 `-webkit-app-region: drag`，其内部 `button/a/input/textarea/select/label/[contenteditable]/[role=button]/[role=link]` 与 `data-tauri-drag-region="false"` 为 `no-drag`，由 Chromium 原生处理拖动、双击最大化/还原与 Aero 吸附。
  - 保留 `mousedown` 拖拽 IPC（Linux 及其他回退路径），`event.detail >= 2` 时跳过，避免双击第二次按下触发拖动。
  - 移除 preload 自己的 `dblclick` 监听，统一由前端调用 `copilotDesktop.toggleMaximize()`，杜绝一次双击触发两次切换。
- `frontend/src/features/window/index.tsx`
  - 新增导出 `useCustomTitlebarDoubleClick()`：在 `window` 捕获阶段监听 `dblclick`；仅当桌面运行时、非 macOS（桥 `platform !== 'darwin'` 且 `isMacOsPlatform()` 为假）、且 `html[data-windows-custom-titlebar]` 存在时生效；忽略 `defaultPrevented`、非左键、交互元素（`button/a/input/textarea/select/label/[contenteditable]/[role=button]/[role=link]/[data-tauri-drag-region="false"]`）以及滚动条命中（按 `overflowY/overflowX` 与 `clientWidth/clientHeight` 边界判断）；命中拖拽区后 `preventDefault()` 并调用 `copilotDesktop.toggleMaximize()`，无桥时回退到 `getCurrentWindow().toggleMaximize()`。Web 模式与 macOS 下直接返回，不报错。
  - `WindowChrome` 调用该 hook。
- `frontend/src/shell/AppShell.tsx`：应用壳层调用 `useCustomTitlebarDoubleClick()`，覆盖侧栏头部、工作区头部与各页面标题栏的 `data-tauri-drag-region` 区域。
- `desktop/preload.cjs` 的拖拽区目标判断与 `SidebarHeaderBar.tsx` / `WorkspaceHeader.tsx` 既有的 `data-tauri-drag-region` 标注保持一致，按钮等交互控件均通过 `false` 或标签名排除。

### 平台行为

| 平台 | 行为 |
|---|---|
| Windows | 注入 `-webkit-app-region`，原生拖动 + 双击最大化/还原；IPC 通道作为回退同样修复 |
| Linux | 渲染层 `dblclick` → `copilotDesktop.toggleMaximize()` → 主进程切换；`mousedown` 拖动回退不干扰双击 |
| macOS | 不注入样式、不注册前端双击切换，保持 `hiddenInset` 系统默认行为 |
| Web | `isDesktopRuntime()` 为假直接返回，不访问桥，不报错 |

### 验证

- `npx vitest run tests/r9c-titlebar.test.ts`
- `npx tsc --noEmit -p frontend/tsconfig.json`

### 已知限制

- Electron 渲染进程无法在无界面环境中实测真实窗口最大化；测试为源码契约断言，验证了 IPC 通道、目标排除、平台门控与调用路径。
- macOS 上若系统偏好为“双击标题栏最小化”，由系统自行处理，不受本修复影响。
