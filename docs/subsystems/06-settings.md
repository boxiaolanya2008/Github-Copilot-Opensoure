# 06 — Settings 子系统

设置子系统提供原版风格的设置页（侧栏标签 + 右侧内容）、设置读写与本地缓存、主题应用到 DOM，以及后端设置持久化 RPC。

## 文件

| 文件 | 说明 |
|---|---|
| `shared/src/domain/settings.ts` | 设置键默认值 `SETTING_DEFAULTS`、类型 `SettingValue`/`SettingsMap`/`SettingsSnapshot`、值校验/类型转换 `coerceSettingValue`（`appearance.zoom` 范围 0.75–2）、敏感键判定 `isSensitiveSettingKey`、主题解析 `resolveTheme` + `THEME_PALETTES`、通知理由 `NOTIFICATION_REASONS`、时长选项 `TOAST_DURATION_OPTIONS`、标签元数据 `SETTINGS_TABS`（`group`: main / advanced / customize，顺序对齐原版 `W$`/`U$`，含项目自有 `github` 标签）、分区元数据 `SETTINGS_SECTION_META`（逐字对齐 `settingsSections`，含 `managed-policies-*`、`experimental-stream-deck-pairing`、`environments-*`、`exp-flags-inspector`、`agency-settings`、`developers` 子项等）、RPC 常量 `SETTINGS_RPC`/`PROXY_RPC` |
| `backend/src/commands/settings.ts` | `registerCommands(registry, { db, broadcast })`：`get_settings` / `update_setting` / `reset_setting` / `get_proxy_credential` / `save_proxy_credential` / `delete_proxy_credential`，SQLite `kv` 持久化，写入前校验/转换并按需拒绝敏感键，读取时过滤敏感/无效键 |
| `frontend/src/stores/settingsStore.ts` | 设置状态 store：`loadSettings`、`getSettingValue`/`getSetting`、`updateSetting`（先经 `coerceSettingValue` 校验）、`resetSetting`、`startSettingsEventSync`、`applyThemeToDocument`、`useSetting`、`useSettingsState` |
| `frontend/src/features/settings/SettingsRow.tsx` | 原版 `SettingsHeader` 与 `SettingsRow`（`data-settings-header` / `data-settings-row` / `data-subsetting-id`） |
| `frontend/src/features/settings/SettingsSection.tsx` | 原版 `SettingsSection`（`<section data-section-id>`） |
| `frontend/src/features/settings/SettingsControls.tsx` | `SettingsSwitch`（原版 `_track_corq5_1` / `_thumb_corq5_2` 开关结构）、`SettingsSegmentedControl`、`SettingsSelect`、`SettingsButton`、`SettingsTextInput`、`SettingsTextArea`、`SettingsSlider`、`InlineBanner` |
| `frontend/src/features/settings/SettingsIcons.tsx` | 标签与控件的内联 SVG 图标（`SettingsTabIcon` 映射） |
| `frontend/src/features/settings/SettingsSidebar.tsx` | 左侧设置导航：当前账户头像/名称按钮（点击切到 `account` 分区）、`Search settings…` 搜索框、`Skip to settings content`、标签列表（图标/文案/徽标）、按标签/关键字/分区标题过滤 |
| `frontend/src/features/settings/meta.ts` | `sectionMeta(id)`：从 `SETTINGS_SECTION_META` 取分区元数据 |
| `frontend/src/features/settings/views/GeneralSettingsView.tsx` | General：About 卡片（`version` 命令读取真实版本；Check for updates 重新查询版本并如实提示本构建无自动更新）、自动更新/渠道、存储位置、当前主题、启动（`general.launchAtLogin`）/托盘/关窗托盘、跳过删除确认、查找位置、声音、Streamer Mode、Getting started checklist（`general.onboardingChecklist`）、Wallpaper（`appearance.theme.image`） |
| `frontend/src/features/settings/views/GitHubSettingsView.tsx` | GitHub：OAuth client ID（`github.oauthClientId`）与 PAT 登录（`account_sign_in({ host, token })`，无 token 回显；成功后经 `list_accounts` 刷新账户并显示当前登录状态） |
| `frontend/src/features/settings/views/NotificationsSettingsView.tsx` | Notifications：9 个桌面通知 reason 开关 |
| `frontend/src/features/settings/views/ThemesSettingsView.tsx` | Themes：Mode、Palettes（GitHub / GitHub Dimmed 卡片）、High contrast、Terminal appearance（mode/font/WebGL） |
| `frontend/src/features/settings/views/AccessibilitySettingsView.tsx` | Accessibility：Display / Notifications / Announcements / Keyboard / Conversation transcript |
| `frontend/src/features/settings/views/SessionsSettingsView.tsx` | Sessions：默认模型、Manage sessions、Verbosity、CLI 会话、Default agent、Instructions、水印、Tool permissions、Agent assessment、Agent merge byline、Commit attribution、Memory、Remote access、Branch prefix、Worktree location、确认弹窗跳过、Session cleanup |
| `frontend/src/features/settings/views/NetworkSettingsView.tsx` | Network：Proxy sign-in（加载时 `get_proxy_credential` 读取摘要；保存/删除/编辑）、Network diagnostics（`getSocketStatus`/`onSocketStatus` 真实 WebSocket 状态） |
| `frontend/src/features/settings/views/ExperimentalSettingsView.tsx` | Experimental：直接渲染 feat-28 的 `ExperimentsSettings`（读取后端真实本地 flags：`flags_evaluate`/`flags_set`，FEATURE_FLAGS 分组/搜索/开关/重置默认/加载/错误/空态，section id `experimental-experiments`） |
| `frontend/src/features/settings/views/DevelopersSettingsView.tsx` | Debug tools：14 个调试开关（`developers.debug.*` 持久化，含 `azure-devops-extension`）+ 遥测开关（`telemetry.enabled`，默认 false，控制后端 `telemetry_track` 是否写入本地 records events）+ Copilot quota / Previews 标题 |
| `frontend/src/features/settings/views/OtherSettingsViews.tsx` | Computer Use；Model providers（直接渲染 feat-07 的 `ModelProvidersSettings`，其自带 Providers/Models 两个分区）；Cloud Projects；Voice dictation；Accounts（嵌入 `features/auth` 的 `AccountSettingsSection`，未加载时调用 `list_accounts`） |
| `frontend/src/features/settings/views/AdditionalSettingsViews.tsx` | Companion devices（Stream Deck pairing：`stream_deck_pairing` status/reveal/reset，失败如实显示不可用）；Managed settings（`managed-settings-account` + `managed-policies-*` 只读分区）；ExP & settings（`exp-flags-inspector`，基于 `featureFlagStore` 的 flags 与覆盖开关）；Environments（`environments-*` 分区）；Agency（`agency-settings`）；MCP servers / Plugins / Skills（渲染 `features/extensions` 的 `ExtensionsView`） |
| `frontend/src/pages/SettingsPage.tsx` | 设置弹窗：通过 `createPortal` 挂到 `document.body` 的 `data-settings-layer` + `data-settings-backdrop` + `data-settings-dialog-root` 壳层（`data-settings-content-root` / `data-settings-topbar` / `data-settings-scroll`）、标签内容路由、错误提示、关闭按钮、按需显示细滚动条（scoped `::-webkit-scrollbar`）、可滚动祖先感知的滚轮转发与键盘滚动、body 滚动锁、tab 记忆 |
| `frontend/src/features/settings/README.md` | 设置前端功能模块说明 |
| `docs/research/06-settings.md` | 原版 chunk 调研记录 |

