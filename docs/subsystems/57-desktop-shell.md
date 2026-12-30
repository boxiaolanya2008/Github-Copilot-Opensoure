# S57 子系统：Electron 桌面壳（desktop shell，R5-14）

> 任务：按用户要求“不要使用网页版，默认使用桌面端”，新增 Electron 桌面壳作为默认运行时。
> 文件：`desktop/main.cjs`、`desktop/preload.cjs`、`desktop/README.md`、`scripts/desktop.mjs`、`package.json`。

## 1. 原版依据（github-app-no-soure 反编译资源）

| 原版资产 | 观察 | 在本项目的对应 |
|---|---|---|
| `index.html` | `<title>GitHub Copilot</title>`、`/favicon.png`、`<output id="startup-loader">`（含 `data-tauri-drag-region` 拖拽区与启动标记）、先加载 `first-paint-theme.js` + `first-paint-theme.css` | `frontend/index.html` 已按此结构重建；Electron 窗口初始标题 `GitHub Copilot`、背景色 `#ffffff` |
| `first-paint-theme.js` / `first-paint-theme.css` | 解析阻塞脚本读取 `copilot.first-paint-theme.v2`，在首帧前设置 `data-theme-tone`、`color-scheme`、`--first-paint-background` | Electron 主进程 `backgroundColor: '#ffffff'` 与页面首帧主题脚本配合，避免白屏闪烁 |
| `assets/windowsCustomTitlebar-C7J2bo3x.js` / `windowsCustomTitlebar-DaJeSDIz.js` | 仅在桌面端（`e()` 判断 Tauri/桌面运行时）且 Windows 平台调用 Tauri 命令 `set_windows_custom_titlebar`，传入 `{ enabled, zoom, backgroundColor, foregroundColor, borderColor, overlayActive, overlayColor }` | 前端 `native.ts` 仿真命令 `set_windows_custom_titlebar` 负责写 `data-windows-custom-titlebar` 与 `--windows-titlebar-height` 等 CSS 变量；Electron 主进程在 Windows 使用 `titleBarStyle: 'hidden'` + `titleBarOverlay` 绘制系统标题栏按钮（对齐 `--windows-caption-controls-width` 预留区） |
| `assets/platform-Bp24yqDh.js` | 通过 `document.documentElement.dataset.platform` 判断 macos/windows/linux | 前端 `getDesktopPlatform()` 读取 `data-platform`；`AppShell.applyDefaultDocumentChrome()` 默认写 `windows` |
| `assets/SecondaryWindowChrome-8ZCdwuAa.js` | 次级窗口外壳 `data-secondary-window-chrome` | 前端 `features/window/index.tsx` 的 `SecondaryWindowChrome` 已重建；Electron 单窗口运行 |
| `assets/tauri-compat-SrNRcmqA.js` | Tauri 兼容层，`__TAURI_INTERNALS__` 存在时走真实宿主 | `frontend/src/lib/native.ts` 检测 `__TAURI_INTERNALS__` 或 `__COPILOT_DESKTOP_SIM__`；预加载脚本注入 `__COPILOT_DESKTOP_SIM__ = true` 使渲染层进入桌面运行时分支（无需改动前端文件） |
| 后端 `backend/src/cloud/deepLink.ts` + `shared/src/domain/cloud.ts` | `CLOUD_AUTH_SCHEME = 'myapp'`、`CLOUD_AUTH_DEEP_LINK_ORIGIN = 'myapp://auth/callback'`，单实例深链解析（`extractDeepLinkFromArgv` / `parseCloudDeepLink`） | 主进程实现单实例锁与 `myapp://` 提取；深链转发给渲染层，由 `useCloudAuth` → `registerCloudAuthDeepLink` → `cloud_auth_complete` 完成登录（与现有 OAuth/cloud 回调兼容） |

## 2. 架构

```
scripts/desktop.mjs
  ├─ 非 --dev：检查 frontend/dist/index.html（缺失则 npm run build），FRONTEND_URL 存在时跳过构建
  ├─ --dev：仅 spawn scripts/dev.mjs 并透传退出码，不再自行等待/拉起 Electron
  │    （R5-16 后 dev.mjs 默认桌面模式：dev.mjs → dev-desktop.mjs → node scripts/desktop.mjs + FRONTEND_URL=http://localhost:5173；
  │     窗口由后者这次不带 --dev 的调用打开，避免递归启动与双窗口）
  └─ spawn electron .（cwd=仓库根）
        │
        ▼
desktop/main.cjs（Electron 主进程）
  ├─ app.requestSingleInstanceLock() ── 失败直接退出
  ├─ second-instance(argv) / open-url / 初始 argv → 提取 myapp:// → 投递渲染层
  ├─ ensureBackend()：
  │    · 端口已监听 → 复用（dev 模式）
  │    · 否则 spawn：node/electron(ELECTRON_RUN_AS_NODE) + node_modules/tsx/dist/cli.mjs backend/src/index.ts
  │      环境变量 PORT / WS_TOKEN / DB_PATH；回退 npm run start -w backend
  │    · 轮询 127.0.0.1:PORT 直到可连接（45s 超时，失败弹窗并退出）
  ├─ 生产：内置静态 HTTP 服务器（127.0.0.1 随机端口）服务 frontend/dist，含 SPA 回退与路径穿越防护
  │    地址加 ?ws_port=PORT&ws_token=TOKEN（与 shared WS_QUERY_PARAMS 一致，绕开 file:// 绝对路径问题）
  │    FRONTEND_URL 存在时直接加载该 URL（dev：http://localhost:5173）
  ├─ BrowserWindow：1280x800、最小 960x600、contextIsolation:true、nodeIntegration:false、sandbox:true、preload.cjs
  ├─ setWindowOpenHandler / will-navigate：http(s) 外链交给 shell.openExternal，其余新窗口拒绝
  ├─ IPC：copilot:open-external、copilot:window-drag、copilot:window-toggle-maximize、copilot:get-deep-link-state
  └─ before-quit：结束后端子进程（Windows 用 taskkill /T /F）、关闭静态服务器
```

