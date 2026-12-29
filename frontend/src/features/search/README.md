# features/search — 最近视图与全局搜索

`/recent` 的 Sessions 表视图、`/search?q=` 聚合搜索页、最近访问项 store 与共享搜索数据层。

## 文件

- `SearchView.tsx` — 搜索页：URL `q`/`scope` 同步、200ms 防抖、`search_all` 分组结果、高亮、内部路由/外链跳转、空查询展示最近项。
- `RecentWorkspacesView.tsx` — 最近 Sessions 表：过滤胶囊（Type/Status/State/Repository/Environment/Pinned）、搜索、空态、分页（`Showing 50 of N · Show all`，点击时播报 `Showing all N sessions.`），清除过滤播报 `Filters cleared.`。
- `searchData.ts` — `searchGlobal` 调 `search_all`；`resolveRecentEntries`；`fetchSearchSources` 拉取 `list_workspaces` / `list_general_chat_sessions` / `list_repositories` / `list_inbox_prs` / `list_inbox_issues`。
- `recentItemsStore.ts` — `recent-items` localStorage 持久化（version 1、上限 50、`kind:key`）。
- `SearchHighlight.tsx` — `<mark class="rounded-small bg-accent-muted text-accent">` 高亮。
- `SearchResultsAnnouncer.tsx` — aria-live 数量播报与 `countMessage`。
- `useDebouncedValue.ts` — 防抖 hook。

## 契约

- 搜索命令与响应形状见 `docs/subsystems/23-search.md`；页面默认导出见 `frontend/src/pages/SearchPage.tsx`、`RecentPage.tsx`。
- 所有 RPC 走 `wsInvoke`，后端未启动时降级为空态。
