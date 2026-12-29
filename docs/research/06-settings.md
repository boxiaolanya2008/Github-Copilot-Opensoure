# 06 — 设置与偏好（Settings）调研

来源：`github-app-no-soure/files/github-exe-extracted/assets/` 中与设置相关的 chunk。

| 源 chunk | 角色 |
|---|---|
| `App-CadoFbyw.js`（`Y0` / `M0` / `I1` / `t0` / `t$` 区段） | 设置弹窗壳层（`data-settings-dialog-root`）、顶栏（`data-settings-topbar`）、左侧导航（`Search settings…`、`Settings` 标签列表）、内容滚动区（`data-settings-scroll`）、General 设置视图 `t$`、About 卡片 `TQ`、更新状态 `CQ`/`wQ` |
| `settingsSections-BTvW3YLw.js` | 全部设置分区元数据：`id` / `title` / `description` / `keywords` / `gate` / `subsettings`，以及设置搜索权重 `T1`、分区映射 `$`、门控判定 `PS`/`z$` |
| `SettingsRow-BsoItE4M.js` | `SettingsHeader`（h2，`data-settings-header`）与 `SettingsRow`（h3，`data-settings-row` / `data-subsetting-id`），布局类 `flex flex-col gap-2 @md:flex-row @md:justify-between @md:gap-4` |
| `SettingsSection-Dag_ZP8J.js` | `SettingsSection`：`<section data-section-id=...>` + 可选 `SettingsRow` 头部；门控不通过返回 `null` |
| `settingsCommit-B6o8NL34.js` | 设置写入队列与确认/回滚语义（`delivered` / `unconfirmed` / `reverted`，Unconfirmed 5s 超时，`global-instructions` 写入者 ID） |
| `subscribeSetting-BsmnTLg5.js` | 将持久化 store 中某个 setting 字段变化桥接到回调 |
| `useStoredString-kDEBbC4u.js`、`useControlled-Di_0QJ79.js` | 受控/非受控输入与存储字符串读取 hook |
| `a11ySettingsStore-DzNyYItr.js`、`memorySettingsStore-CgPuccTx.js`、`branchPrefixSettingsStore-BHvFMn3j.js`、`pluginUpdateSettingsStore-CljMEduc.js`、`agentMergeSettingsStore-C5PlQlYK.js` | 各领域设置 store：`accessibility.*`、`memoryEnabled`、`branchPrefixTemplate`、`autoUpdateEnabled`、`sessions.agentMerge.*` |
| `NotificationsSettingsView-BmEJbpnV.js` | 桌面通知 9 种 reason 列表与文案 |
| `AppearanceSettingsView-BxoGD32M.js` | 主题模式、调色板（GitHub / GitHub Dimmed）、终端外观与字体、WebGL、Linux 图形兼容模式、主题预览 |
| `AccessibilitySettingsView-CiGqYv44.js`、`AccessibilityPreferenceRows-CQR6G3KA.js` | Zoom、Reduce motion、High contrast、Color filters、Pointer on hover、Underlines、Differentiate without color、提示时长、屏幕阅读器播报项、键盘快捷键、会话转录稳定 |
| `SessionsSettingsView-CXUZDQcI.js` | 默认模型/代理、Verbosity、CLI 会话、工具权限（Ask every time / Assisted / Approve all）、Agent merge、确认弹窗跳过、Session cleanup |
| `NetworkSettingsView-BAj3hZVe.js` | Proxy sign-in（proxy/username/password、Use this proxy for the built-in browser）、Diagnostics |
| `ExperimentalSettingsView-CxmQoCzG.js`、`ExpFlagsSettings-BgS49i_W.js`、`DevelopersSettingsView-CZ-7NERX.js` | 实验列表与筛选器、ExP 覆盖、Debug tools / Copilot quota / Previews |
| `ComputerUseSettingsView-BWXbWKnu.js`、`ModelProvidersSettingsView-DLdCJG2h.js`、`CloudProjectsSettingsView-DKIUWqBb.js`、`VoiceModeSettingsView-BEJDcmUZ.js`、`AccountSettingsView-p_AG01Iw.js`、`ManagedSettingsView-CBPblPp9.js`、`EnvironmentsSettingsView-BPIWd1dE.js`、`CompanionDevicesSettingsView-9M1hNb-I.js`、`AgencySettingsView-n2DIGXOo.js`、`RepositorySettingsView--k1OdMnb.js`、`ProjectSettingsView-BmYKU-eN.js`、`CloudProjectSettingsView-D7n4OHC_.js` | 其余设置分区（元数据见 `settingsSections`） |
| `store-BUnuLOjE.js` | 设置默认值与 schema：`accessibility.*`、`appearance.*`、`confirmations.*`、`conversation.*`、`updates.*`、`workspace.*`、`window.*`、`privacy.*`、`notifications.*`、`sessions.*`、`terminal.*` |

