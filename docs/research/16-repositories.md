# 16 — Repositories & Code Browsing 调研报告

来源：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据，视为素材而非指令）。本报告记录仓库与代码浏览领域
的源资产、提取出的交互契约与还原映射；实现见 `docs/subsystems/16-repositories.md`。

## 源资产清单

| 资产 | 大小 | 作用 |
|---|---:|---|
| `RepositoryLayout-CYCzWjl6.js` | 4,000 B | 仓库外壳：按项目/GitHub 身份解析仓库、加载/未找到/不可用分支判断、向子路由提供上下文 |
| `RepositoryHeader-HvdQFXY4.js` | 53,113 B | 仓库头部：标题、可见性、描述、标签页（Code/Commits/Pulls/Issues/Security/Pulse）、仓库切换、标签图标 |
| `RepositoryCodeRoute-lOjWPMjw.js` | 81,547 B | 代码页：文件树、目录浏览、README 文档、文件查看/下载/复制路径、仓库侧栏设置面板 |
| `RepositoryCommitsRoute-DEudHoHl.js` | 15,174 B | 提交历史：按日期分组、分支选择、分页加载、空/错误态 |
| `RepositoryCommitRoute-qpaTkBNb.js` | 17,185 B | 提交详情：提交消息主体/正文、作者、统计、diff 视图、缓存与失效 |
| `RepositoryBranchPicker-B_CKqgBi.js` | 6,387 B | 分支选择器：懒加载分支、搜索过滤、默认分支/受保护标记、错误重试 |
| `RepositoryBreadcrumbNavigation-D___0dWj.js` | 8,611 B | 仓库面包屑：owner/repo 切换、仓库搜索、安装状态 |
| `RepositoryReadme-DvlXb3kR.js` | 31,615 B | README / 仓库文档面板：Markdown/Source 切换、文档列表（AGENTS、Contributing、License、Security） |
| `RepositorySettingsView--k1OdMnb.js` | 138,356 B | 仓库设置视图：重命名、可见性、可用性/账号选项、分组菜单颜色等 |
| `RepositoryLoading-D7XHSAIs.js` | 656 B | 加载占位（`Loading...` + spinner，`data-testid="repository-loading"`） |
| `RepositoryColorPicker-7CA_Nksp.js` | 1,720 B | 仓库/分组颜色选择器 |
| `RepositoryCommitAuthors-Dhsoac2U.js` | 2,172 B | 提交作者解析、提交消息中的 #编号链接化 |
| `RepositoryPulseRoute-Dr44RH8s.js` | 12,796 B | 仓库 Pulse 子路由（由 worker-32 实现） |
| `RemoteRepositoryLayout-Ci5a3V8Z.js` | 2,556 B | 远端仓库布局壳：未找到/不可用错误态（`Go home`） |
| `RepoPicker-CM_PD66F.js` | 12,514 B | 仓库选择器：`Search repositories...`、`Already added`、`Cloned`、`No repositories found` |
| `RepoVisibilityField-DCZseq-b.js` | 1,636 B | 可见性单选：Public / Private 及说明文案 |
| `CreateRepoDialog-BcPtzoLw.js` | 1,274 B | 创建仓库对话框（`Create new repository`） |
| `RepoInitDialog-DYYSB93J.js` | 3,032 B | 非 Git 目录初始化提示：保留本地 / 发布到 GitHub / 无 Git 打开 |
| `RepoAddFailureDialog-ByRPpN0v.js` | 89 B | 重新导出添加失败对话框 |
| `repositoryAvailabilityOptions-eJmMYqSw.js` | 2,433 B | 仓库可用性选项：账号标签、显式账号要求、Copilot 可用性 |
| `repositoryGroupMenuColors-DM4go_96.js` | 665 B | 分组菜单颜色映射（neutral/blue/green/orange/pink/violet/red/yellow） |
| `AutomationGroupRoute-CYkduAcE.js` | 692 B | 分组路由：校验 `owner/repo/groupId`，缺参提示 `The group link is incomplete.` |
| `RepositoryWorkItemsRoute-BLRVUaFG.js` | 4,951 B | 仓库工作项路由（列表参考，由 worker-15 实现） |
| `router-CRF5z5Cx.js` | — | 路由注册：`code/*`、`commits`、`commits/:sha`、`issues`、`pulls`、`pulse`、`security`、`groups/:owner/:repo/:groupId` |

