# 99 远程更新（基于 GitHub 仓库）调研与实现

## 1. 需求

用户要求“加入通过 GitHub 仓库来实现的远程更新机制”。仓库 `origin` 为 `https://github.com/boxiaolanya2008/github-app-opensoure.git`，因此更新源默认指向该仓库的 GitHub Releases 与 raw 清单。

## 2. 更新源

| 优先级 | 来源 | URL |
|---|---|---|
| 1 | GitHub Releases latest 的清单资产 | `https://api.github.com/repos/boxiaolanya2008/github-app-opensoure/releases/latest`，资产名 `update.json` / `latest.json` / `latest.yml` |
| 2 | GitHub Releases latest 的安装包资产 | 按平台后缀选取：Windows `.exe`/`.msi`、macOS `.dmg`/`.pkg`/`.zip`、Linux `.AppImage`/`.deb`/`.rpm` |
| 3 | raw 分支清单 | `https://raw.githubusercontent.com/boxiaolanya2008/github-app-opensoure/{HEAD,main,master}/update.json` |

- 仓库可用环境变量 `COPILOT_UPDATE_REPO=owner/repo` 覆盖。
- 清单字段：`version`（必需，可带 `v`）、`url`（绝对 HTTPS 或相对发布资产名）、`sha256`/`sha512`、`notes`、`publishedAt`、`channel`。
- 所有请求仅允许 `https:`，超时 15s（下载 30s），5xx 重试 2 次，重定向最多 5 次。
- 通道：`stable` 只接受正式版本；`beta`（含设置里的 `prerelease`/`nightly`）接受预发布版本。

## 3. 状态机

`idle → checking → available | not-available | error`；`available → downloading → downloaded → installing`；下载失败/校验失败/非 HTTPS → `error`；`error → checking | downloading | idle`。

状态文案：Checking for updates… / Update available vX.Y.Z / Download / Downloading… N% / Restart to install / You're up to date / Update failed + Retry。

## 4. 架构

```
desktop/updater.cjs
  ├─ 纯函数：buildLatestReleaseApiUrl / buildReleasesApiUrl / buildReleaseAssetUrl / buildRawManifestUrls
  │           parseSemver / compareVersions / isUpdateAvailable
  │           normalizeDigest / digestAlgorithm / verifyDigest（sha256/sha512）
  │           parseManifestText（JSON + latest.yml YAML）/ pickReleaseAsset / resolveManifestUrl
  ├─ requestText(url)   HTTPS GET + 超时 + 5xx 重试 + 重定向 + 拒绝非 HTTPS
  ├─ downloadFile(url, dest, {onProgress})  流式写临时文件后原子 rename
  ├─ createUpdater({ currentVersion, requestText, downloadFile, spawn, quit, loadPreferences, savePreferences, ... })
  │    check({ channel? }) / download() / install() / getStatus() / onStatus() / reset()
  │    setPreferences({ autoUpdate?, channel? }) / getPreferences() / startAutoCheck(delayMs)
  └─ registerUpdateIpc(ipcMain, updater)
       copilot:update-check(options?) / copilot:update-download / copilot:update-install /
       copilot:update-status / copilot:update-preferences
       状态变化时向所有 BrowserWindow 广播 copilot:update-status

desktop/main.cjs
  ├─ createUpdateController()：currentVersion=app.getVersion()，下载目录 userData/updates，
  │  偏好读写 userData/updates.json（loadPreferences/savePreferences），quit=app.quit()
  ├─ registerIpcHandlers() 注册 IPC 与 copilot:app-version
  └─ 主窗口创建后调用 updateController.startAutoCheck()：autoUpdate 开启时延迟 3s 静默检查，失败只发状态事件

desktop/preload.cjs
  └─ window.copilotDesktop 增加 getAppVersion / checkForUpdates(options?) / setUpdatePreferences /
     downloadUpdate / installUpdate / getUpdateStatus / onUpdateStatus / offUpdateStatus

shared/src/domain/updates.ts
  └─ 默认仓库常量、通道/状态/迁移表、UpdateManifest/UpdateStatus、URL 构造、semver、digest、状态文案

frontend/src/features/settings/views/ProductUpdatesView.tsx（settings tab: updates）
  └─ 当前版本、状态文案、Check / Download / Restart to install / Retry、release notes 链接、
     autoUpdate 开关（updates.autoUpdate）与 channel 选择（updates.channel：stable / prerelease）；
     切换时调用 setUpdatePreferences，检查时传 { channel, autoUpdate }；无 copilotDesktop 时显示 desktop only
frontend/src/features/productUpdates/updateBridge.ts
  └─ 读取 window.copilotDesktop 更新桥，复用 shared 的 updateStatusText；UPDATE_CHANNEL_OPTIONS 使用设置枚举值 stable/prerelease
```

## 5. 安装路径

| 平台 | 行为 |
|---|---|
| Windows | `.exe` 以 `/S --updated` detached 启动；`.msi` 用 `msiexec /i <file> /passive`；启动后 150ms 调用 `app.quit()` |
| macOS | `.dmg`/`.pkg`/`.zip` 交给 `open` |
| Linux | `.AppImage` 直接 detached 启动并退出；`.deb`/`.rpm` 交给 `xdg-open` |

下载前校验 URL 为 HTTPS；清单带 `sha256`/`sha512` 时下载完成后校验，失败删除文件并进入 `error`。

## 6. 设置页注册

- `shared/src/domain/settings.ts`：`SETTINGS_TABS` 新增 `{ tab: 'updates', label: 'Updates', group: 'main', ... }`；`SETTINGS_SECTION_META` 新增 `updates-release-notes`。
- `frontend/src/pages/SettingsPage.tsx`：import `ProductUpdatesView`，`renderTabView` 新增 `case 'updates'`。
- `frontend/src/features/settings/SettingsIcons.tsx`：`SettingsTabIcon.updates` 图标（由 r9a-settings-sidebar 测试要求）。

## 7. 测试与验证

`tests/round17-remote-update.test.ts`：URL 构造、JSON/YAML 清单解析、semver 与预发布比较、状态迁移与文案、sha256 校验、控制器 check（API 可用/最新/404 回退 raw/网络失败/通道参数与保存的通道偏好）、download（校验通过/校验失败/拒绝非 HTTPS）、install（Windows 启动安装器并退出）、偏好持久化与启动静默检查（autoUpdate 关闭时不请求）、main/preload 接线、设置页注册与文案、`UPDATE_CHANNEL_OPTIONS` 每个值通过 `coerceSettingValue('updates.channel', value)`。

```
npx vitest run tests/round17-remote-update.test.ts
npx tsc --noEmit -p frontend/tsconfig.json
node --check desktop/main.cjs desktop/preload.cjs desktop/updater.cjs
```

## 8. 未覆盖

- Electron 实机运行安装器与重启替换；真实 GitHub Releases 网络端到端（单测注入 requestText/downloadFile/spawn）。
- 自动检查仅在启动后执行一次（autoUpdate 开启时延迟 3s 静默检查，失败只发状态事件、不弹窗），无周期性轮询；设置页切换开关/通道后由前端通过 `copilot:update-preferences` 同步到主进程并持久化到 `userData/updates.json`。
