# S16 — Repositories & Code Browsing

仓库与代码浏览子系统：仓库列表/详情/切换/创建/添加、文件树与文件内容、README 预览、分支切换、提交历史与提交详情
（含 unified diff）、全局提交聚合、全局代码搜索与浏览、仓库分组页、预览仓库页。

## 文件布局

| 路径 | 职责 |
|---|---|
| `shared/src/domain/repositories.ts` | 领域类型（`RepositorySummary/Detail/Branch/Tree/TreeNode/File/Commit/CommitFileChange/SearchHit`）、命令常量 `REPOSITORY_RPC`、语言识别、树构建与工具函数 |
| `backend/src/commands/repositories.ts` | `registerCommands(registry, deps)`；SQLite 仓库表读写 + 内存内容缓存；演示仓库种子；diff 生成 |
| `frontend/src/stores/repositoryStore.ts` | 仓库列表、详情、分支、文件树、文件、提交、提交详情、搜索的键控缓存与加载动作 |
| `frontend/src/features/repositories/` | 通用组件：`RepositoryHeader`、`BranchPicker`、`FileTree`、`CodeViewer`、`DiffView`、`CommitList`、`CommitDetailPanel`、`RepoCodeExplorer`、`RepositoryDialogs`、`StateViews`、`markdown`、`format`、`paths`、`preview`、`groups`、`repositories.css` |
| `frontend/src/pages/RepoLayoutPage.tsx` | `/:owner/:repo` 布局：头部、标签页、分支栏、`<Outlet context>` |
| `frontend/src/pages/RepoCodePage.tsx` | 仓库代码页（index 与 `code/*`） |
| `frontend/src/pages/RepoCommitsPage.tsx` | 仓库提交历史 |
| `frontend/src/pages/RepoCommitDetailPage.tsx` | 仓库提交详情 + diff |
| `frontend/src/pages/CommitsPage.tsx` | `/commits` 全局提交聚合；`/commits/:sha` 全局提交详情 |
| `frontend/src/pages/CodePage.tsx` | `/code/*`：`owner/repo[/path]` 直接浏览；否则全局代码搜索与仓库浏览卡片 |
| `frontend/src/pages/GroupPage.tsx` | `/groups/:owner/:repo/:groupId` 与 `/:owner/:repo/groups/:groupId` 分组页 |
| `frontend/src/pages/PreviewRepositoriesPage.tsx` | `/preview-repositories/:name` 生成示例预览并可创建仓库 |

## RPC 契约

所有命令通过 WebSocket JSON-RPC 注册；模块启动时自动插入缺失的演示仓库行（若表已有同名仓库则复用既有行，
并按需生成内存内容；`repos.create`/`repos.add` 会 `ctx.broadcast('repos.changed', { owner, name, action })`）。

| 方法 | 参数 | 返回 |
|---|---|---|
| `repos.list` | `{ owner? }` | `RepositorySummary[]`（按 `updated_at` 倒序） |
| `repos.get` | `{ owner, name }` | `RepositoryDetail`（含 visibility、topics、openIssues/openPullRequests、watchers） |
| `repos.branches` | `{ owner, name }` | `RepositoryBranch[]`（默认分支在前，其余按名称） |
| `repos.tree` | `{ owner, name, ref? }` | `RepositoryTree`（嵌套目录/文件节点，目录在前按名称排序；`ref` 缺省为默认分支，未知分支 `NOT_FOUND`） |
| `repos.file` | `{ owner, name, path, ref? }` | `RepositoryFile`（path、content、language、size、isBinary、ref） |
| `repos.commits` | `{ owner, name, ref?, limit? }` | `RepositoryCommitsResult`（`commits` 新→旧，`total`、`hasMore`；`limit` 默认 20，范围 1..100） |
| `repos.commit` | `{ owner, name, sha, ref? }` | `RepositoryCommit`（含 `files` 与 unified `patch`；`sha` 支持 ≥4 位前缀） |
| `repos.create` | `{ name, description?, private }` | `RepositoryDetail`；名称校验 `[A-Za-z0-9._-]{1,100}`；重名 `CONFLICT`；owner 取默认账号（`octocat`） |
| `repos.add` | `{ owner, name }` | `RepositoryDetail`；已存在时幂等返回；未知仓库按通用模板生成内容 |
| `repos.search` | `{ query, owner?, name?, limit? }` | `RepositorySearchHit[]`（匹配路径与默认分支文件内容，每文件最多 3 行，`limit` 1..200） |

错误码：缺失参数 `BAD_REQUEST`；仓库/分支/文件/提交不存在 `NOT_FOUND`；创建重名 `CONFLICT`。

### 演示仓库数据

| 仓库 | 默认分支 | 语言 | 其他分支 | 提交数 |
|---|---|---|---|---:|
| `octocat/hello-world` | `main` | TypeScript | `feature/readme-polish`、`docs/architecture-notes` | 5 |
| `octocat/Spoon-Knife` | `main` | HTML | `redesign` | 3 |
| `1Titan/1t-code` | `main` | TypeScript | `feat/streaming` | 4 |

- 文件：`README.md`、`package.json`、`tsconfig.json`、`src/greeting.ts`、`src/index.ts`、`tests/greeting.test.ts`、
  `docs/architecture.md`、`.gitignore`、`LICENSE` 等；分支在分叉点之上追加提交并拥有独立文件快照。
- 提交：确定性 SHA-1（40 位）；时间戳相对启动时刻；每个提交的 `files[].patch` 由 LCS 行 diff + 3 行上下文生成
  真实 unified patch（hunk 头、`+`/`-`/上下文行、增删计数）。
