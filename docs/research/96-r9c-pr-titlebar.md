# 96 R9-C PR 页签与桌面标题栏（第九轮 C 域）

> 本文件由 R9-C-01（Pull requests 页签/搜索框重叠，图16）与 R9-C-02（桌面标题栏双击最大化/还原）共同维护，按章节区分。

## R9-C-01 Pull requests 列表页页签与搜索框/顶部按钮重叠（图16）

### 问题现象

用户图16红圈：Pull requests 列表页顶部 Open / Closed / Merged / All 分段页签与搜索框、右上 `+ Create pull request` 按钮重叠/被遮挡。

### 根因

前端使用原版 bundle 预编译的 `frontend/src/styles/original/app-base.part*.css`，Vite 不做 Tailwind 编译，所以组件里任意未在预编译 CSS 中出现的 utility class 都是死类。实测（headless Edge + CDP 测量 `/pulls`）：

1. `PullRequestListView.tsx` 的搜索表单写了 `min-w-[12rem]`，该 class 在 `original/*.css` 中不存在，搜索框在窄主区内被压缩到 71px（占位文字被裁切），并与右侧 199px 的固定宽度分段页签紧贴在同一行；更窄时输入框几乎消失。
2. 桌面端 Windows 使用 `titleBarStyle: 'hidden'` + `titleBarOverlay`（`desktop/main.cjs` 的 `WINDOWS_TITLEBAR_HEIGHT = 40`），窗口控制按钮（最小化/最大化/关闭）原生叠加在页面最右上方约 `--windows-caption-clearance` 宽度内。页面头部 `pr-4` 没有为 caption 区域留位，右上 `Create pull request` 按钮落在窗口控制按钮下方；原版壳层通过 `data-window-caption-spacer` / `data-window-caption-anchor`（`app-base.part8.css` 的 `html[data-windows-custom-titlebar]` 规则）预留 `--windows-caption-clearance`。
3. 头部、工具栏、搜索框与页签都在普通文档流里（无 absolute/fixed/sticky，`SearchIcon` 的 `absolute left-2` 只是输入框内的装饰图标），重叠来自上述压缩与 caption 叠加，而不是负 margin。

### 修复

- `frontend/src/features/pullRequests/PullRequestListView.tsx`
  - 根节点 `data-testid="pr-list-page"`，保持 `flex h-full min-h-0 min-w-0 flex-1 flex-col` 纵向分区。
  - 头部 `pr-list-header`：标题/计数/范围 + `pr-list-header-actions`（`Create pull request` 主按钮 + 原版 `data-window-caption-spacer` 占位，桌面端自动让出 `--windows-caption-clearance`，Web 端 calc 钳制为 0）。
  - 工具栏 `pr-list-toolbar` 改为 `flex shrink-0 flex-col gap-2`，行内 `pr-list-toolbar-row` 使用 `flex flex-wrap items-center gap-2`。
  - 搜索表单 `pr-list-search-form`：`relative flex min-w-48 flex-1 basis-48 items-center`（`min-w-48` = 12rem，原版 CSS 已生成），输入框 `pr-list-search-input`；窄主区时搜索框占满整行并换行，不再被压扁。
  - 分段页签容器 `pr-list-state-tabs`：`role="tablist"`、`aria-label="Pull request state"`，`flex max-w-full shrink-0 flex-wrap items-center gap-0.5`，四个按钮 `data-testid="pr-state-tab-{open|closed|merged|all}"`、`role="tab"`、`aria-selected`，保留 Open / Closed / Merged / All 顺序与 `applyState`。
  - 预设行 `pr-list-presets` 独立成行，按钮 `data-testid="pr-list-preset-{name}"`；列表滚动区 `pr-list-content`。
  - 仅使用 `original/app-base.part*.css` 已存在的 utility class，移除死类 `min-w-[12rem]`。
- `frontend/src/pages/PullsPage.tsx`：外包 `data-testid="pulls-page"` 的 `flex h-full min-h-0 min-w-0 flex-1 flex-col` 容器，保证列表视图撑满路由区域。

### 验证

- `npx vitest run tests/r9c-pr-tabs.test.ts`（8 tests：testid 契约、回归标记 `role="tablist"` / `Search pull requests…`、页签顺序、布局容器无 overlay 定位、搜索/页签分区与换行、className 全部存在于原版 CSS、caption spacer、PullsPage 外壳）。
- `npx tsc --noEmit -p frontend/tsconfig.json`
- headless Edge 1200px / 620px 实测：`pr-list-search-form` 与 `pr-list-state-tabs` 无矩形交集；620px 时搜索框 278px 整行、页签换到下一行（y 92），无重叠/溢出。

### 已知限制

- 无桌面端实机窗口截图；caption spacer 复用原版 CSS 规则，Electron 下由 `native.ts` 写入 `--windows-caption-controls-width` / `--windows-caption-gap`。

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
