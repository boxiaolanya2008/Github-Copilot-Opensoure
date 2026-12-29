# 子系统 23 — 首页 / 最近 / 全局搜索

## 职责

- 首页 `/`（`HomePage.tsx`）：原版 HomeView 欢迎区、Invertocat 静态标识、首页 composer、页脚、可选横幅与 onboarding 清单。
- 最近 `/recent`（`RecentPage.tsx`）：原版 `RecentWorkspacesView` 的 “Sessions” 表视图、过滤胶囊、空态与分页。
- 全局搜索 `/search?q=`（`SearchPage.tsx`）：跨会话/仓库/PR/Issue 的聚合搜索、分组、高亮、播报；空查询展示最近访问项。

## 文件

| 路径 | 说明 |
|---|---|
| `shared/src/domain/search.ts` | 最近项类型与操作（`RecentItemEntry`、`recordRecentItem`、`parseRecentItemsState`）、`splitHighlightSegments`（复刻 `filterMatchHighlight`）、`HOME_CHECKLIST_ITEMS` 文案常量；全局搜索契约（`search_all` 参数/响应、`groupSearchResults`）见 [23-search.md](./23-search.md) |
| `frontend/src/features/home/HomeView.tsx` | 首页根视图；Invertocat 锚点测量、壁纸层、标题栏、composer 提交；onboarding 清单开关读取真实设置 `general.onboardingChecklist`（`settingsStore` `useSetting`，未加载时 `loadSettings()`）；composer 下方挂载真实数据区 `HomeWorkSections` |
| `frontend/src/features/home/homeData.ts` | 首页真实数据 hook `useHomeData`：会话来自 `sessionStore`（`list_general_chat_sessions` / `list_sessions`）、工作区来自 `workspaceStore`（`list_workspaces_and_chats` + 工作区事件）、仓库来自 `repositoryStore`（`list_repositories`）、GitHub 连接状态来自 `accountStore`（`list_accounts`）；最近项来自 `recent-items` localStorage；提供 `buildRecentItemViews` 与 `openRecent` |
| `frontend/src/features/home/HomeWorkSections.tsx` | 首页真实数据区：入口条 `HomeEntryLinks`、快捷操作（New session → `/new`、Search → `/search`、Open workspace → `/workspaces`、Recent sessions → `/recent`）与 Recent / Sessions / Workspaces / Repositories 四个区块；真实空态（`No recent items yet` / `No sessions yet` / `No workspaces yet` / `No repositories yet`）；未登录 GitHub 时 Repositories 区块只显示单条 `Sign in` 入口卡片链接到 `/sign-in`；点击条目写入最近项 |
| `frontend/src/features/home/HomeEntryLinks.tsx` | 首页独立入口条（`data-home-entry-links`）：未完成引导时显示 `Get started` 链接 → `/onboarding`；账号已加载且未连接 GitHub 时显示 `Sign in` 链接 → `/sign-in`；不内嵌登录或引导表单 |
| `frontend/src/features/composer/MessageComposer.tsx`（复用 R10） | 首页输入框：原版 `Li` 外壳（`absolute inset-0 rounded-large bg-muted` 灰条 + `bg-default` 输入盒）与 Computer/Chat/Default/Interactive 底栏、`SURFACE_PLACEHOLDERS.home.interactive`（末尾 U+2026）、中性灰聚焦描边，HomeView 以 `surface="home"` 复用 |
| `frontend/src/features/home/HomeBanners.tsx` | `FeaturedBanner` 基座、Slack MCP 推荐、模型促销（保持原版样式；无真实数据源时不挂载，Prerelease 假 nudge 已移除） |
| `frontend/src/features/home/HomeOnboardingChecklist.tsx` | “Get started” 清单、进度、Completed 折叠、Dismiss（`home-onboarding-checklist-dismissed`，关闭时 toast `Checklist hidden` / `You can restore it anytime from settings.` + `Open settings`）；完成项由真实状态推导（`start-session` = 会话数 > 0，`add-project` = 工作区或仓库数 > 0），计数为真实值 |
| `frontend/src/features/home/HomeSectionHeader.tsx` | 区块标题原语（`count` 显示真实条目数） |
| `frontend/src/features/home/icons.tsx` | 内联 SVG 图标（Invertocat 标记与界面图标） |
| `frontend/src/features/home/README.md` / `frontend/src/features/search/README.md` | 两个子模块的目录说明 |
| `frontend/src/features/search/recentItemsStore.ts` | `recent-items` 持久化 store（version 1、上限 50、`kind:key`） |
| `frontend/src/features/search/searchData.ts` | `searchGlobal(query, scope, signal)` 调 `search_all` 并归一化；`resolveRecentEntries` 解析最近项；`fetchSearchSources` 通过 `wsInvoke` 拉取 `list_workspaces` / `list_general_chat_sessions` / `list_repositories` / `list_inbox_prs` / `list_inbox_issues` 供最近页 `RecentWorkspacesView` 使用（单命令超时 5s、断线不排队、逐命令容错） |
| `frontend/src/features/search/RecentWorkspacesView.tsx` | 最近视图：表头/表格/过滤/空态/分页/时间格式；`Show all` 点击播报 `Showing all N sessions.`，清除过滤播报 `Filters cleared.`（与 bundle 一致） |
| `frontend/src/features/search/SearchView.tsx` | 搜索页：URL `q` 同步、200ms 防抖、`search_all` 分组结果与最近项（详见 [23-search.md](./23-search.md)） |
| `frontend/src/features/search/SearchHighlight.tsx` | `<mark>` 高亮渲染 |
| `frontend/src/features/search/SearchResultsAnnouncer.tsx` | aria-live 播报与 `countMessage` |
| `frontend/src/features/search/useDebouncedValue.ts` | 防抖 hook |
| `frontend/src/pages/HomePage.tsx` / `RecentPage.tsx` / `SearchPage.tsx` | 默认导出页面组件，供 `router/routes.tsx` 挂载 `/`、`/recent`、`/search`；`RecentPage` 通过捕获阶段点击侦测 `[data-session-selection-key]` 行并把打开的工作区/会话写入最近项（忽略选择框） |