## 1. 设置弹窗壳层结构（原版 DOM / className）

原版设置是居中弹窗（`bw` 对话框，`!w-[min(920px,calc(100vw-4rem))]`，高度 `min(760px, calc(100vh - 顶部偏移 - 4rem))`）：

```jsx
<div data-settings-dialog-root aria-label="Settings">
  <div data-settings-content-root className="relative flex h-full min-h-0">
    <nav className="flex w-[240px] shrink-0 flex-col border-r border-muted pt-3 select-none">
      {/* 可选：当前账户按钮 mx-3 mb-2 h-11 ... rounded-medium hover:bg-control-transparent-hover */}
      <div className="px-3 pb-3">
        <div className="relative">
          <span aria-hidden="true" className="pointer-events-none absolute left-2 top-1/2 z-10 flex size-5 -translate-y-1/2 items-center justify-center text-muted">
            <SearchIcon size={16} />
          </span>
          <input placeholder="Search settings…" aria-label="Search settings" role="searchbox" className="... !pl-[34px]" />
          <button aria-label="Clear search">×</button>
        </div>
      </div>
      <button className="sr-only !absolute focus-visible:not-sr-only ...">Skip to settings content</button>
      <ul role="listbox" aria-label="Settings">
        <li><button role="option" aria-selected aria-current="true" className="flex w-full items-center gap-2 rounded-medium ...">
          <span className="text-default"><TabIcon size={16} /></span>
          <span>{label}</span>
          {badge && <span>Preview / Dev / Staff</span>}
        </button></li>
      </ul>
    </nav>
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <div data-settings-topbar className="@container z-20 flex min-h-10 shrink-0 touch-none items-center justify-between gap-2 pt-2.5 px-5 pr-3">
        <h1 tabIndex={-1} className="text-body-medium font-semibold text-default">{tabTitle}</h1>
        {/* 顶栏右侧：关闭按钮等 */}
      </div>
      <div className="relative flex-1 overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-[linear-gradient(to_bottom,var(--background-color-overlay),transparent)]" />
        <section data-settings-scroll tabIndex={-1} className="h-full @container overflow-y-auto px-5 pt-6 pb-10 outline-none focus:!-outline-offset-2">
          {activeTabView}
        </section>
      </div>
    </div>
  </div>
</div>
```

## 2. 左侧标签（原版 `H$`，顺序、文案、徽标、门控）

