# S99 子系统：远程更新（GitHub Releases，R17-04）

## 1. 所属文件

| 文件 | 职责 |
|---|---|
| `desktop/updater.cjs` | 主进程更新逻辑：清单获取、semver 比较、HTTPS 请求/下载、sha256/sha512 校验、安装器启动、状态机、IPC 注册 |
| `desktop/main.cjs` | `createUpdateController()`（版本取 `app.getVersion()`、下载目录 `userData/updates`、退出用 `app.quit()`）；注册 `copilot:app-version` 与更新 IPC |
| `desktop/preload.cjs` | `window.copilotDesktop` 暴露 `getAppVersion` / `checkForUpdates` / `downloadUpdate` / `installUpdate` / `getUpdateStatus` / `onUpdateStatus` / `offUpdateStatus` |
| `shared/src/domain/updates.ts` | 默认仓库、通道/状态常量与迁移表、`UpdateManifest`/`UpdateStatus`、URL 构造、semver/digest、状态文案、`UPDATE_IPC` |
| `frontend/src/features/settings/views/ProductUpdatesView.tsx` | 设置 “Updates” 视图：版本、状态、检查/下载/安装/重试、release notes、autoUpdate、channel；Web 模式提示 desktop only |
| `frontend/src/features/productUpdates/updateBridge.ts` | 读取 `window.copilotDesktop` 更新桥与文案辅助 |
| `shared/src/domain/settings.ts` | `SETTINGS_TABS` 新增 `updates`；`SETTINGS_SECTION_META` 新增 `updates-release-notes` |
| `frontend/src/pages/SettingsPage.tsx` | `case 'updates'` 渲染 `ProductUpdatesView` |
| `frontend/src/features/settings/SettingsIcons.tsx` | `SettingsTabIcon.updates` 图标映射 |
| `tests/round17-remote-update.test.ts` | 单元与接线测试 |

## 2. 契约

- 默认仓库：`boxiaolanya2008/github-app-opensoure`；`COPILOT_UPDATE_REPO=owner/repo` 可覆盖。
- IPC：`copilot:update-check`、`copilot:update-download`、`copilot:update-install`、`copilot:update-status`（invoke 返回当前状态，同时作为事件通道向渲染层广播状态）。
- `copilot:app-version`：返回 `app.getVersion()`。
- 状态：`idle | checking | available | not-available | downloading | downloaded | installing | error`。
- `UpdateStatus`：`{ state, currentVersion, latestVersion?, manifest?, filePath?, progress?, error?, message?, checkedAt?, channel? }`。
- `UpdateManifest`：`{ version, url, sha256?, notes?, publishedAt?, releaseUrl?, channel? }`。
- 通道：`stable` / `beta`；`updates.channel` 的 `prerelease`/`nightly` 映射为 `beta`。

## 3. 行为

- 清单优先 Releases latest 的 `update.json`/`latest.json`/`latest.yml`，否则取平台安装包资产，再回退 raw `update.json`（HEAD/main/master）。
- 仅允许 HTTPS；请求超时 15s、下载 30s、5xx 重试 2 次、重定向最多 5 次。
- 下载到 `<userData>/updates/<version>/<file>`，临时 `.part` 完成后 rename；清单有 sha256/sha512 时校验，失败删除并进入 `error`。
- 安装：Windows `.exe` detached `/S --updated` 后 `app.quit()`，`.msi` 用 `msiexec`；macOS 用 `open`；Linux AppImage 直接启动、deb/rpm 用 `xdg-open`。
- 只有 `compareVersions(latest, current) > 0` 且通道允许时才进入 `available`。

## 4. 验证

```
npx vitest run tests/round17-remote-update.test.ts tests/r9a-settings-sidebar.test.ts tests/desktop-shell.test.ts
npx tsc --noEmit -p frontend/tsconfig.json
node --check desktop/main.cjs desktop/preload.cjs desktop/updater.cjs
```

## 5. 未覆盖

- Electron 实机运行安装器与重启替换；真实 GitHub Releases 端到端（测试注入 `requestText`/`downloadFile`/`spawn`）。
- 后台自动检查定时器（`updates.autoUpdate` 已持久化，当前仅手动触发检查）。