## 数据契约

- 所有 RPC 经由 `wsInvoke(command, params, { timeoutMs, queueIfDisconnected: false })`；`fetchSearchSources(signal)` 并发拉取 5 个列表命令，响应兼容数组、`{ items }`、`{ workspaces }`、`{ sessions }`、`{ chats }`、`{ repositories }`、`{ pullRequests }`、`{ prs }`、`{ issues }` 及嵌套 `{ data }`。全局搜索（`search_all`）的请求/响应契约见 [23-search.md](./23-search.md)。
- 首页提交：`create_session { prompt, session_type: 'general_chat' }`，成功取 `sessionId`/`session_id`/`id` 跳转 `/chats/:id`，失败回退 `/new`（state.prompt 携带草稿）。
- Prerelease 切换：`set_update_channel { channel: 'prerelease' }`，失败进入 error 状态展示原版错误文案。
- 最近项持久化键 `recent-items`，存储形态 `{ state: { entries }, version: 1 }`，与 zustand persist `partialize: { entries }` 一致。首页 Recent 区块、首页 Sessions/Workspaces/Repositories 行与最近页行在打开时调用 `recentItemsStore.recordOpen(kind, key)`（`chat` / `workspace` / `repository` / `pull-request` / `issue`），键与 `searchData` 归一化后的 id 对齐。
- 首页真实数据：`useHomeData` 挂载时调用 `sessionActions.loadSessions()`、`loadWorkspaces()` 并订阅工作区事件、`loadRepositories()`、必要时 `requestAccountsList()`；每个区块最多展示 5 条，标题计数为真实总数；无假计数、无假仓库、无假会话。
- `useHomeData` 的账号检查在 `list_accounts` 失败（如首屏 WS 未 open）时也会结束等待（本地 `accountsChecked`），并在 `onSocketStatus('open')` 时重试 `list_accounts`、`loadWorkspaces`、`loadRepositories`，避免区块长期停留在 `Checking GitHub connection…`。
- 未登录 GitHub（`accountStore` 无 GitHub 账户且 `isAuthenticated=false`）时 Repositories 区块显示单条 `Sign in` 入口卡片链接到独立登录页 `/sign-in`（不再跳转设置页，也不内嵌登录流程）；登录后才展示真实 `list_repositories` 结果。
- 首页职责：只保留原版 HomeView 内容（composer、Get started 清单、横幅、页脚、真实数据区块）；新手引导走独立 `/onboarding`（入口条 `Get started` 链接），登录走独立 `/sign-in`（入口条 `Sign in` 链接与 Repositories 入口卡片）。

## 边界与容错

- 后端未启动或命令不存在：`wsInvoke` 立即 reject，页面显示空态而非报错；最近页在 `sessions` 为空且存在错误时显示 `Couldn't load sessions: …`。
- 首页 onboarding 清单仅由真实设置 `general.onboardingChecklist` 控制（默认开启，可在 Settings → General 关闭）；不再读取 localStorage 假 flags（原 `useHomeFeatureFlag.ts` 已删除），`prerelease_channel_nudge` 假 nudge 已从 `HomeView`/`HomeBanners` 移除。
- `home-glass-*` 仅在 `data-home-background` 存在时由原版 CSS 生效；默认无壁纸时页脚使用 `home-glass-footer-line`。
- 图标为内联 SVG 近似（原版图标 chunk 由 R40/R03 维护），尺寸与 `className` 与原版一致。

## 验收

- `tsc -p shared/tsconfig.json --noEmit` 与 `tsc -p frontend/tsconfig.json --noEmit` 中，本子系统文件 0 错误。
- className 脚本核对：全部命中原版 CSS（`frontend/src/styles/original/*.css`）。
- 首页/最近/搜索文案、ARIA 标签、`data-*` 属性逐字对照源 chunk。