## 共享协议（`@shared/domain/settings`）

### RPC 命令

| 命令 | 参数 | 返回 | 说明 |
|---|---|---|---|
| `get_settings`（`SETTINGS_RPC.getSettings`） | — | `SettingsSnapshot { values, settings, revision }`：默认值 + 已存覆盖值 | 同时兼容 redo-05 `appStore.normalizeSettingsResponse` 读取 `settings` 字段 |
| `update_setting`（`SETTINGS_RPC.updateSetting`） | `{ key: string, value: SettingValue }` | `{ key, value, revision }` | 写入 `kv["settings:values"]`，递增 `settings:revision`，广播 `setting_changed` |
| `reset_setting`（`SETTINGS_RPC.resetSetting`） | `{ key: string }` | `{ key, value: 默认值, revision }` | 从覆盖表删除键，广播 `setting_reset` |
| `get_proxy_credential`（`PROXY_RPC.get`） | — | `{ proxy, username, browser } \| null`（不含密码） | 读取已存代理摘要 |
| `save_proxy_credential`（`PROXY_RPC.save`） | `{ proxy, username, password, browser }` | `{ proxy, username, browser }`（不回传密码） | 存 `kv["settings:proxy_credential"]` |
| `delete_proxy_credential`（`PROXY_RPC.remove`） | — | `{ removed: true }` | 删除代理凭据 |

