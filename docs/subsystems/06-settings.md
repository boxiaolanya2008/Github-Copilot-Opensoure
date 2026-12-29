# 06 — Settings 子系统

设置子系统提供原版风格的设置页（侧栏标签 + 右侧内容）、设置读写与本地缓存、主题应用到 DOM，以及后端设置持久化 RPC。

## 文件

| 文件 | 说明 |
|---|---|
| `shared/src/domain/settings.ts` | 设置键默认值 `SETTING_DEFAULTS`、类型 `SettingValue`/`SettingsMap`/`SettingsSnapshot`、主题解析 `resolveTheme` + `THEME_PALETTES`、通知理由 `NOTIFICATION_REASONS`、时长选项 `TOAST_DURATION_OPTIONS`、标签元数据 `SETTINGS_TABS`、分区元数据 `SETTINGS_SECTION_META`、RPC 常量 `SETTINGS_RPC`/`PROXY_RPC` |
| `backend/src/commands/settings.ts` | `registerCommands(registry, { db, broadcast })`：`get_settings` / `update_setting` / `reset_setting` / `save_proxy_credential` / `delete_proxy_credential`，SQLite `kv` 持久化 |
| `frontend/src/stores/settingsStore.ts` | 设置状态 store：`loadSettings`、`getSettingValue`/`getSetting`、`updateSetting`、`resetSetting`、`startSettingsEventSync`、`applyThemeToDocument`、`useSetting`、`useSettingsState` |
| `frontend/src/features/settings/SettingsRow.tsx` | 原版 `SettingsHeader` 与 `SettingsRow`（`data-settings-header` / `data-settings-row` / `data-subsetting-id`） |
| `frontend/src/features/settings/SettingsSection.tsx` | 原版 `SettingsSection`（`<section data-section-id>`） |
| `frontend/src/features/settings/SettingsControls.tsx` | `SettingsSwitch`（原版 `_track_corq5_1` / `_thumb_corq5_2` 开关结构）、`SettingsSegmentedControl`、`SettingsSelect`、`SettingsButton`、`SettingsTextInput`、`SettingsTextArea`、`SettingsSlider`、`InlineBanner` |
| `frontend/src/features/settings/SettingsIcons.tsx` | 标签与控件的内联 SVG 图标（`SettingsTabIcon` 映射） |
| `frontend/src/features/settings/SettingsSidebar.tsx` | 左侧设置导航：`Search settings…` 搜索框、`Skip to settings content`、标签列表（图标/文案/徽标）、按标签/关键字/分区标题过滤 |
| `frontend/src/features/settings/meta.ts` | `sectionMeta(id)`：从 `SETTINGS_SECTION_META` 取分区元数据 |
| `frontend/src/features/settings/views/GeneralSettingsView.tsx` | General：About 卡片、自动更新/渠道、存储位置、当前主题、启动/托盘/关窗托盘、跳过删除确认、查找位置、声音、Streamer Mode、Getting started checklist、Wallpaper |
| `frontend/src/features/settings/views/NotificationsSettingsView.tsx` | Notifications：9 个桌面通知 reason 开关 |
| `frontend/src/features/settings/views/ThemesSettingsView.tsx` | Themes：Mode、Palettes（GitHub / GitHub Dimmed 卡片）、High contrast、Terminal appearance（mode/font/WebGL） |
| `frontend/src/features/settings/views/AccessibilitySettingsView.tsx` | Accessibility：Display / Notifications / Announcements / Keyboard / Conversation transcript |
| `frontend/src/features/settings/views/SessionsSettingsView.tsx` | Sessions：默认模型、Manage sessions、Verbosity、CLI 会话、Default agent、Instructions、水印、Tool permissions、Agent assessment、Agent merge byline、Commit attribution、Memory、Remote access、Branch prefix、Worktree location、确认弹窗跳过、Session cleanup |
| `frontend/src/features/settings/views/NetworkSettingsView.tsx` | Network：Proxy sign-in（保存/删除/编辑）、Network diagnostics 说明 |
| `frontend/src/features/settings/views/ExperimentalSettingsView.tsx` | Experimental：`Filter … experiments…` 与空态 `No experiments found` |
| `frontend/src/features/settings/views/DevelopersSettingsView.tsx` | Debug tools：React Scan 等 13 个调试开关 + Copilot quota / Previews 标题 |
| `frontend/src/features/settings/views/OtherSettingsViews.tsx` | Computer Use、Model providers、Cloud Projects、Voice dictation、Accounts 的元数据分区与少量开关 |
| `frontend/src/pages/SettingsPage.tsx` | 默认导出页面：设置弹窗壳层（`data-settings-dialog-root` / `data-settings-content-root` / `data-settings-topbar` / `data-settings-scroll`）、标签内容路由、错误提示、关闭按钮 |
| `docs/research/06-settings.md` | 原版 chunk 调研记录 |

## 共享协议（`@shared/domain/settings`）

### RPC 命令

