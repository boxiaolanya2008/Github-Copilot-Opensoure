# 16 — 仓库与代码浏览子系统

负责成员：redo-16 / feat-03。仓库布局、代码浏览、提交历史、提交详情、仓库分组与预览仓库页面，数据全部来自真实 GitHub REST API（经 `backend/src/github/client.ts` 的 `getGithubClient`），无演示仓库、无假提交、无本地种子。

## 1. 文件清单

| 路径 | 作用 |
|---|---|
| `shared/src/domain/repositories.ts` | 仓库域类型（`RepositorySummary`、`RepositoryCodeResult`、`RepositoryTreeResult`、`RepositoryFileContentResult`、`RepositoryCommitDetail`、`RepositoryMetadata` 等）与命令常量 `REPOSITORY_COMMANDS`、颜色常量 |
| `backend/src/commands/repositories.ts` | 真实 GitHub REST 仓库命令实现（列表、详情、分支、树、文件、提交、元数据、Star/Watch、创建/删除、搜索、记录仓库） |
| `frontend/src/stores/repositoryStore.ts` | 仓库列表 store（`loaded/loading/error/errorCode/repositories`），加载、创建、删除、Star/Watch 更新，服务端事件应用；`isGithubAuthError` 判断未登录 |
| `frontend/src/features/repositories/api.ts` | 仓库内容/提交/元数据等 RPC 的 `wsInvoke` 封装（自动把 `RepositoryTarget` 转为 `repository_id` 或 `github_owner/github_repo/github_account_id`） |
| `frontend/src/features/repositories/clipboard.ts` | 剪贴板写入 + 成功/失败 toast 提示 |
| `frontend/src/features/repositories/README.md` | 模块文件清单说明 |
| `frontend/src/features/repositories/RepositoryHeader.tsx` | 仓库头部：仓库切换器面包屑（`Repository owner` + `RepoPicker`）、可见性标签（失败显示 `Visibility unavailable`）、Code/Issues/Pull requests/Pulse 页签、Watch/Fork/Star/New/Repository actions、操作失败 toast、归档横幅 |
| `frontend/src/features/repositories/BranchPicker.tsx` | 分支选择器（150ms 防抖搜索、loading/error/empty/`Retry branches`） |
| `frontend/src/features/repositories/RepositoryCodeView.tsx` | 代码浏览主视图：分支、文件列表/文件树、路径面包屑、目录选项菜单（Copy path / Copy permalink）、最新提交条、README 文档、元数据面板、Refresh、错误/空状态 |
| `frontend/src/features/repositories/FileTree.tsx` | 懒加载目录树（点击目录按需拉取、展开状态、搜索过滤、重试） |
| `frontend/src/features/repositories/FilePreview.tsx` | 文本/图片/不可预览文件展示，Markdown Preview/Source 切换，行数/非空行/大小元数据，Download file，复制路径/永久链接（带 toast） |
| `frontend/src/features/repositories/MetadataPanel.tsx` | About / Releases / Deployments / Activity / Contributors / Languages |
| `frontend/src/features/repositories/ReadmePanel.tsx` | README / AGENTS / Code of conduct / Contributing / License / Security 页签 |
| `frontend/src/features/repositories/MarkdownContent.tsx` | 轻量 Markdown 渲染（标题、列表、代码块、行内代码/粗体/链接） |
| `frontend/src/features/repositories/RepositoryCommitsView.tsx` | 提交历史：日期分组时间线、提交行、复制完整 hash、Load more、Refresh |
| `frontend/src/features/repositories/RepositoryCommitDetailView.tsx` | 提交详情：消息头、元数据行、文件侧栏、补丁 diff |
| `frontend/src/features/repositories/CommitAuthors.tsx` / `CommitMessage.tsx` | 作者叠放头像、`#N` PR/issue 引用链接 |
| `frontend/src/features/repositories/StandaloneRepositoryShell.tsx` | 顶层 `/code/*`、`/commits` 页面共用的仓库解析与外壳（加载/未登录/空/错误/未找到） |
| `frontend/src/features/repositories/dialogs/*` | `CreateRepoDialog`、`RepoVisibilityField`、`RepoAddFailureDialog`、`RepoInitDialog`、`RepoPicker`、`RepositoryColorPicker` |
| `frontend/src/features/repositories/ui.tsx` / `icons.tsx` / `format.ts` / `repositoryGroupColors.ts` | 按钮/标签/横幅/空状态/加载件/`SignInRequiredState`/`RepositoryEmptyState`、内联 SVG 图标、时间/字节/路径工具、分组颜色映射 |
| `frontend/src/pages/RepoLayoutPage.tsx` | `/:owner/:repo` 布局：加载/未登录/空/错误/未找到状态 + 头部 + `<Outlet context>` |
| `frontend/src/pages/RepoCodePage.tsx` | `/:owner/:repo` 的 index 与 `code/*` |
| `frontend/src/pages/RepoCommitsPage.tsx` | `/:owner/:repo/commits` |
| `frontend/src/pages/RepoCommitDetailPage.tsx` | `/:owner/:repo/commits/:sha` |
| `frontend/src/pages/CodePage.tsx` | 顶层 `/code/*`（通过 `?repo=owner/name` 选仓库，默认第一个仓库） |
| `frontend/src/pages/CommitsPage.tsx` | 顶层 `/commits`、`/commits/:sha` |
| `frontend/src/pages/GroupPage.tsx` | `/groups/:owner/:repo/:groupId` 分组页 |
| `frontend/src/pages/PreviewRepositoriesPage.tsx` | `/preview-repositories/:name` 预览仓库页 |