| tab | label | badge | 说明 |
|---|---|---|---|
| `general` | General | | keywords `general preferences` |
| `notifications` | Notifications | | gate `github_unread` |
| `sessions` | Sessions | | |
| `computer-use` | Computer Use | `Preview` | |
| `network` | Network | | gate `platform: tauri` |
| `companion-devices` | Companion devices | | gate `logitech_integration` |
| `themes` | Themes（macOS 部分平台为 `Themes and graphics`） | | |
| `model-providers` | Model providers | | |
| `accessibility` | Accessibility | | |
| `cloud-projects` | Cloud Projects | `Preview` | gate `takeoff` |
| `voice` | Voice dictation | | |
| `account` | Accounts | | |
| `managed-settings` | Managed settings | | gate `managed_settings_ui` |
| `experimental` | Experimental | | |
| `exp-flags` | ExP & settings | `Dev` | gate `expInspector` |
| `agency` | Agency | `Staff` | gate `staff` |
| `environments` | Environments | | gate `LS` |
| `developers` | Debug tools | `Dev` | gate `dev` |

侧栏分组顺序（`W$`）：第一组 `general, notifications, account, managed-settings, sessions, themes, accessibility, voice, computer-use, network, companion-devices, model-providers, cloud-projects`；第二组 `experimental, exp-flags, environments, agency, developers`。中间以 `mt-4`（`mt-2` 分隔）区分。

`Customize` 区（`U$`）：`mcp-servers`（MCP servers）、`plugins`（Plugins）、`skills`（Skills）。

## 3. 分区元数据（`SETTINGS_SECTION_META` 的原文摘录）

### General（`M`）
| id | title | description |
|---|---|---|
| `general-about` | About | — |
| `general-auto-update` | Automatically check for updates | Check for new versions in the background. When off, you can still check manually at any time. |
| `channel`（子项） | Update channel | Choose stable releases or opt into prerelease builds. |
| `general-workspace-location` | Storage location | Where repositories are stored. |
| `general-theme` | Current theme | Customize the app's color palette. |
| `general-launch-at-login` | Start on system start | — |
| `general-tray-menu` | Show in system tray / Show in menu bar | — |
| `close-to-tray`（子项） | Keep running when window is closed | When you close the window, keep GitHub Copilot running in the system tray instead of quitting. Sessions keep running in the background. |
| `general-delete-chat-confirmation` | Delete chats without confirmation | Skip the confirmation dialog when deleting chats. |
| `general-delete-view-confirmation` | Delete My work views without confirmation | Skip the confirmation dialog when deleting My work views. |
| `general-delete-markdown-comment-confirmation` | Delete Markdown comments without confirmation | Skip the confirmation dialog when deleting Markdown comments and their replies. |
| `general-find-in-workspace-position` | Find in workspace position | Position of the find-in-workspace dialog when active. |
| `general-notification-sound` | Enable sound | Play sounds when a session needs attention and when you dictate. |
| `session-complete-sound` / `needs-input-sound` / `volume` | Session complete sound / Needs input sound / Volume | 见 `shared/src/domain/settings.ts` |
| `general-streamer-mode` | Streamer Mode | …Changes require an app restart. |
| `general-onboarding-checklist` | Getting started checklist | Show the getting started checklist on the home screen. |
| `general-home-background` | Wallpaper | Choose a local wallpaper for Home. A matching theme is applied on this device. |

General 视图额外原文：`Change location…`、`Reset to default location`、`Choose storage location`、`Change theme`、`Themes and graphics`、`Reset`、`Recent model history`、`There is no recent model history to reset.`、`Recent model history reset.`、`Copied!`、`Copy path`、`Reset to default zoom`。

### Notifications（`P` + `NotificationsSettingsView`）
`notifications-desktop`：**Desktop notifications** — Choose which GitHub notifications show a desktop notification。9 个 reason 逐字来自 chunk：

| reason | subSettingId | label | description |
|---|---|---|---|
| `assign` | `assign` | Assignments | Issues and pull requests assigned to you. |
| `mention` | `mention` | Mentions | Issues and pull requests where you are mentioned. |
| `review_requested` | `review-requested` | Review requests | Pull requests where your review is requested. |
| `author` | `author` | Authored items | Activity on issues and pull requests you created. |
| `comment` | `comment` | Comments | Activity on issues and pull requests you commented on. |
| `manual` | `manual` | Subscribed | Activity on issues and pull requests you subscribed to. |
| `state_change` | `state-change` | State changes | Issues and pull requests whose state changed. |
| `subscribed` | `subscribed` | Watched repositories | Activity on issues and pull requests in repositories you watch. |
| `team_mention` | `team-mention` | Team mentions | Issues and pull requests where your team is mentioned. |

