# features/settings

设置弹窗的左列导航、控件与各分区视图；弹窗壳层在 `frontend/src/pages/SettingsPage.tsx`，路由叠层在 `frontend/src/router/routes.tsx`。

## 文件

| 文件 | 说明 |
|---|---|
| `SettingsSidebar.tsx` | 左列导航：账户头像/名称按钮（切到 `account`）、`Search settings…` 搜索框、`Skip to settings content`、标签列表与过滤 |
| `SettingsControls.tsx` | 原版风格控件：开关、分段控制、下拉、按钮、文本输入/文本域、滑块、行内提示条 |
| `SettingsRow.tsx` | `SettingsHeader` 与 `SettingsRow`（`data-settings-header` / `data-settings-row` / `data-subsetting-id`） |
| `SettingsSection.tsx` | `SettingsSection`（`<section data-section-id>`） |
| `SettingsIcons.tsx` | 标签与控件内联 SVG 图标（`SettingsTabIcon` 映射） |
| `meta.ts` | `sectionMeta(id)`：读取 `SETTINGS_SECTION_META` |
| `views/GeneralSettingsView.tsx` | General：About、更新、存储位置、主题、启动/托盘、确认框跳过、声音、Streamer Mode、Getting started、Wallpaper |
| `views/NotificationsSettingsView.tsx` | Notifications：9 个桌面通知 reason |
| `views/SessionsSettingsView.tsx` | Sessions：默认模型、Verbosity、CLI 会话、工具权限、Agent merge、Memory、生命周期等 |
| `views/ThemesSettingsView.tsx` | Themes：Mode、Palettes、High contrast、Terminal appearance |
| `views/AccessibilitySettingsView.tsx` | Accessibility：Display / Notifications / Announcements / Keyboard / Transcript |
| `views/NetworkSettingsView.tsx` | Network：Proxy sign-in 与 diagnostics 说明 |
| `views/ExperimentalSettingsView.tsx` | Experimental：实验筛选与空态 |
| `views/DevelopersSettingsView.tsx` | Debug tools：调试开关、Copilot quota / Previews 标题 |
| `views/OtherSettingsViews.tsx` | Computer Use、Model providers、Cloud Projects、Voice dictation、Accounts |

## 约定

- 文案与类名保持原版英文与 `styles/original/` 中已有工具类，不新增主题令牌。
- 分区元数据与默认值来自 `@shared/domain/settings`；读写与事件同步走 `@/stores/settingsStore`。
- 详细契约、弹窗/滚轮实现与验证记录见 `docs/subsystems/06-settings.md`。