## 2. 后端命令与 GitHub REST 映射

所有命令经 `getGithubClient({ db })` 请求，自动使用 active GitHub account 的 token（`records` collection `accounts`，缺省回退 kv `accounts`）与 host（github.com 或 GHES），带 `Accept: application/vnd.github+json` / `X-GitHub-Api-Version` / `User-Agent`。无 token 时（包括空查询搜索、创建前校验）统一抛 `github_unauthorized`（`Sign in to GitHub to continue`）。

| 命令（含别名） | GitHub REST | 返回 |
|---|---|---|
| `list_repositories`、`repos_list` | `GET /user/repos?sort=updated&affiliation=owner,collaborator,organization_member` | `{ repositories: RepositorySummary[] }` |
| `get_repository`、`repos_get` | `GET /repos/{o}/{r}` | `RepositorySummary` |
| `get_repository_code` | `GET /repos/{o}/{r}` + `GET /commits/{ref}` 解析 revision + `GET /contents/{path}?ref=`；目录逐项 `GET /commits?path=&sha=&per_page=1` 取 lastCommit | `RepositoryCodeResult`（directory / file / empty） |
| `get_repository_commit_metadata` | `GET /commits?sha=&path=&per_page=1` | `RepositoryCommitMetadataResult` |
| `get_repository_file_paths` | `GET /git/trees/{sha}?recursive=1` | `{ paths, truncated }` |
| `get_repository_tree`、`repos_tree` | `GET /git/trees/{sha}?recursive=1` | `RepositoryTreeResult`（`{ path, mode, type, sha, size }`） |
| `get_repository_file`、`repos_file` | `GET /contents/{path}?ref=` base64 解码 | `RepositoryFileContentResult`（内容 + base64 + sha + isBinary） |
| `get_repository_commits`、`list_commits`、`repos_commits` | `GET /repos/{o}/{r}/commits?sha=&path=&per_page=20&page=` | `{ commits, nextCursor, commitSha, reference }` |
| `get_repository_commit`、`get_commit`、`repos_commit` | `GET /repos/{o}/{r}/commits/{sha}`（含 files patch 与 stats） | `RepositoryCommitDetail` |
| `search_repository_branches`、`list_branches`、`repos_branches` | `GET /repos/{o}/{r}/branches?per_page=100`（最多 3 页，default branch 置顶，`query` 过滤） | `string[]` |
| `get_repository_metadata` | `GET /repos/{o}/{r}` + `languages` + `releases?per_page=1` + `contributors` + `stats/contributors` + `deployments` + `GET /user/starred/{o}/{r}`，各自 `allSettled` 容错 | `RepositoryMetadata` |
| `get_repository_visibility` | `GET /repos/{o}/{r}` | `{ private, archived, archivedAt }` |
| `set_repository_starred` | `PUT/DELETE /user/starred/{o}/{r}` + 重取 repo | `{ starred, stars }`，广播 `repository_updated` |
| `set_repository_subscription` | `PUT/DELETE /repos/{o}/{r}/subscription` + 重取 repo | `{ subscription, watching }`，广播 `repository_updated` |
| `create_repository_from_path`、`create_repository_from_folder`、`create_repository_from_clone`、`create_repository`、`repos_create` | `POST /user/repos`（指定 org 时先 `GET /user` 判断，非本人则 `POST /orgs/{owner}/repos`） | `RepositorySummary`，广播 `repository_created` |
| `delete_repository` | `DELETE /repos/{o}/{r}`，删除本地 `records` 记录 | `{ deleted: true }`，广播 `repository_deleted` |
| `search_repositories`、`repos_search` | `GET /search/repositories?q=&per_page=&sort=&order=` | `{ totalCount, incompleteResults, repositories }` |
| `repos_add` | `GET /repos/{o}/{r}` 校验存在后写入 `records` collection `repositories`（仅记录，不做本地克隆） | `{ repository, added: true }` |
| `check_repository_access` | `GET /repos/{o}/{r}` | `{ status: 'accessible' }` |

- 所有命令用 `registry.has` 守卫注册，避免与其他模块重名。
- 错误码来自 `GithubApiError`：`github_unauthorized`、`github_forbidden`、`github_not_found`、`github_rate_limited`、`github_validation_failed`、`github_error`；路径/分支不存在沿用原版消息 `This path does not exist on the selected branch.` / `This branch does not exist in the repository.` / `Commit not found`。
- 空仓库（`commits` 抛出 409 `Git Repository is empty.` 或 repo 无提交）返回 `kind: 'empty'` 或空提交列表，不伪造提交。
- 文件预览：Contents API base64 解码为 UTF-8；图片扩展名返回 `{ kind: 'image', base64, mediaType }`；二进制/超 1 MB 返回 `{ kind: 'unavailable', reason }`。