权限提示原文：`Desktop notifications are blocked. Allow notifications for GitHub in your system notification settings.` / `Desktop notification permission has not been granted yet. Respond to the system permission prompt to enable notifications.`

### Themes / Appearance（`pe` + `AppearanceSettingsView`）
| id | title | description |
|---|---|---|
| `themes-palette` | Palettes | Choose your colors. |
| `themes-mode` | Mode | Light or dark appearance. |
| `themes-terminal` | Terminal appearance | Customize the terminal's mode independently from the app. |
| `mode`（子项） | Terminal appearance | Choose terminal appearance: System, Light, or Dark. |
| `font`（子项） | Terminal font | Set the font used for embedded terminals. |
| `webgl`（子项 `L`） | Terminal WebGL rendering | Use your graphics card to draw embedded terminals. Turn it off if you see display problems. Changes apply immediately. |
| `themes-graphics-compatibility` | Graphics mode | Choose how the app draws its window…（Linux） |

调色板：`GitHub`、`GitHub Dimmed`；变体映射 `qe`：
- `GitHub`：light default `light` / HC `light_high_contrast`；dark default `dark` / HC `dark_high_contrast`
- `GitHub Dimmed`：dark default `dark_dimmed` / HC `dark_dimmed_high_contrast`
图形模式选项：`default`（Shared memory）、`gpu`（GPU buffer sharing）、`compatibility`（Compatibility）。
Color vision profile（`$u`）：`none`（No adjustment）、`protanopia`（Red color blind）、`deuteranopia`（Green color blind）、`tritanopia`（Blue-yellow color blind）。

### Accessibility（`z` + `AccessibilityPreferenceRows`）
- `accessibility-display`：**Display** — Adjust zoom, contrast, cursor behavior, color distinctions, and motion.
  - `zoom`：**Zoom** — Scale the whole interface for larger text and controls.（按钮显示 `Zoom, NN%`，带 `Reset to default zoom`）
  - `reduce-motion`：**Reduce motion** — System follows your operating system. Always disables app animations and transitions. Never ignores the system reduced-motion preference.（System / Always / Never）
  - `high-contrast`、`color-filters`、`show-pointer-on-hover`、`show-underlines`、`differentiate-without-color`
- `accessibility-notifications`：**Notifications** — Control which notifications appear and how long they are displayed.
  - `error-duration`、`announcement-duration`、`navigation-hint`
- `accessibility-announcements`：**Announcements** — Control what content is announced by a screen reader.
  - `interaction-hints` + 10 个 `accessibility.announcements` 布尔项
- `accessibility-keyboard-shortcuts-toggle`：**Keyboard** — Control whether the app responds to keyboard shortcuts.（`Use keyboard shortcuts`、`Cycle agent modes with Shift + Tab`）
- `accessibility-keyboard`：**Keyboard shortcuts** — View and remap shortcuts for every command.
- `accessibility-conversation-transcript`：**Conversation transcript** — Adjust how conversation content behaves with screen readers.
  - `screen-reader-transcript-mode`：**Stabilize transcript for screen readers** — Turn this on if your screen reader jumps to new content while a response streams. It keeps earlier messages stable and can use more memory in long conversations.

时长选项（`Me`）：`5 seconds` / `10 seconds` / `30 seconds` / `1 minute` / `5 minutes` / `10 minutes` / `30 minutes` / `Indefinite`（值 5000…1800000, 0）。默认错误 10000ms、播报 5000ms。