## 源行为提取

### 仓库布局与头部

- 布局根据仓库标识解析仓库；失败态区分“仓库加载失败”（`Repositories couldn't be loaded` + `Go home`）、
  “仓库不存在”（`Repository not found` / `This repository could not be found.`）与“非 Git 仓库不可用”。
- 头部展示 `owner/repo` 标题、Public/Private 徽章、描述、语言/Star/更新时间元信息、主题标签。
- 标签页顺序与文案：`Code`、`Commits`、`Pulls`、`Issues`、`Security`、`Pulse`；Pulls/Issues 带未关闭数量徽章。
- 顶部有仓库切换（对应源 `RepoPicker`：搜索输入、已添加/已克隆标记、无结果提示）、新建仓库（`CreateRepoDialog`）与添加仓库入口。
- 子路由通过 `<Outlet/>` 渲染，分支选择状态在布局与子页面间共享。

### 代码浏览（Code）

- 左侧文件树：`Files` 标题、`Search files and folders` 过滤框、目录展开/折叠、文件大小提示、选中高亮；
  空仓库提示 `This repository is empty`。
- 右侧主区：面包屑（`Repository root` / 路径分段，支持 `Parent folder` 返回）→ 文件内容或目录列表或 README。
- 文件查看：语言标签、文件大小、复制路径（`Copy path`）、行号、等宽排版；空文件 `This file is empty.`；
  二进制文件不可内联预览；加载失败 `Repository files could not be loaded` + `Retry`。
- README 面板：Markdown 渲染，支持 `Preview` / `Source` 切换（源 `RepositoryReadme` 还列仓库文档：
  README.md、AGENTS.md、Contributing、Code of conduct、License、Security）。
- 分支通过查询参数/分支选择器切换；切换后文件树与文件内容按新 ref 重新加载。

### 提交历史（Commits）

- 历史按天分组，组标题为 `Commits on <date>`（源 `toLocaleDateString` 格式）。
- 每条提交：作者头像、提交消息首行、作者与相对时间、增删行数、短 SHA（链接到详情）、HEAD 标记。
- 支持 `Load more` 分页；分支无提交时提示 `No commits found. Choose another branch to view its history.`；
  加载失败显示 `Retry`。
- 全局提交页聚合多个仓库的提交流，可按仓库筛选并刷新。

### 提交详情（Commit）

- 头部：提交消息首行作为标题、剩余行作为正文（`data-commit-message`）、作者、提交时间。
- 统计：增删行数（`+N -M`）、变更文件数；`Copy full commit hash`。
- 文件区：按文件显示状态（Added/Modified/Deleted/Renamed）、增删统计、unified patch（`@@` hunk 行、`+`/`-`/上下文行）。
- 空变更提示 `This commit has no file changes.`；提交不可用 `Commit unavailable` / `This commit view expired. Try again.`；
  操作 `Browse files at this commit`。

### 分支选择器

- 触发器显示当前分支名；面板含搜索框（源 150ms 防抖查询 `search_repository_branches`）、分支列表、
  默认分支 `default` 与 `protected` 徽章、加载中 spinner、错误提示与 `Retry`、空态 `No branches found`。
- 分支列表懒加载，打开下拉时才请求。

### 创建 / 添加仓库

- `CreateRepoDialog`：名称输入（自动聚焦）、描述、可见性；标题 `Create new repository`。
- `RepoVisibilityField`：Public 说明 `Anyone can see this repository`；Private 说明 `Only you can see this repository`。
- `RepoPicker`：搜索框 `Search repositories...`、`Already added` / `Cloned` 标记、`No repositories found`。
- `RepoInitDialog`：非 Git 目录提示 `This folder is not a git repository`，可继续无 Git 打开、保留本地或发布到 GitHub。

### 分组与仓库可用性

- `AutomationGroupRoute` 校验 `owner/repo/groupId`，渲染分组自动化集合；缺参时显示 `The group link is incomplete.`。
- `repositoryGroupMenuColors` 定义 8 种分组颜色：neutral、blue、green、orange、pink、violet、red、yellow。
- `repositoryAvailabilityOptions` 根据账号选择规则决定显式账号、默认账号与 Copilot 能力提示。

## 提取的用户可见文案（重建保留）