- 新建/添加的仓库使用通用模板生成：初始提交（README.md、.gitignore）+ 入口提交（src/index.ts）。

## 前端路由

| 路由 | 页面 | 说明 |
|---|---|---|
| `/:owner/:repo` | `RepoLayoutPage` → `RepoCodePage` | 仓库头部 + Code 子页（README / 根目录） |
| `/:owner/:repo/code/*` | `RepoLayoutPage` → `RepoCodePage` | splat 为仓库内路径（文件或目录），`?ref=` 可选分支 |
| `/:owner/:repo/commits` | `RepoLayoutPage` → `RepoCommitsPage` | 分支提交历史 + 分页 |
| `/:owner/:repo/commits/:sha` | `RepoLayoutPage` → `RepoCommitDetailPage` | 提交详情 + diff |
| `/:owner/:repo/pulls` / `issues` / `security` / `pulse` | 由其他成员实现 | 由布局标签页导航进入 |
| `/:owner/:repo/groups/:groupId` 与 `/groups/:owner/:repo/:groupId` | `GroupPage` | 仓库分组详情 |
| `/commits`、`/commits/:sha` | `CommitsPage` | 全局提交聚合 / 全局提交详情（按 SHA 前缀在仓库中定位） |
| `/code/*` | `CodePage` | 两段以上：直接进入仓库浏览器；否则全局代码搜索与仓库卡片 |
| `/preview-repositories/:name` | `PreviewRepositoriesPage` | 按名称确定性生成示例仓库（TS/文档/Python 模板）预览与创建 |

## 状态管理（repositoryStore）

`createStore` + `useStore`（`@/lib/store`），所有缓存按 `owner/name` 小写键控，避免切换仓库时串数据：

- 列表：`list`、`listLoading`、`listError` — `loadRepositories(force?)`
- 详情：`details`、`detailLoading`、`detailErrors` — `loadRepository(owner, name, force?)`（成功时同步 `list` 与默认 `selectedRefs`）
- 分支：`branches`、`branchesLoading`、`branchesErrors` — `loadBranches`；`selectRef(owner, name, ref)` 写入 `selectedRefs`
- 文件树：`trees`、`treeLoading`、`treeErrors`，键 `repo@ref` — `ensureTree`
- 文件：`files`、`fileLoading`、`fileErrors`，键 `repo@ref:path` — `ensureFile`
- 提交：`commits`、`commitsLoading`、`commitsErrors`，键 `repo@ref#limit` — `ensureCommits`
- 提交详情：`commitDetails`、`commitDetailLoading`、`commitDetailErrors`，键 `repo@sha` — `ensureCommitDetail`
- 搜索：`searchResults`、`searchLoading`、`searchError`、`searchQuery` — `searchRepositoryCode` / `clearRepositorySearch`
- 变更：`mutating`、`mutationError`、`lastMutation` — `createRepository` / `addRepository`

所有 `ensure*` 会在进行中/已缓存时短路，失败时写入对应错误表并返回 `null`/`[]`，不抛出到组件。

## 交互与三态

- **加载态**：`RepositoryLoading`（spinner + 文案：`Load...`、`Loading repository files...`、`Loading commit history...`、`Searching repositories...` 等）。
- **空态**：`RepositoryEmpty`（空仓库 `This repository is empty`、无提交 `No commits found.`、无 README、路径不存在、无搜索结果、无分组自动化、无预览名称等）。
- **错误态**：`RepositoryError`（含 `Retry` 回调；仓库不存在给 `Go home` 链接；提交不可用给 `Back to commits`）。
- 文件树搜索：本地过滤节点（保留匹配节点的祖先链）；目录折叠状态由 `FileTree` 本地维护。
- 分支切换：`RepositoryHeader` 与 `RepoCodeExplorer` 共享 `BranchPicker`，切换写入 store 并清除 URL `?ref=`；
  外链 `?ref=branch` 首次进入时同步到 store（用 ref 记录已应用的查询值，避免覆盖用户后续选择）。
- 仓库切换：头部下拉列出 `repos.list`，切换后 `navigate('/:owner/:repo')`。
- 创建/添加仓库：`CreateRepositoryDialog`（名称/描述/Public-Private 单选）与 `AddRepositoryDialog`（owner/name），
  成功后更新 store 列表并跳转到新仓库；失败在对话框内显示 `ui-banner--danger`。
- 全局提交详情：按 SHA 前缀依次查询各仓库默认分支最近 50 条提交定位仓库，再拉取提交详情。
- 复制操作：`Copy path`、`Copy full commit hash` 使用 `navigator.clipboard`，不可用时静默失败。

## 样式

`frontend/src/features/repositories/repositories.css`：`.repo-*` 命名空间；依赖 `tokens.css` 的颜色/间距变量与
`components.css` 的 `ui-btn`、`ui-input`、`ui-select`、`ui-badge`、`ui-card`、`ui-dialog*`、`ui-table`、`ui-banner`、
`ui-empty`、`ui-error`、`ui-spinner` 等公共类；窄屏（≤820px）文件浏览器改为单列。

## 验证

- `npx tsc --noEmit -p shared`、`npx tsc --noEmit -p backend`、`npx tsc --noEmit -p frontend`（本模块文件 0 错误）。
- 后端命令冒烟（内存 SQLite）：`repos.list` 返回 3 个演示仓库；`repos.tree/file/commits/commit/branches` 在 `main` 与
  特性分支上返回正确内容与 diff；`repos.create` 重名返回 `CONFLICT`；`repos.add` 幂等/广播；`repos.search` 命中文件内容。
