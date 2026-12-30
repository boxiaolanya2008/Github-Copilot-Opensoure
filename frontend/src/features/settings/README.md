# features/settings

设置弹窗的左列导航、控件与各分区视图；弹窗壳层在 `frontend/src/pages/SettingsPage.tsx`，路由叠层在 `frontend/src/router/routes.tsx`。

## 文件

| 文件 | 说明 |
|---|---|
| `SettingsSidebar.tsx` | 左列导航：账户头像/名称按钮（切到 `account`）、`Search settings…` 搜索框、`Skip to settings content`、按 `group`（main / advanced / customize）分组的标签列表与过滤；标签列表为独立可滚动区（`min-h-0 flex-1 overflow-y-auto overscroll-contain`，`data-settings-nav-scroll`），滚轮/PageDown 优先滚动自身 |
| `SettingsControls.tsx` | 原版风格控件：开关、分段控制、下拉、按钮、文本输入/文本域、滑块、行内提示条 |
| `SettingsRow.tsx` | `SettingsHeader` 与 `SettingsRow`（`data-settings-header` / `data-settings-row` / `data-subsetting-id`） |
| `SettingsSection.tsx` | `SettingsSection`（`<section data-section-id>`） |
| `SettingsIcons.tsx` | 标签与控件内联 SVG 图标（`SettingsTabIcon` 映射） |
| `meta.ts` | `sectionMeta(id)`：读取 `SETTINGS_SECTION_META` |
| `views/GeneralSettingsView.tsx` | General：About（`version` 命令显示真实版本；Check for updates 如实提示本构建无自动更新）、更新渠道、存储位置、主题、托盘/启动、确认弹窗跳过、声音、Recent model history（无历史时 Reset 禁用）、Streamer Mode、Getting started、Wallpaper（`appearance.theme.image`） |
| `views/NotificationsSettingsView.tsx` | Notifications：9 个桌面通知 reason（`notifications.github.reasons`） |
| `views/SessionsSettingsView.tsx` | Sessions：默认模型、Verbosity、CLI 会话、工具权限、Agent merge、Memory、生命周期等，全部写入设置 |
| `views/ThemesSettingsView.tsx` | Themes：Mode、Palettes、High contrast、Terminal appearance |
| `views/AccessibilitySettingsView.tsx` | Accessibility：Display / Notifications / Announcements / Keyboard / Transcript |
| `views/NetworkSettingsView.tsx` | Network：Proxy sign-in（`get_proxy_credential` 读取已存摘要，保存/删除不回传密码）与 Network diagnostics（WebSocket 真实连接状态） |
| `views/ExperimentalSettingsView.tsx` | Experimental：渲染 `features/experiments` 的 `ExperimentsSettings`（真实本地 feature flags：搜索/分组/开关/重置） |
| `views/DevelopersSettingsView.tsx` | Debug tools：14 个调试开关（`developers.debug.*` 持久化，含 Azure DevOps integration）、`telemetry.enabled` 遥测开关（默认关闭）、Copilot quota / Previews 标题 |
| `views/OtherSettingsViews.tsx` | Computer Use；Model providers（直接渲染 `features/modelProviders` 导出的 `ModelProvidersSettings`，含 Providers/Models 两个分区）；Cloud Projects；Voice dictation；Accounts（嵌入 `features/auth` 的 `AccountSettingsSection`，未加载时调用 `list_accounts`） |
| `views/AdditionalSettingsViews.tsx` | Companion devices（Stream Deck pairing，调用 `stream_deck_pairing` 的 status/reveal/reset，不可用时如实显示 `Pairing status unavailable.`）；Managed settings（`managed-settings-account` + `managed-policies-*` 只读分区）；ExP & settings（`exp-flags-inspector`，基于 `featureFlagStore` 的真实 flags 与临时覆盖）；Environments（`environments-*` 分区）；Agency（`agency-settings`）；MCP servers / Plugins / Skills（直接渲染 `features/extensions` 的 `ExtensionsView`） |
| `views/GitHubSettingsView.tsx` | GitHub：OAuth client ID（`github.oauthClientId`）与 PAT 登录（`account_sign_in({ host, token })`，成功后刷新账户列表；token 只提交给后端不写入设置）；`oauth-custom-override` 自定义 GitHub OAuth App 表单默认展开、无折叠开关（普通 `h3` 标题 + 说明文字 + 边框卡片内表单），保留保存/清除 override 与状态提示；间距链为 section 说明 → `mt-5`(20px) → 状态卡 → `gap-3`(12px) → 自定义标题/说明 → `mt-3`(12px) → 表单卡片 |

## 约定

- 文案与类名保持原版英文与 `styles/original/` 中已有工具类，不新增主题令牌。
- 分区元数据与默认值来自 `@shared/domain/settings`；读写与事件同步走 `@/stores/settingsStore`。
- 敏感键（含 `apiKey`/`token`/`secret`/`password`/`credential`/`authorization`）不得写入设置：共享层 `coerceSettingValue` 拒绝，后端返回 `sensitive_setting_key`；API key 由 Model providers 的专用命令管理，GitHub token 由账户命令管理。
- 页面不保留任何演示/模拟数据；无数据时显示真实空态或配置引导。
- 弹窗滚动：滚轮与键盘按事件目标的可滚动祖先分发（左列列表、右列内容、Skills/MCP/Plugins 的嵌套列表各自滚动），非滚动区域回退到当前内容滚动容器；滚动条在弹窗作用域内为按需显示的 4px 细滑块（悬停或滚动时出现，静止透明），不沿用全局常驻轨道。
- 侧栏行节奏：每个标签按钮统一 `flex h-8 w-full items-center gap-2 rounded-medium px-2 text-left text-body-ui transition-colors`，图标槽固定 `flex size-4 shrink-0 items-center justify-center` 并渲染 `<Icon size={16} />`，标签 `min-w-0 flex-1 truncate`；列表 `space-y-0.5`，分组间距 `mt-2 first:mt-0`。
- 图标统一 16×16 网格：`createIcon` 固定 `viewBox="0 0 16 16"`、`strokeWidth={1.4}`、`className="block shrink-0"`，`SettingsTabIcon` 覆盖全部 `SETTINGS_TABS`，tab 图标 path 坐标归一化到 1–15（最长边 13）。
- 详细契约、弹窗/滚轮实现与验证记录见 `docs/subsystems/06-settings.md`；侧栏图标与行节奏见 `docs/subsystems/94-settings-sidebar.md`。
