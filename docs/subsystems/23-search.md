# 子系统 23 — 全局搜索（search_all）

## 职责

`/search?q=` 页面与 `search_all` RPC 命令：在本地数据（会话、会话消息、工作区）与 GitHub（仓库、Issue、PR、代码）之间做真实聚合搜索，按类型分组展示、高亮命中、点击跳转；空查询时展示 localStorage 中的真实最近访问项。无任何演示/假数据。

## 文件

| 路径 | 说明 |
|---|---|
| `shared/src/domain/search.ts` | 搜索契约：`GLOBAL_SEARCH_COMMAND`、`GLOBAL_SEARCH_SCOPES`、`GLOBAL_SEARCH_GROUP_TYPES`、`GLOBAL_SEARCH_GROUP_LABELS`、`GlobalSearchResultItem`、`GlobalSearchGroup`、`SearchAllParams`、`SearchAllResponse`、`groupSearchResults`、`isGlobalSearchScope`；最近项存储与 `splitHighlightSegments` 高亮、`HOME_CHECKLIST_ITEMS` |
| `backend/src/commands/search.ts` | `search_all({ query, scope? })` 实现；`registry.has` 守卫注册；本地读取 `sessions`/`messages`/`session_messages`/`workspaces` records，GitHub 侧走 `getGithubClient` |
| `frontend/src/features/search/searchData.ts` | `searchGlobal(query, scope, signal)` 调 `search_all` 并归一化；`resolveRecentEntries` 解析最近项标题；`fetchSearchSources` 供最近页（RecentWorkspacesView）使用 |
| `frontend/src/features/search/SearchView.tsx` | 搜索页：URL `q`（及可选 `scope`）同步、200ms 防抖、分组结果、高亮、内部路由/外部链接跳转、GitHub 未连接与错误提示、空查询最近项 |
| `frontend/src/features/search/recentItemsStore.ts` | `recent-items` localStorage 持久化 store（version 1、上限 50、`kind:key`）；搜索结果点击时 `recordOpen` 写入 |
| `frontend/src/features/search/SearchHighlight.tsx` | `<mark>` 高亮渲染（`splitHighlightSegments`） |
| `frontend/src/features/search/SearchResultsAnnouncer.tsx` | aria-live 结果数量播报 |
| `frontend/src/features/search/RecentWorkspacesView.tsx` | `/recent` 会话表视图（复用 `fetchSearchSources` 的 `list_workspaces`/`list_general_chat_sessions` 真实数据） |
| `frontend/src/features/search/useDebouncedValue.ts` | 防抖 hook |
| `frontend/src/pages/SearchPage.tsx` | `/search` 路由默认导出，渲染 `SearchView` |

## 数据契约

### 请求 `search_all`

```ts
{ query: string; scope?: 'all' | 'sessions' | 'workspaces' | 'repositories' | 'pull-requests' | 'issues' | 'code' }
```

### 响应 `SearchAllResponse`

```ts
{
  query: string;
  scope: GlobalSearchScope;
  githubConnected: boolean;
  results: GlobalSearchResultItem[];   // 扁平结果，按分组顺序
  groups: GlobalSearchGroup[];         // [{ type, label, results }]
  errors: string[];                    // GitHub 单类搜索失败/限流提示，如 "Repositories: GitHub API rate limit exceeded..."
}
```

`GlobalSearchResultItem`：`{ type, id, title, subtitle, url?, repo?, route?, updatedAt? }`

| type | 来源 | route / url | 本地最近项 key |
|---|---|---|---|
| `session` | `sessions` 标题/cwd/repo 匹配，及 `messages`/`session_messages` 内容匹配（subtitle 为命中片段） | `route: /chats/:id` | `chat` + session id |
| `workspace` | `workspaces` 记录 `name`/`path`/`displayPath`/`branch`/`repositoryFullName` | `route: /workspaces/:id` | `workspace` + workspace id |
| `repository` | `GET /search/repositories?q=` | `route: /<owner>/<repo>`，`url`: html_url | `repository` + `owner/repo` |
| `issue` | `GET /search/issues?q=is:issue <query>` | `route: /issues/<n>?repo=<owner/repo>`，`url`: html_url | `issue` + `<owner/repo>#<n>` |
| `pull-request` | `GET /search/issues?q=is:pr <query>` | `route: /<owner>/<repo>/pulls/<n>`，`url`: html_url | `pull-request` + `<owner>/<repo>#<n>` |
| `code` | `GET /search/code?q=`（`Accept: application/vnd.github.text-match+json`，subtitle 含 `text_matches` 片段） | `url`: html_url（外部打开） | 无 |

### 规则

- 查询词按空白分词、大小写不敏感；本地结果要求所有词命中同一标题，或全部出现在合并的 cwd/repo/路径/消息内容中；标题命中优先排序，本地每组上限 20、GitHub 每类上限 10。
- 本地会话消息从 `messages` 与 `session_messages` 两个 records 集合读取（兼容 `sessionId`/`session_id`、`content`/`text`）。
- 空查询直接返回 `results: []`、`groups: []`，仍返回真实的 `githubConnected`。
- `scope` 非 `all` 时只执行对应分组（`sessions`/`workspaces` 为本地，其余为 GitHub）。
- 无可用 token（`getActiveAccount(db)?.token` 为空）时 `githubConnected: false`，仅本地结果，不发起 GitHub 请求；前端展示 “Sign in to GitHub to search repositories, issues, pull requests, and code.” 与 `/settings` 链接。
- 有 token 时并发发起 4 个 GitHub 搜索；单个请求失败（限流 403/429、缺少 code 搜索权限、网络错误）只记录到 `errors` 并返回空结果，不影响其它分组与本地结果。

## 前端行为

- 输入框与 URL `?q=` 同步（`replace: true`）；URL 可选 `scope` 参数决定搜索范围；200ms 防抖后调用 `search_all`，新请求会 abort 旧请求。
- 有结果时按 `groups` 分组渲染（Sessions / Workspaces / Repositories / Pull requests / Issues / Code），标题与副标题用 `<mark>` 高亮；有内部 `route` 用 React Router `Link`，仅 `url` 用 `target="_blank"` 外链。
- 点击结果会写入 `recent-items`（仅本地可映射类型：会话、工作区、仓库、PR、Issue）。
- 空查询展示 `recent-items` 中的真实最近项：`resolveRecentEntries` 用 `list_sessions` / `list_workspaces` 解析标题，无法解析时回退到原始 key；无最近项显示 “No recent items yet”。
- 空态/加载/错误：`Searching…`、`No results found`、`Search failed: <message>`、GitHub 错误逐条展示。

## 验证

- `npx tsc -p shared/tsconfig.json --noEmit`、`npx tsc -p backend/tsconfig.json --noEmit`、`npx tsc -p frontend/tsconfig.json --noEmit`（本子系统文件 0 错误）。
- Node 冒烟：内存 SQLite 写入 sessions/messages/workspaces，无 token 命中本地标题/消息/工作区/scope/空查询；写入带 token 账户并 mock `fetch` 验证 4 个 GitHub 分组、route/url 映射；mock 403 限流验证分组为空、`errors` 上报且本地结果保留。