校验与类型转换（`coerceSettingValue`，前后端共用）：
- 键必须匹配 `^[A-Za-z][A-Za-z0-9._-]{0,199}$`（`invalid_setting_key`）；敏感键（匹配 `apiKey|token|secret|password|passwd|credential|authorization`，大小写不敏感）一律拒绝（`sensitive_setting_key`），设置中不存任何密钥；读取时即使 `kv["settings:values"]` 混入敏感键或非法值也会被丢弃。
- 已知默认值为 boolean 的键：接受 boolean 或 `'true'`/`'false'`；number 的键：接受 number 或数字字符串（`appearance.zoom` 限制 0.5–4，`notifications.sound.volume` 限制 0–1）；string 的键：仅接受 string，枚举键（主题、模式、渠道、verbosity、权限、reduceMotion 等）校验取值；`null` 默认值的可空键按 `appearance.theme.image`/`terminal.fontFamily`(string)、`terminal.webgl`(boolean)、`sessions.defaultAgent`(string)、`sessions.lifecycle.*`(number) 校验类型；`notifications.github.reasons` 仅保留合法 reason 并去重排序；`accessibility.announcements` 按 `ANNOUNCEMENT_KEYS` 归一化。
- 未知键（如 `developers.debug.*`、`onboarding.completed`）仅接受 string/number/boolean/null 原始值。失败返回 `invalid_setting_value`。
- 代理凭据要求三项非空（`invalid_proxy_credential`）。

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
- `applyThemeToDocument(values)`：设置 `<html>` 的 `data-visual-refresh`、`data-theme-source=github`、`data-color-mode`、`data-theme-tone`、当前 tone 的 `data-light-theme`/`data-dark-theme`（移除另一侧，对齐原版 `firstPaintTheme.a`）、`data-high-contrast`、`data-color-vision-profile`、`data-differentiate-without-color`（仅 `on` 时）、`data-show-underlines`、`data-motion-preference`（`system`/`always`/`never`，对齐原版 `motionPreference`）、`--zoom-level`（对齐原版 `useZoom`，供窗口与缩放使用）、`--terminal-font-family`，并同步 `localStorage["copilot.first-paint-theme.v2"]`。
- `first-paint-theme.v2` 写入原版 schema：`{ themeName, mode, backgrounds: { light, dark }, appearance: { source: 'github', variants: { light, dark }, colorVisionProfile } }`，`variants` 符合原版校验正则，`appStore.readFirstPaintTheme()` 可重新读取。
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

## 弹窗化与路由叠层（`frontend/src/router/routes.tsx`）