## 3. 预加载桥（`desktop/preload.cjs`）

- `window.copilotDesktop = { isDesktop: true, platform, openExternal(url), onDeepLink(cb) }`（仅通过 `contextBridge` 暴露，不泄漏 Node/Electron 对象）。
- `window.__COPILOT_DESKTOP_SIM__ = true`：让现有 `isDesktopRuntime()` 返回 `true`，启用前端桌面运行时分支（标题栏仿真、外链走 `open_external_url` 仿真命令等）。
- 深链投递：订阅 `copilot:deep-link` IPC。已有 `onDeepLink` 订阅者时逐个回调并派发 `window` 的 `CustomEvent('myapp://')` 与 `BroadcastChannel('myapp-auth')`；尚无订阅者时缓存并在 `localStorage['myapp:auth:callback']` 落盘，供 `registerCloudAuthDeepLink` 挂载时消费。与 `frontend/src/features/cloudAuth/deepLink.ts` 的三种监听通道一一对应。
- 标题栏拖拽：监听 `[data-tauri-drag-region]`（排除 `false` 与按钮/输入等交互元素）的 `mousedown` / `dblclick`，通过 IPC 调 `win.startDragging()` / 最大化切换。前端标题栏未含 `-webkit-app-region` CSS，因此由主进程代理。

## 4. 启动方式

| 命令 | 行为 |
|---|---|
| `npm start` / `npm run desktop` | 默认桌面端：缺失 `frontend/dist` 时自动 `npm run build`，再启动 Electron（主进程自动拉起后端） |
| `npm run desktop:dev` | 等价 `node scripts/desktop.mjs --dev`：委托 `scripts/dev.mjs`（Vite + 后端 + 经 `dev-desktop.mjs` 启动 Electron），`desktop.mjs` 自身不再另开窗口 |
| `npm run start:backend` | 仅启动后端（原 `npm start` 行为，供网页/服务模式） |
| `node scripts/desktop.mjs --help` | 打印用法与环境变量 |

环境变量：`FRONTEND_URL`（覆盖加载地址）、`COPILOT_DESKTOP_PORT` / `BACKEND_PORT` / `PORT`（后端端口，默认 7801）、`WS_TOKEN`（默认 `dev-token`）、`DB_PATH`（默认 `backend/data/app.db`）、`COPILOT_DESKTOP_DIST_DIR`、`COPILOT_DESKTOP_NO_BACKEND=1`。

Electron 未安装时，脚本输出明确提示：`npm install --save-dev electron`，并以退出码 1 结束。

## 5. 深链（myapp://）

- 注册：`app.setAsDefaultProtocolClient('myapp')`（未打包时附带 `process.execPath` 与入口脚本）。
- Windows/Linux：命令行参数携带 `myapp://auth/callback?ticket=...&state=...` → `findDeepLink(argv)` → `dispatchDeepLink`；第二实例通过 `second-instance` 聚焦已有窗口并转发。
- macOS：`open-url` 事件（`event.preventDefault()`）→ `dispatchDeepLink`。
- 窗口未加载完成时进入 `pendingDeepLinks` 队列，`did-finish-load` 后统一发送。
- 前端收到后由 `cloudAuthStore.completeBrowserCloudAuth` 调后端 `cloud_auth_complete`，与 `backend/src/commands/cloud.ts` 的 OAuth/cloud 回调处理一致。

## 6. 打包说明（后续可选）

当前为开发态运行（`electron .`），未配置 `electron-builder`/`electron-forge`。如需分发安装包：
- 打包时需将 `frontend/dist`、`backend`、`shared`、`node_modules/tsx` 一并作为 extraResources，或预先 `vite build` 后由主进程静态服务器托管。
- macOS 需在 `Info.plist` 声明 `CFBundleURLTypes`（`myapp` scheme），Windows 需在安装器写入协议注册表项（`HKCR\myapp`）。
- 应用图标可复用原版 `assets/app-icons` / `favicon.png`。

## 7. 已知限制

- 标题栏 overlay 配色仅在 `nativeTheme` 切换时更新为亮/暗默认色，未与页面内部自定义主题实时同步（前端 `set_windows_custom_titlebar` 仿真命令只改 DOM）。
- `data-platform` 由前端 `AppShell` 默认写 `windows`；在 macOS/Linux 上窗口使用原生标题栏（macOS `hiddenInset`），自定义标题栏行为仅 Windows 完整启用。
- 静态服务器仅监听 `127.0.0.1` 随机端口，无鉴权，仅本机可访问；`ws_token` 通过 URL 查询参数传递给渲染层（与浏览器模式一致）。
- 后端子进程退出时主进程弹窗提示但不自动重启。
- 生产加载依赖内置静态服务器而非 `file://`，因此不要求 `vite.config.ts` 设置 `base: './'`（与 w5-desktop-build 解耦）。
