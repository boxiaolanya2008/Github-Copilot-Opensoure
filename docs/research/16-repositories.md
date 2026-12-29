# 16 — 仓库与代码浏览（还原调研）

来源：`github-app-no-soure/files/github-exe-extracted/assets/` 下与仓库浏览相关的 chunk，只读分析；界面 class、文案、响应形状逐字对照原版。

## 1. 来源切片

| 源 chunk | 还原内容 |
|---|---|
| `RepositoryLayout-CYCzWjl6.js` | 仓库布局：按 `:owner/:repo` 查仓库；加载/错误/not found/非 Git 仓库/未关联 GitHub/无可用能力 六种状态；上下文 `{target, project, capabilities, repositoryVisibility}` |
| `RemoteRepositoryLayout-Ci5a3V8Z.js` | 远程（accountId）仓库布局：缺账号提示 `Repository not found` / `This GitHub repository account is no longer available. Search for the repository again.` |
| `RepositoryHeader-HvdQFXY4.js` | 仓库头部、可见性标签（`Public`/`Private`/` archive`/`Visibility unavailable`）、页签 `Code`/`Issues`/`Pull requests`/`Pulse`、Watch/Fork/Star/New/Repository actions、归档横幅、MCP/技能/元数据加载 |
| `RepositoryBreadcrumbNavigation-D___0dWj.js` | `owner / repo` 面包屑与仓库切换器（`Search repositories`、`No repositories found`） |
| `RepositoryCodeRoute-lOjWPMjw.js` | 代码页：分支选择、文件树侧栏、元数据侧栏（About/Agents/Releases/Deployments/Activity/Contributors/Languages）、仓库首页文件列表 + README、路径面包屑、文件预览、最新提交条、错误/空状态 |
| `RepositoryCommitsRoute-DEudHoHl.js` | 提交历史：按日期分组 `Commits on ...`、提交行（作者/coauthors、`committed`、短 sha、复制、Verified、Browse files）、`Loading commits…`、`Load more`、`History for <path>` |
| `RepositoryCommitRoute-qpaTkBNb.js` | 提交详情：提交标题+正文、作者/时间/PR/父提交/统计、文件列表 `Changed files`、diff 视图、`Commit details and diff` |
| `RepositoryReadme-DvlXb3kR.js` | 文件预览（Preview/Source、行操作、图片预览、下载）、README/AGENTS/Code of conduct/Contributing/License/Security 文档页签 |
| `RepositoryBranchPicker-B_CKqgBi.js` | 分支选择：`Find a branch`、`Branches could not be loaded.`、`No branches found.`、`Retry branches`、`repository-branch-loading` |
| `RepositoryCommitAuthors-Dhsoac2U.js` | 提交作者与共同作者头像叠放、`N people`、`and` / `, ` 连接、`Unknown author` |
| `RepositoryLoading-D7XHSAIs.js` | `data-testid="repository-loading"` + `Loading...` |
| `RepositoryNewIssueAction-DXMSeXXo.js` | 头部 `New issue` 动作（归 R15/R14 页面使用，本切片只还原按钮形态与文案） |
| `RepoPicker-CM_PD66F.js` | 仓库选择面板：搜索 `Search repositories`、`No repositories found`、`Create new repository…`、`Cloned`/`Already added`/`Start new session →` |
| `CreateRepoDialog-BcPtzoLw.js` + `projectRepositorySources-Cxoyjimu.js` | `Create new repository` 对话框：`Owner`、`Repository name`（占位 `my-project`）、`Description`（`(optional)`，占位 `A short description of your repository`）、`Add a README`（`Start the repository with an initial README file`）、`Create repository` / `Creating…` |
| `RepoVisibilityField-DCZseq-b.js` | `Visibility`、`Public`（`Anyone can see this repository`）、`Private`（`Only you can see this repository`） |
| `RepoAddFailureDialog-Pqfgsx3h.js` | 8 种添加失败原因映射与按钮（`Dismiss`/`Add account`/`Open accounts`/`Open health check`） |
| `RepoInitDialog-DYYSB93J.js` | `This folder is not a git repository`：`Cancel`、`Continue without git`、`Initialize git`、`Initialize and publish to GitHub` |
| `RepositoryColorPicker-7CA_Nksp.js` + `repositoryGroupMenuColors-DM4go_96.js` | 8 色 `Neutral/Green/Blue/Violet/Pink/Red/Orange/Yellow`、`Use <Color> repository color` |
| `RepositoryWorkItemsRoute-BLRVUaFG.js` / `RepositoryPulseRoute` | 仓库内 issues/pulls/pulse 子路由头部复用（页面归 R14/R15/R32） |
| `router-CRF5z5Cx.js` | 路由：`/:owner/:repo` 嵌套 `index→code`、`code/*`、`commits`、`commits/:sha`、`pulse`、`dashboards/:dashboardTabId`、`issues`、`pulls`；`/groups/:owner/:repo/:groupId`（AutomationGroupRoute）；`/preview-repositories/:name` 由布局项生成 |
| `AutomationGroupRoute-CYkduAcE.js` + `WorkflowGalleryRoute-ChdWe_7F.js` | 分组路由文案：`The group link is incomplete.`、`Group`、`Automations that work together in this group.`、`History`、`No runs yet`、`No visible automations` |