- 设置不再是整页路由：`AppRoutes` 在 `location.pathname === '/settings'` 时把 `<Routes>` 的 `location` 指向打开设置前的 `backgroundLocation`（组件内 `useRef` 持续记录最近一个非 `/settings` 的 location），使底层页面保持挂载和状态，同时在 `<Routes>` 之后渲染 `<SettingsPage backgroundLocation={backgroundLocation} />`。
- 直接访问 `/settings` 时没有历史背景 location，`<Routes>` 使用 `DEFAULT_BACKGROUND_LOCATION`（`/`，即 HomePage）作为底层页面。
- 打开方式：`SidebarFooter` 设置齿轮、命令面板 `Open settings`、快捷键 `Ctrl+,`、首页/引导页链接仍统一 `navigate('/settings')`；`/settings` 不再在 `<Routes>` 中单独注册。
- 关闭方式：X 按钮、`Escape`、点击遮罩均调用 `close()`。若 `history.state.idx > 0`（应用内压栈打开）则 `navigate(-1)` 回到打开前路径；直接访问 `/settings`（`idx` 为 0 或缺失）时 `navigate(backgroundLocation 路径或 '/', { replace: true })`。
- 打开期间根元素设置 `data-settings-modal-open` 属性并把 `html`/`body` 的 `style.overflow` 设为 `hidden`，卸载时恢复原值；同时记住打开前的 `document.activeElement` 并在关闭时恢复焦点。
- 监听 `window` 自定义事件 `copilot:open-settings-tab`（detail 为 tab id），供 General 的 `Change theme` 切换到 `themes`；当前分区 id 持久化到 `localStorage["copilot:settings:active-tab"]`（无效值回退 `general`）。

## 滚轮与键盘滚动（`frontend/src/pages/SettingsPage.tsx`）

- 弹窗通过 `createPortal(..., document.body)` 渲染在 `#root` 之外，避免被 `AppShell` 中 `main.z-0` 的层叠上下文压到侧栏之下；最外层 `data-settings-layer` 为 `fixed inset-0 z-dialog flex items-center justify-center p-4`，遮罩 `data-settings-backdrop` 为 `absolute inset-0 bg-[var(--background-color-overlay-backdrop)]`，弹窗 `data-settings-dialog-root` 为 `role="dialog" aria-modal="true"`、`relative`、内联 `height: min(760px, calc(100vh - 4rem))`、`!w-[min(920px,calc(100vw-4rem))]`、`rounded-large border border-overlay surface-overlay shadow-floating-medium`。
- 右列滚动容器为 `data-settings-scroll`（`overflow-y-auto`）；内部自带滚动区的视图（如 MCP/Plugins/Skills 复用的 `ExtensionsView`，根节点 `overflow-hidden` 且内部另有 `overflow-y-auto` 列表）会在弹窗内形成嵌套滚动区。`scrollRef` 仍保存外层 section 引用。
- 滚轮：layer 上注册 `wheel` 原生监听（`passive: false`）。事件目标向上找到首个可纵向滚动祖先（`overflow-y` 为 `auto`/`scroll` 且 `scrollHeight > clientHeight`，边界为 layer）时直接放行原生滚动，左列 `nav ul`（`min-h-0 flex-1 overflow-y-auto overscroll-contain`）与嵌套列表各自滚动；找不到时回退到外层 section（或其中的首个可滚动后代，如 Skills/MCP/Plugins 列表），`preventDefault()` 并把 `deltaY`（按 `deltaMode` 折算像素/行/页）累加到该容器 `scrollTop`，使顶栏、内边距、遮罩等非滚动区域上的滚轮也能驱动当前内容滚动。
- 键盘：window `keydown` 监听处理 `Escape`（关闭）以及非输入控件上的 `ArrowDown`/`ArrowUp`（±40px）、`PageDown`/`PageUp`（±0.85 视口高，最小 80px）、`Home`/`End`（顶部/底部）；目标容器同样先取事件目标的可滚动祖先，再回退到外层 section 或其中的可滚动后代，`preventDefault()` 防止焦点滚动干扰；`input`/`textarea`/`select`/`contenteditable` 内不劫持按键。
- 滚动条：原版全局 `html:not([data-platform=macos]) :where(*)::-webkit-scrollbar*` 会给所有滚动区渲染 8px 常驻轨道。弹窗内通过 `<style>` 注入 `data-settings-layer` 作用域规则（更高优先级）覆盖：`data-settings-scroll` 及其后代与左列 `nav ul` 轨道透明、滑块默认透明（`border: 2px solid transparent` + `background-clip: content-box`，视觉约 4px 细条），仅在容器悬停或 `data-scrolling`（layer 捕获阶段监听 `scroll`，写入并在 700ms 空闲后移除）时显示 `--app-scrollbar-thumb-color`，悬停滑块用 `--app-scrollbar-thumb-hover-color`；非 Chromium 内核通过 `@supports not selector(::-webkit-scrollbar)` 回退为 `scrollbar-width: thin`。
- 切换标签时把 `scrollRef.current.scrollTop` 重置为 `0`。
- 弹窗高度沿用原版 `min(760px, calc(100vh - 4rem))`，外层 `p-4` 保证小视口时随视口收缩，内容区不撑破弹窗。