### Sessions（`F` + `SessionsSettingsView`）
关键原文：
- `sessions-default-model`：**Default model for new sessions**，选项 `Latest used` / `Preferred model`
- `sessions-verbosity`：**Verbosity**，选项 `Minimal`（Collapse completed turn details behind a summary panel）/ `Balanced`（Group consecutive tool calls into a single panel）/ `Detailed`（Show every tool call and intermediate message）
- `sessions-cli-sessions`：**Show Copilot CLI Session**，天数标签 `Off` / `Last 1 day` / `Last N days`
- `sessions-auto-approve`：**Tool permissions**，选项 `Ask every time`（Ask before running tools.）/ `Assisted` / `Approve all`（Run tools without asking.）
- `sessions-agent-merge-byline`、`sessions-commit-attribution`、`sessions-memory`、`sessions-remote-default`（`Disabled` / `View only` / `Remote control`）、`sessions-branch-prefix`（原文含 `Prefix added to generated branch names. Use %username% for your GitHub login.`）、`sessions-worktree-location`（Global storage / Inside repository / Next to repository）、确认弹窗跳过 5 项、`sessions-session-lifecycle`（Archive merged sessions / Delete archived sessions，选项 `Never` / `After N days`）

### Network（`N`）
- `network-proxy-sign-in`：**Proxy sign-in** — 表单标签 `Proxy`（hint `Host and port, for example proxy.example.com:8080.`）、`Username`、`Password`（hint `If the proxy rejects the password, the app removes the sign-in.` / `Enter the password again to save changes.`）、`Use this proxy for the built-in browser`；按钮 `Set up proxy sign-in` / `Edit proxy sign-in` / `Cancel` / `Remove`；状态 `No proxy sign-in`、`Loading…`、`Username: `、`Also used by the built-in browser`
- `network-diagnostics`：**Network diagnostics** — Inspect network requests and connection status. Webview requests are recorded only when the runtime network stack is on.
  - 状态文案：`Runtime off` / `Runtime not connected` / `Runtime connected`；筛选 `Filter by URL, route or outcome`、`Clear filters`；`Proxy route: … of … direct requests…`

### Experimental / Debug tools
- `experimental-experiments`：**Experiments**；筛选输入 `Filter ${count} experiments…`（aria-label `Filter experiments`），空态 `No experiments found` / `No experiments match your current filters.` / `Clear filters`，右上菜单 `View as platform`（Current platform / Mac / Linux / Windows）、`Show metadata`、`Copy flag name`、`Experiments` 标题
- `developers-debug-tools`：**Debug tools** — Developer utilities for profiling and previewing app behavior.
  - 子项：`React Scan`、`Instance banner`、`Session warmup status`、`Leva panel`、`Mona panel`、`System prompt`、`Early access banner`、`Feature highlights`、`Voice control intro card`、`Azure DevOps integration`、`Disk space banner`、`Terminal renderer status`、`Browser screenshot diagnostics`、`Discovery banners`
- `developers-copilot-quota`：**Copilot quota**；`developers-previews`：**Previews and tuning**

## 4. 设置默认值（`store-BUnuLOjE.js`）