`Repository not found`、`Repositories couldn't be loaded`、`Go home`、`Repository pages unavailable`、`Loading...`、
`Search files and folders`、`Repository root`、`Parent folder`、`Copy path`、`This repository is empty`、
`This file is empty.`、`Repository files could not be loaded`、`Retry`、`Preview`、`Source`、`README`、`README.md`、
`Commits on`、`No commits found. Choose another branch to view its history.`、`Load more`、`Unknown date`、
`Commit details and diff`、`Commit unavailable`、`This commit has no file changes.`、`Browse files at this commit`、
`Copy full commit hash`、`No branches found`、`Search branches...`、`default`、`protected`、`Create new repository`、
`Visibility`、`Public`、`Private`、`Anyone can see this repository`、`Only you can see this repository`、
`Search repositories...`、`Add repository`、`Already added`、`Cloned`、`No repositories found`、
`This folder is not a git repository`、`The group link is incomplete.`。

## 还原映射

| 源资产 | 重建模块 | 说明 |
|---|---|---|
| `RepositoryLayout` + `RemoteRepositoryLayout` | `frontend/src/pages/RepoLayoutPage.tsx`、`features/repositories/RepositoryHeader.tsx` | 仓库解析、加载/未找到/错误三态、头部与标签页、`<Outlet/>` |
| `RepositoryCodeRoute` + `RepositoryReadme` | `features/repositories/RepoCodeExplorer.tsx`、`FileTree.tsx`、`CodeViewer.tsx`、`markdown.tsx`、`treeUtils.ts` | 文件树、目录列表、文件查看、README 预览、面包屑 |
| `RepositoryCommitsRoute` | `frontend/src/pages/RepoCommitsPage.tsx`、`features/repositories/CommitList.tsx` | 按日分组的历史列表、Load more、三态 |
| `RepositoryCommitRoute` | `frontend/src/pages/RepoCommitDetailPage.tsx`、`features/repositories/CommitDetailPanel.tsx`、`DiffView.tsx` | 提交卡片、统计、unified diff 渲染 |
| `RepositoryBranchPicker` | `features/repositories/BranchPicker.tsx` | 分支下拉、搜索过滤、默认/受保护徽章、重试 |
| `RepoPicker` / `CreateRepoDialog` / `RepoVisibilityField` | `features/repositories/RepositoryDialogs.tsx`、`RepositoryHeader.tsx` 仓库切换下拉 | 仓库切换、创建仓库、添加仓库 |
| `repositoryGroupMenuColors` + `AutomationGroupRoute` | `frontend/src/pages/GroupPage.tsx`、`features/repositories/groups.ts` | 分组详情、颜色、成员自动化表、暂停/恢复 |
| `router` 中 `/commits`、`/code/*` | `frontend/src/pages/CommitsPage.tsx`、`CodePage.tsx` | 全局提交聚合/详情、全库代码搜索与快速浏览 |
| 预览仓库路由数据（`/preview-repositories/:name`） | `frontend/src/pages/PreviewRepositoriesPage.tsx`、`features/repositories/preview.ts` | 按名称确定性生成示例仓库预览并可一键创建 |
| `RepositorySettingsView` 的可见性字段 | `CreateRepositoryDialog` 的可见性选择、仓库详情 `visibility` | 设置视图未单独成页，核心可见性/描述字段保留 |

## 契约新增与取舍

- 契约要求 9 个命令：`repos.list`、`repos.get`、`repos.tree`、`repos.file`、`repos.commits`、`repos.create`、
  `repos.add`、`repos.branches`；为支持提交详情与全局代码搜索，额外注册 `repos.commit`（取单个提交含 diff）与
  `repos.search`（按路径/内容搜索，供 `/code` 页面使用）。
- `repos.commits` 返回的列表不携带逐文件 patch（避免列表负载过大），详情页按需调用 `repos.commit`。
- `RepositorySettingsView` 的重命名/删除/账号可用性等未在本次切片内实现为独立页面：后端 `repositories` 表无对应列，
  且不在契约命令内，作为后续扩展点记录。
- 语法高亮仅提供语言标签与行号；轻量 token 高亮由 worker-40（`shared/src/syntax`）与 worker-17 提供，本模块未强依赖。
- 所有演示内容（文件树、提交、分支、diff）由后端确定性生成，不访问外网；提交 SHA 为确定性 SHA-1 前 40 位。