## 样式与 DOM 约定

- 全部使用原版 `frontend/src/styles/original/` 已导入的 CSS 类与原版 `data-settings-*` / `data-section-id` / `data-subsetting-id` 属性，不新增主题令牌。
- 开关沿用原版 button-group CSS 模块类名 `_track_corq5_1`、`_thumb_corq5_2`、`_onIndicator_corq5_22`、`_offIndicator_corq5_23`、`_stateLabel_corq5_24`（定义在 `styles/original/button-group-DiUIKMiU.css`），结构为 `button[role=switch][data-checked]` + `span[data-thumb][data-checked]`。
- 侧栏宽 `w-[240px]`、`border-r border-muted`；内容区 `data-settings-scroll` 使用 `overflow-y-auto px-5 pt-6 pb-10`；顶栏 `data-settings-topbar` 使用 `@container z-20 flex min-h-10 shrink-0 ... px-5 pt-2.5 pr-3`。
- 遮罩使用原版可用的 `bg-[var(--background-color-overlay-backdrop)]`（`bg-primary-backdrop` 在原始 CSS 中不存在）；弹窗阴影使用原版存在的 `shadow-floating-medium`（`shadow-medium` 未在原版 CSS 中生成工具类）。
- 侧栏顶部账户按钮按原版结构：`mx-3 mb-2 flex h-11 items-center gap-2.5 rounded-medium px-2 py-2 hover:bg-control-transparent-hover`，头像 28px、名称 `text-body-small font-medium`，点击切到 `account` 分区；用户信息来自 `useSidebarData()`（`list_accounts`）。

## 验证