## 2. 原版 RPC 与响应形状（从 bundle grep）

| 命令 | 请求参数 | 响应 |
|---|---|---|
| `list_repositories` | `{}` | 仓库列表（本还原规范化为 `{ repositories }`） |
| `get_repository_code` | `{ github_owner, github_repo, github_account_id }` 或 `{ repository_id }` + `path`、`ref_name`、`commit_sha?`、`include_last_commit?` | `{ kind:'empty' }` 或 `{ kind:'directory', defaultBranch, reference, commitSha, repositoryUrl, truncated, entries[], latestCommit? }` 或 `{ kind:'file', ..., size, preview:{kind:'text'|'image'|'unavailable'} }` |
| `get_repository_commit_metadata` | 同上 + `commit_sha`、`path`、`entry_paths`、`include_latest_commit` | `{ latestCommit?, entries:[{path,lastCommit}] }` |
| `get_repository_file_paths` | 同上 + `ref_name` | `{ paths, truncated }` |
| `get_repository_commits` | 同上 + `reference`、`path?`、`after?` | `{ commits[], nextCursor, commitSha?, reference? }` |
| `get_repository_commit` | 同上 + `sha`、`workspace_id?` | `{ sha, message, committedAt, authorName, authorLogin, authorAvatarUrl, coauthors, parentCount, parentShas, pullRequestNumber, pullRequestBaseRef, signature, files[], stats }` |
| `search_repository_branches` | 同上 + `query` | `string[]` |
| `get_repository_metadata` | 同上 | `{ url, description, homepageUrl, hasIssuesEnabled, topics, stars, watching, forks, viewerHasStarred, viewerSubscription, license, release, releaseCount, deployments, activity, languages, languageBytes, contributors }` |
| `get_repository_visibility` | 同上 | `boolean` 或 `{ private, archived, archivedAt? }` |
| `set_repository_starred` | 同上 + `starred` | `{ starred, stars }` |
| `set_repository_subscription` | 同上 + `subscription` | `{ subscription, watching }` |
| `create_repository_from_path` / `create_repository_from_folder` / `create_repository_from_clone` | `{ name, description?, private?, is_private?, auto_init?, owner? }` | `RepositorySummary` |
| `delete_repository` | `{ repository_id }` | `{ deleted: true }` |
| `check_repository_access` | `{ workspace_id }` | `{ status: 'accessible' }` |

目标参数复用原版 helper（`useWebSocketTransport` 的 `xx`）：`projectId ? { repository_id } : { github_owner, github_repo, github_account_id }`。

## 3. 原版关键文案（逐字）

- 布局：`Repositories couldn't be loaded`、`Go home`、`Repository not found`、`This repository is no longer available. Choose another repository from the sidebar.`、`Repository pages unavailable`、`This repository is not a Git repository. Choose a Git repository from the sidebar.`、`This repository is not connected to a GitHub repository.`
- 头部：`Repository actions`、`Watch`、`Fork`、`Star`、`New`、`New project`、`New session`、`New chat`、`Add repository`、`Open on GitHub`、`Notifications`、`Participating and @mentions`、`All activity`、`Ignore`、`Copy repository link`、`Star repository`、`This repository was archived by the owner` / `. It is now read-only.`
- 代码页：`Latest commit`、`Latest commit could not be loaded. Refresh the repository to try again.`、`Some file commit details could not be loaded.`、`This folder is empty.`、`No files yet.`、`The file tree is unavailable.`、`This repository is empty`、`Files will appear here after the first commit is pushed to GitHub.`、`This branch doesn't exist`、`Go to default branch`、`This path isn't on this branch`、`Choose another branch, or go to the branch root to browse its files.`、`Repository files could not be loaded`、`Search files and folders`、`Copy path`、`Copy permalink`、`Directory options`、`Show all files`、`Show fewer files`、`Commit unavailable`、`No commits yet`、`Parent folder`、`Folder`/`File`/`Symbolic link`/`Submodule`、`History`
- 元数据：`About`、`No description, website, or topics provided.`、`Releases`、`No releases published.`、`Deployments`、`Activity`、`Commit activity is being calculated.`、`No activity in the past 6 months.`、`Contributors`、`Languages`、`Repository information could not be loaded`
- 提交历史：`Loading commits…`、`Commits couldn't be loaded`、`Retry`、`No commits found. Choose another branch to view its history.`、`Commits on <date>`、`committed`、`Verified`、`Copy commit hash <sha>`、`Copy full commit hash`、`Browse files at <sha>`、`Browse files at this commit`、`Load more`、`Couldn't load more commits: <error>. Try Load more again.`、`History for <path>`
- 提交详情：`Loading commit…`、`Commit couldn't be loaded`、`This commit has no file changes.`、`Changed files`、`No changed files`、`Commit details and diff`

