# 子系统 23 — 首页 / 最近 / 全局搜索

## 职责

- 首页 `/`（`HomePage.tsx`）：原版 HomeView 欢迎区、Invertocat 静态标识、首页 composer、页脚、可选横幅与 onboarding 清单。
- 最近 `/recent`（`RecentPage.tsx`）：原版 `RecentWorkspacesView` 的 “Sessions” 表视图、过滤胶囊、空态与分页。
- 全局搜索 `/search?q=`（`SearchPage.tsx`）：跨会话/仓库/PR/Issue 的聚合搜索、分组、高亮、播报；空查询展示最近访问项。

## 文件

| 路径 | 说明 |
|---|---|
| `shared/src/domain/search.ts` | 最近项类型与操作、`splitHighlightSegments`（复刻 `filterMatchHighlight`）、`buildSearchGroups` 打分分组、`HOME_CHECKLIST_ITEMS` 文案常量 |
| `frontend/src/features/home/HomeView.tsx` | 首页根视图；Invertocat 锚点测量、壁纸层、标题栏、composer 提交 |
| `frontend/src/features/composer/MessageComposer.tsx`（复用 R10） | 首页输入框：原版 `Li` 外壳（`absolute inset-0 rounded-large bg-muted` 灰条 + `bg-default` 输入盒）与 Computer/Chat/Default/Interactive 底栏、`SURFACE_PLACEHOLDERS.home.interactive`（末尾 U+2026）、中性灰聚焦描边，HomeView 以 `surface="home"` 复用 |
| `frontend/src/features/home/HomeBanners.tsx` | `FeaturedBanner` 基座、Prerelease 提示、Slack MCP 推荐、模型促销 |
| `frontend/src/features/home/HomeOnboardingChecklist.tsx` | “Get started” 清单、进度、Completed 折叠、Dismiss（`home-onboarding-checklist-dismissed`） |
| `frontend/src/features/home/HomeSectionHeader.tsx` | 区块标题原语 |
| `frontend/src/features/home/icons.tsx` | 内联 SVG 图标（Invertocat 标记与界面图标） |
| `frontend/src/features/home/useHomeFeatureFlag.ts` | 从 localStorage 读取特性开关（`home_onboarding_checklist`、`prerelease_channel_nudge` 默认关闭） |
| `frontend/src/features/search/recentItemsStore.ts` | `recent-items` 持久化 store（version 1、上限 50、`kind:key`） |
| `frontend/src/features/search/searchData.ts` | 通过 `wsInvoke` 拉取 `list_workspaces` / `list_general_chat_sessions` / `list_repositories` / `list_inbox_prs` / `list_inbox_issues` 并归一化，单命令超时 5s、断线不排队、逐命令容错 |
| `frontend/src/features/search/RecentWorkspacesView.tsx` | 最近视图：表头/表格/过滤/空态/分页/时间格式 |
| `frontend/src/features/search/SearchView.tsx` | 搜索页：URL `q` 同步、防抖 150ms、分组结果与最近项 |
| `frontend/src/features/search/SearchHighlight.tsx` | `<mark>` 高亮渲染 |
| `frontend/src/features/search/SearchResultsAnnouncer.tsx` | aria-live 播报与 `countMessage` |
| `frontend/src/features/search/useDebouncedValue.ts` | 防抖 hook |
| `frontend/src/pages/HomePage.tsx` / `RecentPage.tsx` / `SearchPage.tsx` | 默认导出页面组件，供 `router/routes.tsx` 挂载 `/`、`/recent`、`/search` |

## 数据契约

- 所有 RPC 经由 `wsInvoke(command, params, { timeoutMs, queueIfDisconnected: false })`；`fetchSearchSources(signal)` 并发拉取 5 个列表命令，响应兼容数组、`{ items }`、`{ workspaces }`、`{ sessions }`、`{ chats }`、`{ repositories }`、`{ pullRequests }`、`{ prs }`、`{ issues }` 及嵌套 `{ data }`。
- 首页提交：`create_session { prompt, session_type: 'general_chat' }`，成功取 `sessionId`/`session_id`/`id` 跳转 `/chats/:id`，失败回退 `/new`（state.prompt 携带草稿）。
- Prerelease 切换：`set_update_channel { channel: 'prerelease' }`，失败进入 error 状态展示原版错误文案。
- 最近项持久化键 `recent-items`，存储形态 `{ state: { entries }, version: 1 }`，与 zustand persist `partialize: { entries }` 一致。

## 边界与容错

- 后端未启动或命令不存在：`wsInvoke` 立即 reject，页面显示空态而非报错；最近页在 `sessions` 为空且存在错误时显示 `Couldn't load sessions: …`。
- 首页横幅/清单默认关闭（原版依赖后端 feature flag 快照），可通过 localStorage 的 `feature-flags` / `featureFlags` / `copilot:feature-flags` 开启。
- `home-glass-*` 仅在 `data-home-background` 存在时由原版 CSS 生效；默认无壁纸时页脚使用 `home-glass-footer-line`。
- 图标为内联 SVG 近似（原版图标 chunk 由 R40/R03 维护），尺寸与 `className` 与原版一致。

## 验收

- `tsc -p shared/tsconfig.json --noEmit` 与 `tsc -p frontend/tsconfig.json --noEmit` 中，本子系统文件 0 错误。
- className 脚本核对：全部命中原版 CSS（`frontend/src/styles/original/*.css`）。
- 首页/最近/搜索文案、ARIA 标签、`data-*` 属性逐字对照源 chunk。