| 命令 | 参数 | 返回 | 说明 |
|---|---|---|---|
| `get_settings`（`SETTINGS_RPC.getSettings`） | — | `SettingsSnapshot { values, settings, revision }`：默认值 + 已存覆盖值 | 同时兼容 redo-05 `appStore.normalizeSettingsResponse` 读取 `settings` 字段 |
| `update_setting`（`SETTINGS_RPC.updateSetting`） | `{ key: string, value: SettingValue }` | `{ key, value, revision }` | 写入 `kv["settings:values"]`，递增 `settings:revision`，广播 `setting_changed` |
| `reset_setting`（`SETTINGS_RPC.resetSetting`） | `{ key: string }` | `{ key, value: 默认值, revision }` | 从覆盖表删除键，广播 `setting_reset` |
| `save_proxy_credential`（`PROXY_RPC.save`） | `{ proxy, username, password, browser }` | `{ proxy, username, browser }`（不回传密码） | 存 `kv["settings:proxy_credential"]` |
| `delete_proxy_credential`（`PROXY_RPC.remove`） | — | `{ removed: true }` | 删除代理凭据 |

校验：键必须匹配 `^[A-Za-z][A-Za-z0-9._-]{0,199}$`（错误码 `invalid_setting_key`）；值必须可 JSON 序列化（`invalid_setting_value`）；代理凭据要求三项非空（`invalid_proxy_credential`）。

### 服务端事件

| 事件 | 负载 |
|---|---|
| `setting_changed` | `{ type: 'setting_changed', key, value, revision }` |
| `setting_reset` | `{ type: 'setting_reset', key, value, revision }` |

前端 `startSettingsEventSync()` 订阅事件并更新 store 与缓存。

## 前端 store 行为（`frontend/src/stores/settingsStore.ts`）

- 初始状态：从 `localStorage["copilot:settings"]` 读取 `{ values, revision }` 缓存，合并默认值 `SETTING_DEFAULTS`；立即调用 `applyThemeToDocument` 应用主题。
- `loadSettings()`：调用 `get_settings`，合并默认值、写入缓存并应用主题；失败时记录 `error`（不覆盖本地缓存）。
- `updateSetting(key, value)`：先乐观更新本地状态/缓存/主题，调用 `update_setting`；失败回滚到原值并返回 `false`，成功返回 `true`。
- `resetSetting(key)`：乐观恢复默认值，调用 `reset_setting`，以服务端返回值为准。
- `applyThemeToDocument(values)`：设置 `<html>` 的 `data-visual-refresh`、`data-theme-source=github`、`data-color-mode`、`data-theme-tone`、`data-light-theme`、`data-dark-theme`、`data-theme`、`data-high-contrast`、`data-color-vision-profile`、`data-differentiate-without-color`、`data-reduced-motion`、`--app-zoom`、`--terminal-font-family`，并同步 `localStorage["copilot.first-paint-theme.v2"]` 供 `public/first-paint-theme.js` 首屏使用。
- 监听系统深色模式变化，当 `appearance.theme.mode === 'system'` 时重新解析主题。
- `useSetting<T>(key)`：基于 `useStore` 的订阅 hook，返回当前值或默认值。

## 主题变体

`resolveTheme({ palette, mode, highContrast, colorVisionProfile, prefersDark })`：

| palette | colorMode | default | high-contrast |
|---|---|---|---|
| GitHub | light | `light` | `light_high_contrast` |
| GitHub | dark | `dark` | `dark_high_contrast` |
| GitHub Dimmed | light | `light` | `light_high_contrast` |
| GitHub Dimmed | dark | `dark_dimmed` | `dark_dimmed_high_contrast` |

`mode: 'system'` 时按 `prefers-color-scheme` 解析实际 colorMode。

## 样式与 DOM 约定

- 全部使用原版 `frontend/src/styles/original/` 已导入的 CSS 类与原版 `data-settings-*` / `data-section-id` / `data-subsetting-id` 属性，不新增主题令牌。
- 开关沿用原版 button-group CSS 模块类名 `_track_corq5_1`、`_thumb_corq5_2`、`_onIndicator_corq5_22`、`_offIndicator_corq5_23`、`_stateLabel_corq5_24`（定义在 `styles/original/button-group-DiUIKMiU.css`），结构为 `button[role=switch][data-checked]` + `span[data-thumb][data-checked]`。
- 侧栏宽 `w-[240px]`、`border-r border-muted`；内容区 `data-settings-scroll` 使用 `overflow-y-auto px-5 pt-6 pb-10`；顶栏 `data-settings-topbar` 使用 `@container z-20 flex min-h-10 shrink-0 ... px-5 pt-2.5 pr-3`。
- 页面在 `/settings` 路由加载（`frontend/src/router/routes.tsx` 中由 redo-02 接入 `<Route path="settings" element={<SettingsPage />} />`）。
- 监听 `window` 自定义事件 `copilot:open-settings-tab`（detail 为 tab id），供 General 的 `Change theme` 切换到 `themes`。

## 当前限制

- 详见 [research/06-settings.md](../research/06-settings.md) 第 6 节：实验列表/模型供应商/账户/云项目/Managed settings 等未接入真实数据；存储位置使用 `prompt` 而非原生对话框；代理凭据明文存 SQLite；搜索仅过滤侧栏标签，未实现设置项搜索结果列表。