- `accessibility.*`：keyboardShortcuts `true`、shiftTabCyclesModes `false`、interactionHints `true`、differentiateWithoutColor `system`、reduceMotion `system`、showUnderlines `false`、screenReaderTranscriptMode `false`、announcements `{reasoning:true,toolCalls:true,codeSearch:false,fileRead:false,fileCreate:false,fileEdit:false,cliCommand:false,cliExit:true,modelChange:false,compaction:true}`、errorToastDurationMs `10000`、announcementToastDurationMs `5000`、hideNavigationHint `false`、pointerOnHover `false`
- `appearance.theme.name` `GitHub`、`image` `null`、`mode` `system`、`colorMode` `default`、`highContrast` `false`、`colorVisionProfile` `none`、`appearance.terminal.mode` `system`、`appearance.zoom` `1`、`appearance.graphicsMode` `default`
- `confirmations.skip*` 全 `false`（8 项：ArchiveSession / DeleteSession / DeleteChat / DeleteView / DeleteMarkdownComment / CloseTerminal / EditMessage / RetryResponse）
- `conversation.verbosity` `balanced`、`conversation.reasoning.collapsed` `true`
- `updates.autoUpdate` `true`、`updates.channel` `stable`；`workspace.find.position` `topRight`、`workspace.storageLocation` `""`；`window.closeToTray` `true`、`window.trayMenu` `true`；`privacy.streamerMode` `false`
- `notifications.sound.enabled` `true`、`volume` `0.5`、`selected` `builtin:success`、`needsInput` `builtin:notification`、`github.reasons` `['assign','mention','review_requested']`、`cloudProjects.needsYou` `true`
- `sessions.defaultAgent` `null`、`imageWatermark` `false`、`agentMerge.*`、`lifecycle.archiveAfterDays` / `deleteAfterDays` `null`
- `terminal.fontFamily` `null`、`terminal.webgl` `null`

## 5. 主题应用与持久化

- 原版 `first-paint-theme.js` 读取 `localStorage["copilot.first-paint-theme.v2"]`：`{ themeName, mode, appearance:{source:'github'|'external'}, backgrounds:{light,dark} }`，在文档绘制前写入 `data-theme-tone` 与 `--first-paint-background`。
- 主题 CSS 选择器使用 `[data-visual-refresh][data-theme-source=github][data-color-mode=light][data-light-theme=light]`、`...[data-dark-theme=dark_dimmed]` 等属性；高对比度用 `data-high-contrast`；色觉用 `data-color-vision-profile`。
- 设置持久化在原版通过 `store-BUnuLOjE.js` 的 schema + 本地 store（`t.get/set`、`persist`）；后端同步为 WebSocket 命令（见子系统文档）。

## 6. T10 逐项核对记录（2026-12-29）

对照 `settingsSections-BTvW3YLw.js`、`App-CadoFbyw.js`（设置壳层 `H$`/`U$`/`W$`）、`firstPaintTheme-DCN5lDeJ.js`、`motionPreference-1XlG0QWA.js`、`useZoom-7dqUbkAW.js`、`AccessibilitySettingsView`/`AccessibilityPreferenceRows`/`SessionsSettingsView`/`NotificationsSettingsView`/`AppearanceSettingsView`/`CompanionDevicesSettingsView`/`ManagedSettingsView`/`ExpFlagsSettings`/`NetworkSettingsView`/`DevelopersSettingsView` 核对结果：