## 4. T20 逐 chunk 核对与修正记录

核对方式：提取 `Repository*`/`Repo*` chunk 中的模板字符串字面量与 JSX class，与 `frontend/src/features/repositories/**`、`frontend/src/pages/Repo*` 等源码逐条比对。

已修正/补齐的差异：

- `RepositoryHeader-HvdQFXY4.js`：`get_repository_visibility` 失败时原版显示 outline 标签 `Visibility unavailable`（而非沿用摘要的 Public/Private）；Star/Unstar、订阅更新失败时 toast 标题为 `Could not star repository` / `Could not unstar repository` / `Could not update repository notifications`。已补齐。
- `RepositoryBreadcrumbNavigation-D___0dWj.js`：owner 不是普通链接，而是带 `aria-label="Repository owner"` 的仓库选择触发按钮，面板占位 `Search repositories`、空态 `No repositories found`、`popupClassName="w-80"`，选中后导航到目标仓库代码页。已在 `RepositoryHeader` 中用 `RepoPicker` 实现；`RepoPicker` 默认占位从 `Search repositories...` 改为 bundle 文案 `Search repositories`，并补上输入时的本地过滤。
- `RepositoryCodeRoute-lOjWPMjw.js`：目录视图（当前内容为 directory）在路径面包屑行右侧有 `Directory options` 菜单，含 `Copy path` / `Copy permalink`，toast 文案 `Copied repository path.` / `Could not copy the repository path.` / `Copied repository permalink.` / `Could not copy the repository permalink.`；文件树加载状态带 `aria-label="Repository files are loading."`。已补齐。
- `RepositoryReadme-DvlXb3kR.js`：Markdown 文件头提供 `Markdown view` 分段切换 `Preview` / `Source`；`Download file` 下载并 toast `File downloaded` / `Download failed`（失败兜底 `The file could not be downloaded.`）；图片加载失败显示 `This repository image cannot be previewed.`；文件元数据行 `data-testid="repository-file-metadata"` 展示 `Symbolic link · N lines (M loc) · <size>`；复制路径/链接 toast `Copied repository path.` / `Copied file link.` 及对应失败文案。已补齐。
- `RepositoryCommitsRoute-DEudHoHl.js`：手动 Refresh 成功后 toast `Commit history updated.`。已补齐。
- `RepoAddFailureDialog-Pqfgsx3h.js`、`RepoInitDialog-DYYSB93J.js`、`CreateRepoDialog-BcPtzoLw.js`、`RepoVisibilityField-DCZseq-b.js`、`RepositoryColorPicker-7CA_Nksp.js`、`RepositoryBranchPicker-B_CKqgBi.js`、`RepositoryCommitAuthors-Dhsoac2U.js`、`RepositoryLoading-D7XHSAIs.js`：文案、`aria-label` 与结构逐字一致，无需修改。

未还原（属于其他 chunk/子系统或交互依赖缺失）：

- `RepositoryHeader-HvdQFXY4.js` 中的仓库页签管理（`New tab`、`Add repository tab`、`Delete repository tab?` 等）与技能/MCP 安装提示属于页签栏/设置子系统，不在本切片。
- `RepositoryCodeRoute` 的 `Resize repository sidebar` 拖拽调宽、`Install instructions` / `Install plugin` 等属于设置与扩展子系统。
- `RemoteRepositoryLayout-Ci5a3V8Z.js` 的 accountId 远程布局：当前路由表仅挂载 `/:owner/:repo` 本地布局，未引入远程仓库账号维度。

## 5. 结论

原版仓库域的界面全部由 Tailwind 工具类 + 少量语义类（`diff-row-add`/`diff-row-del`）构成，原版 22 个 CSS 已包含这些工具类，因此还原时直接沿用原版 class 字符串即可命中样式，无需新造设计令牌。