- 后端 settings 命令冒烟（临时内存 SQLite，`registerCommands` + `registry.dispatch`，33 项断言全部通过）：默认值与 revision、number/string 强转、reasons 去重排序、announcements 归一化、`github.oauthClientId` 与未知 boolean 键、可空键 null、敏感键拒绝（`sensitive_setting_key`）、非法键/布尔/范围/枚举/可空类型（`invalid_setting_key`/`invalid_setting_value`）、reset 恢复默认、被污染 kv 中的敏感键读取时剔除、广播 `setting_changed`/`setting_reset`、代理凭据保存/读取/删除与密码不回传。
- `npx tsc --noEmit -p shared|backend|frontend`：本子系统文件 0 错（其他成员并行改动产生的错误除外）。
- `npx tsc --noEmit -p frontend`：0 错（历史记录，见 fix-settings）。
- 无头 Edge（CDP，1600×1000）自动化 20/20 通过：直接访问 `/settings` 弹出 920×760 居中弹窗（portal 到 body、`z-dialog`=50、固定层）、遮罩半透明、滚动容器 `overflow-y: auto`（scrollHeight 1845 / clientHeight 718）、html/body 滚动锁定、底层页面仍渲染、左列账户头显示 `The Octocat`；滚轮位于左列/右列/遮罩均可滚动内容（scrollTop 分别为 320/300/260）；`PageDown` 610px、`ArrowDown` 40px、`ArrowUp` 归零；切到 Themes 后滚动归零并写入 `copilot:settings:active-tab=themes`；`copilot:open-settings-tab` 可切回 General；`Escape` 从直接访问 `/settings` 关闭到 `/` 并恢复 body overflow；`/chats` 点击 `data-command="app.settings.open"` 齿轮打开弹窗且底层 chats 内容保留，点击遮罩与 X 按钮均关闭并回到 `/chats`。
- 本地临时验证截图（未入库）：`over-chats.png`（弹窗叠在 `/chats` 之上）与 `scrolled.png`（滚轮滚动后）。
- 初验时 `App-qt0aIhk0.part1.css`/`part8.css` 拆分边界花括号不平衡导致 Vite `Unclosed block`，采用仓外拼接 CSS 的临时 harness 跑通；待 css 成员修复后已在真实前端 dev server（`node scripts/dev.mjs` + 后端 7801，Vite 5174）上复跑同一套 CDP 检查，20/20 通过。
- T10（2026-12-29）：补齐缺失标签/分区/视图与主题属性修正后，`npx tsc --noEmit -p shared/tsconfig.json`、`backend/tsconfig.json`、`frontend/tsconfig.json` 均 0 错误；未重跑无头浏览器自动化。
- R2-02（2026-12-29，Vite 5174 + 无头 Edge CDP 真实滚轮/键盘事件）：General 滚轮滚动外层 `data-settings-scroll`（300px）；左列 `nav ul` 滚轮滚动自身（scrollTop 0→65，外层保持 0）；Skills 页滚轮位于内容区、顶部 header、section 左侧内边距时均滚动内部 `ExtensionsView` 列表（scrollTop 0→300）；`PageDown` 在外层 section 聚焦时滚动内部列表（0→519），在左列按钮聚焦时滚动左列列表；滚动时目标元素带 `data-scrolling` 并在 700ms 后移除。`npx tsc --noEmit -p frontend/tsconfig.json` 0 错。

## 当前限制

- 实验列表为空（构建未注册实验项）；云项目（connection/autonomy/inbox/environments/connectors）分区仅展示原版标题，无实际云项目后端；存储位置使用 `prompt` 输入而非原生目录对话框；代理凭据以明文存于本地 SQLite（密码不回传，仅 `get_proxy_credential` 返回摘要）；搜索仅过滤侧栏标签，未实现设置项结果列表。
- 桌面系统能力（开机启动、系统托盘、更新检查）在 Web 运行方式下仅作为持久化偏好保存，不操作系统级设置；About 卡片对更新检查如实提示不可用。
- Companion devices 的后端 `stream_deck_pairing` 命令未注册，界面如实显示 `Pairing status unavailable.` 与操作失败；Managed settings 仅展示只读分区标题与连接账户提示，未接入组织策略数据；Environments 仅展示 `environments-*` 分区标题，无远程主机后端；Agency 仅展示 `agency-settings` 分区标题；MCP servers / Plugins / Skills 三个 Customize 标签复用 `ExtensionsView`（未按类型过滤）。
- Recent model history 的 Reset 在无历史存储时保持禁用并显示 `There is no recent model history to reset.`；未接入原版模型选择器历史。
- 原版按 feature flag / 平台门控的标签（如 `managed-settings`、`exp-flags`、`agency`、`environments`、`companion-devices`）在重建项目中默认全部可见，未实现门控隐藏；`github` 标签为项目自有的 PAT/设备流登录入口（原版无此标签）。