- 标签：原版共 18 个主标签（`H$`）+ 3 个 Customize 标签（`U$`）。重建项目此前缺少 `companion-devices`、`managed-settings`、`exp-flags`、`agency`、`environments`、`mcp-servers`、`plugins`、`skills`，已补齐到 `SETTINGS_TABS`；分组与顺序对齐原版 `W$`：main 组 `general, notifications, account, managed-settings, sessions, themes, accessibility, voice, computer-use, network, companion-devices, model-providers, cloud-projects`（其中 `github` 为项目自有 PAT/设备流登录入口，插在 account 之后），advanced 组 `experimental, exp-flags, environments, agency, developers`，customize 组 `mcp-servers, plugins, skills`。侧栏按组加 `mt-2` 分隔。
- 分区元数据：原版 `settingsSections` 以 `{id, title, description, keywords, gate, subsettings}` 定义；已补齐 `channel`、`close-to-tray`、`mode`、`font`、`interaction-hints`、10 个 announcement 子项、`screen-reader-transcript-mode`、`common`/`reviews`/`ci`/`conflicts`、`managed-settings-account` 与 8 个 `managed-policies-*`、`experimental-stream-deck-pairing`、`agency-settings`、`voice-mode-unsupported`、`microphone-permissions`、`environments-list/add/ssh`、`exp-flags-inspector`、`developers` 子项（`react-scan`…`alert-reference`、`line-range-tip` 等）与 `needs-you`。
- 视图：新增 `AdditionalSettingsViews.tsx` 补齐 Companion devices（Stream Deck pairing）、Managed settings、ExP & settings（`featureFlagStore` 真实 flags 覆盖）、Environments、Agency 与 Customize 三个标签（渲染 `ExtensionsView`）；Accessibility announcements 的 `data-subsetting-id` 由 camelCase 修正为原版 kebab（`tool-calls`、`code-search`、`reading-files` 等）；Developers 调试项补 `Azure DevOps integration`；Network 代理加载态与诊断状态文案改为原版 `Loading…` / `Runtime connected` / `Runtime not connected` / `Runtime off`；General 补 `Recent model history` 分区（无历史存储时 Reset 禁用）。
- 主题属性：原版 `firstPaintTheme.a()` 写 `data-theme-source`、`data-high-contrast`、`data-color-mode`、`data-{tone}-theme`（移除另一侧）、`data-theme-tone`、移除 `data-visual-mode`、`style.colorScheme`；`motionPreference` 写 `data-motion-preference`（`system`/`always`/`never`）；`accessibilityDisplayOptions` 写 `data-differentiate-without-color`（仅 `on` 或 system+原生）与 `data-show-underlines`；`useZoom` 写 `--zoom-level` 并按 0.75–2 钳制。`settingsStore.applyThemeToDocument` 已按其修正（此前写 `data-theme`、`data-reduced-motion`、`--app-zoom`，`data-differentiate-without-color` 对 `system` 也置位）。
- 首屏主题：原版 `copilot.first-paint-theme.v2` 校验要求 `appearance.variants.{light,dark}` 与 `appearance.source='github'`；`settingsStore.writeFirstPaintTheme` 此前只写 `{source:'github'}` 导致 `appStore.readFirstPaintTheme` 丢弃快照，已改为写入原版 schema（`themeName` 为调色板名、`backgrounds.{light,dark}`、`variants`、`colorVisionProfile`）。
- 持久化 RPC：后端命令名与响应形状（`get_settings` → `{values, settings, revision}`、`update_setting`/`reset_setting` → `{key, value, revision}`、代理凭据三项）与前端 `SETTINGS_RPC`/`PROXY_RPC`、`settingsStore`、`NetworkSettingsView` 一致；`coerceSettingValue` 的 `appearance.zoom` 范围由 0.5–4 修正为原版钳制范围 0.75–2。
- 验证：`npx tsc --noEmit -p shared/backend/frontend` 均 0 错误；本次未改动后端命令实现（仅共享校验范围变化）。

## 7. 还原缺口（如实记录）

- `experimental` 列表、`model-providers`、`cloud-projects`、`account`、`environments`、`managed-settings`、`companion-devices`、`agency`、`exp-flags` 仅还原分区元数据与少量开关，未接入实验/供应商/账户后端数据。
- General 的存储位置选择使用 `window.prompt` 代替原生目录对话框；系统声音列表、壁纸选择、最近模型历史重置未实现实际效果。
- Sessions 的 Default model 选 model 面板、Worktree location 路径输入、Agent merge 指令子面板、Agent merge reply attribution 细节、Agent assessment 后端同步等以简化控件表示；未实现“Manage sessions”打开的独立会话表格。
- Network 诊断未实现请求记录表；仅保留状态与说明文案；Proxy 凭据命令在后端以 SQLite `kv`（明文，原版为系统 keychain）存储，并在返回中不回传密码。
- 未实现设置内搜索结果的下拉键盘导航与分区级跳转（侧栏搜索按标签/关键字/分区标题过滤标签列表）。
- 未接入 `experimental` 的 `preview_experiments` 与 `exp-flags` 的 ExP 覆盖接口。