## 3. 前端行为契约

- 三态：加载中显示 `RepositoryLoading`；错误按 `errorCode` 区分——`github_unauthorized`（或消息含 `Sign in to GitHub`）显示 `SignInRequiredState` 与 `Connect GitHub account` 按钮（跳转 `/settings?section=account`），其余显示后端错误消息（403/404/限流文案来自 GitHub）并提供 `Retry`；空列表显示 `No repositories yet` 空态与 `Refresh`。
- 刷新：`RepositoryCodeView` 与 `RepositoryCommitsView` 顶部均有 `Refresh` 按钮，仓库头部 `onRefreshMetadata` 与错误态 `Retry` 调用 `loadRepositories(true)`。
- 仓库标识大小写不敏感匹配（`findRepositoryBySlug`）；仓库不存在时布局显示 `Repository not found`。
- 代码页路径取自路由 splat；分支取自 `?ref=`，切换分支导航到 `.../code/<path>?ref=<branch>`，分支下拉通过 `search_repository_branches` 实时搜索。
- 目录按需加载：根目录来自 `get_repository_code`（`path=''`），子目录在树中展开时以根提交 `commitSha` 为上下文再请求。
- 文件查看：文本带行号；`.md`/`.markdown` 使用 `MarkdownContent` 渲染；README 面板同样按文档类型渲染；图片内联预览。
- 提交历史分页使用 `after` 游标（后端为页码字符串），`Load more` 按 sha 去重合并；提交详情展示文件侧栏与补丁 diff。
- 仓库切换器：`RepositoryHeader` 的 owner 按钮打开 `RepoPicker`（`Search repositories` / `No repositories found`，支持本地过滤，选中后跳转目标仓库代码页）；`CreateRepoDialog` 使用真实 `create_repository` 数据。
- 顶部仓库页签在布局层渲染一次（`RepositoryHeader`），子页面只渲染内容区，避免与 R14/R15 页面重复头部。
- 失败反馈：Star/Unstar 与 Watch 订阅失败通过 `showToast` 提示 `Could not star repository` / `Could not unstar repository` / `Could not update repository notifications`；复制路径/永久链接、文件下载、提交历史刷新手动均给出与原版一致的 toast 文案。
- `get_repository_visibility` 失败时头部显示 `Visibility unavailable`，不再凭摘要猜测可见性。
- 目录视图在路径面包屑行提供 `Directory options` 菜单（`Copy path` / `Copy permalink`）。

## 4. 验证

- `npx tsc --noEmit -p shared/tsconfig.json`、`-p backend/tsconfig.json`、`-p frontend/tsconfig.json`：T20 核对后三个项目均通过，无错误。
- Node 冒烟（临时脚本，内存 SQLite）：空库无 accounts 时 26 个命令全部抛 `github_unauthorized: Sign in to GitHub to continue`（含别名）；写入带 token 的 `accounts` 记录并替换 `globalThis.fetch` 为假 GitHub 服务器后：`list_repositories`/`get_repository`/`list_branches`(query)/`repos_tree`/`repos_file`(base64 解码)/`repos_commits`/`repos_commit`(files+patch)/`repos_search`/`repos_create`/`repos_add`/`get_repository_code`(根目录/文件/缺失路径)/`get_repository_commit_metadata`(latest 与 entry_paths)/`get_repository_file_paths`/`get_repository_metadata`/`get_repository_visibility`/`set_repository_starred`/`set_repository_subscription` 全部返回预期形状；空仓库（409 / 404 empty）返回 `kind: 'empty'` 与空提交列表。

## 5. 已知差异与简化

- 文件预览使用原始 `<pre>` 而非 Shiki 高亮；未实现按行选择与 `Copy line(s)` / `New session` 浮动工具栏；Diff 视图为简化行渲染（使用原版 `diff-row-add`/`diff-row-del` 类），未实现原版虚拟滚动与折叠命令。
- 未实现仓库侧栏拖拽调宽（`Resize repository sidebar`）与仓库页签管理（`New tab` / `Add repository tab`），也不含 `RemoteRepositoryLayout` 的 accountId 远程布局路由。
- 目录列表逐项请求 lastCommit（并发 6）；根目录很大时会发出较多 GitHub 请求，受 token 速率限制影响。
- 元数据面板省略 Agents 配置树；Deployments 仅显示环境名；活动图为简单柱状条而非原版 spark 组件。
- 仓库切换器在原版中为完整浮层 SelectPanel（支持跨账号分组、键盘虚拟滚动）；本还原在头部用 `RepoPicker` 浮层下拉替代，支持搜索过滤与切换，交互较原版简化但文案与类名对齐。
