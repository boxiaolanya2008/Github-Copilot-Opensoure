# desktop

Electron 桌面壳，使重建后的 Copilot 应用默认以桌面窗口运行（`npm start` / `npm run desktop`）。

| 文件 | 职责 |
|---|---|
| `main.cjs` | Electron 主进程：单实例锁、`myapp://` 深链（`second-instance` / `open-url` / 初始 argv）、`BrowserWindow` 创建、本地静态服务器加载 `frontend/dist`、自动拉起并等待后端、外部链接与窗口拖动 IPC |
| `preload.cjs` | `contextBridge` 暴露最小 `window.copilotDesktop` API 与 `__COPILOT_DESKTOP_SIM__`，把深链投递到渲染层（CustomEvent + BroadcastChannel + localStorage）；暴露更新 API（checkForUpdates/downloadUpdate/installUpdate/getUpdateStatus/onUpdateStatus/offUpdateStatus/getAppVersion）与文件定位（revealItem/openPath） |
| `updater.cjs` | 基于 GitHub Releases 的远程更新：清单获取（release 资产 / raw update.json）、semver 比较、HTTPS 下载、sha256/sha512 校验、安装器启动与状态机；`registerUpdateIpc` 注册 `copilot:update-*` IPC |
| `../scripts/desktop.mjs` | 启动脚本：检查/构建 `frontend/dist`、定位 Electron 二进制、`--dev` 模式启动 Vite+后端、转发参数与退出清理 |

启动方式与环境变量见 [docs/subsystems/57-desktop-shell.md](../docs/subsystems/57-desktop-shell.md)。
