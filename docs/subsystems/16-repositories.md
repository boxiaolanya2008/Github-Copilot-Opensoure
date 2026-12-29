# 16 — 仓库与代码浏览子系统

负责成员：redo-16。还原 GitHub Copilot 桌面端的仓库布局、代码浏览、提交历史、提交详情、仓库分组与预览仓库页面。

## 1. 文件清单

| 路径 | 作用 |
|---|---|
| `shared/src/domain/repositories.ts` | 仓库域类型（`RepositorySummary`、`RepositoryCodeResult`、`RepositoryCommitDetail`、`RepositoryMetadata` 等）与命令常量 `REPOSITORY_COMMANDS`、颜色常量 |
| `backend/src/commands/repositories.ts` | 仓库命令实现；SQLite `records`（collection=`repositories`）存储与种子 |
| `frontend/src/stores/repositoryStore.ts` | 仓库列表 store（基于 `@/lib/store` 的 `createStore`/`useStore`），加载、创建、删除、Star/Watch 更新，服务端事件应用 |
| `frontend/src/features/repositories/api.ts` | 全部仓库 RPC 的 `wsInvoke` 封装（自动把 `RepositoryTarget` 转为 `repository_id` 或 `github_owner/github_repo/github_account_id`） |
| `frontend/src/features/repositories/RepositoryHeader.tsx` | 原版仓库头部：面包屑、可见性标签、Code/Issues/Pull requests/Pulse 页签、Watch/Fork/Star/New/Repository actions、归档横幅 |
| `frontend/src/features/repositories/BranchPicker.tsx` | 分支选择器（150ms 防抖搜索、loading/error/empty/`Retry branches`） |
| `frontend/src/features/repositories/RepositoryCodeView.tsx` | 代码浏览主视图：分支、文件列表/文件树、路径面包屑、最新提交条、README 文档、元数据面板、错误/空状态 |
| `frontend/src/features/repositories/FileTree.tsx` | 懒加载目录树（点击目录按需拉取、展开状态、搜索过滤、重试） |
| `frontend/src/features/repositories/FilePreview.tsx` | 文本/图片/不可预览文件展示，复制路径/永久链接 |
| `frontend/src/features/repositories/MetadataPanel.tsx` | About / Releases / Deployments / Activity / Contributors / Languages |
| `frontend/src/features/repositories/ReadmePanel.tsx` | README / AGENTS / Code of conduct / Contributing / License / Security 页签 |
| `frontend/src/features/repositories/MarkdownContent.tsx` | 轻量 Markdown 渲染（标题、列表、代码块、行内代码/粗体/链接） |
| `frontend/src/features/repositories/RepositoryCommitsView.tsx` | 提交历史：日期分组时间线、提交行、复制完整 hash、Load more |
| `frontend/src/features/repositories/RepositoryCommitDetailView.tsx` | 提交详情：消息头、元数据行、文件侧栏、补丁 diff |
| `frontend/src/features/repositories/CommitAuthors.tsx` / `CommitMessage.tsx` | 作者叠放头像、`#N` PR/issue 引用链接 |
| `frontend/src/features/repositories/StandaloneRepositoryShell.tsx` | 顶层 `/code/*`、`/commits` 页面共用的仓库解析与外壳 |
| `frontend/src/features/repositories/dialogs/*` | `CreateRepoDialog`、`RepoVisibilityField`、`RepoAddFailureDialog`、`RepoInitDialog`、`RepoPicker`、`RepositoryColorPicker` |
| `frontend/src/features/repositories/ui.tsx` / `icons.tsx` / `format.ts` / `repositoryGroupColors.ts` | 按钮/标签/横幅/空状态/加载件、内联 SVG 图标、时间/字节/路径工具、分组颜色映射 |
| `frontend/src/pages/RepoLayoutPage.tsx` | `/:owner/:repo` 布局：加载/错误/未找到状态 + 头部 + `<Outlet context>` |
| `frontend/src/pages/RepoCodePage.tsx` | `/:owner/:repo` 的 index 与 `code/*` |
| `frontend/src/pages/RepoCommitsPage.tsx` | `/:owner/:repo/commits` |
| `frontend/src/pages/RepoCommitDetailPage.tsx` | `/:owner/:repo/commits/:sha` |
| `frontend/src/pages/CodePage.tsx` | 顶层 `/code/*`（通过 `?repo=owner/name` 选仓库，默认第一个仓库） |
| `frontend/src/pages/CommitsPage.tsx` | 顶层 `/commits`、`/commits/:sha` |
| `frontend/src/pages/GroupPage.tsx` | `/groups/:owner/:repo/:groupId` 分组页 |
| `frontend/src/pages/PreviewRepositoriesPage.tsx` | `/preview-repositories/:name` 预览仓库页 |

## 2. 后端数据与命令

- 存储：表 `records`，collection=`repositories`，id=仓库 id（如 `octocat/hello-world`），data 为 `StoredRepository`（summary + files + commits + branches + metadata 字段）。
- 兼容 `backend/src/seed.ts` 写入的 summary-only 记录：读取时自动包装为最小可浏览仓库（README + 初始提交 + 默认分支），更新时保留原 id。
- 种子：`octocat/hello-world`（master，7 个文件、4 条提交、3 个分支）、`octocat/Spoon-Knife`（main，3 个文件、3 条提交、2 个分支）、`1Titan/1t-code`（main，5 个文件、3 条提交、2 个分支）。只补充缺失仓库，不重复写入。
- 注册命令（已存在则跳过，避免与其他模块冲突）：
  - 原版名：`list_repositories`、`get_repository_code`、`get_repository_commit_metadata`、`get_repository_file_paths`、`get_repository_commits`、`get_repository_commit`、`search_repository_branches`、`get_repository_metadata`、`get_repository_visibility`、`set_repository_starred`、`set_repository_subscription`、`create_repository_from_path`、`create_repository_from_folder`、`create_repository_from_clone`、`delete_repository`、`check_repository_access`
  - 契约别名：`repos_list`、`repos_get`、`repos_tree`、`repos_file`、`repos_commits`、`repos_commit`、`repos_branches`、`repos_create`
- 错误码：`not_found`、`bad_request`、`repository_name_taken`。分支不存在消息为原版 `This branch does not exist in the repository.`（前端据此显示 `This branch doesn't exist` 状态）。
- 写操作（star/watch/create/delete）通过 `broadcast` 推送 `repository_updated` / `repository_created` / `repository_deleted` 事件；前端布局与 store 应用这些事件。

## 3. 前端行为契约

- 仓库标识大小写不敏感匹配（`findRepositoryBySlug`）；仓库不存在时布局显示 `Repository not found`。
- 代码页路径取自路由 splat；分支取自 `?ref=`，切换分支导航到 `.../code/<path>?ref=<branch>`。
- 目录按需加载：根目录来自 `get_repository_code`（`path=''`），子目录在树中展开时以根提交 `commitSha` 为上下文再请求。
- 提交历史分页使用 `after` 游标（后端为偏移量），`Load more` 按 sha 去重合并。
- 顶部仓库页签在布局层渲染一次（`RepositoryHeader`），子页面只渲染内容区，避免与 R14/R15 页面重复头部。

## 4. 验证

- `npx tsc --noEmit -p shared/tsconfig.json`、`-p backend/tsconfig.json`、`-p frontend/tsconfig.json`：本模块文件无错误（backend 其他模块存在其他成员的既有错误，如 `voice.ts`、`workflows.ts`）。
- WebSocket 冒烟（临时 Node 脚本 + `ws`）：`list_repositories` 返回 6 个仓库（seed.ts 3 个 + 本模块 3 个）；`get_repository_code` 根目录/文件/错误分支、`get_repository_commits`、`get_repository_commit`、`search_repository_branches`、`get_repository_metadata`、`set_repository_starred` 均返回预期形状。
- 无头 Edge 截图验证（`scripts/screenshot.mjs` + 独立后端端口）：`/octocat/hello-world/code`（文件列表、最新提交、README、元数据侧栏）、`/code/src/hello.js`（文件树展开与文件预览）、`/commits`（日期分组时间线）、`/commits/<sha>`（提交详情与 diff）、`/code?ref=nope`（`This branch doesn't exist` 状态）、`/octocat/copilot-desktop/code`（兼容 seed.ts 记录）、`/groups/octocat/hello-world/demo-group`、`/preview-repositories/hello-world` 均正常渲染，无 Vite 报错遮罩。

## 5. 已知差异与简化

- 文件预览使用原始 `<pre>` 而非 Shiki 高亮；Diff 视图为简化行渲染（使用原版 `diff-row-add`/`diff-row-del` 类），未实现原版虚拟滚动与折叠命令。
- 元数据面板省略 Agents 配置树、Deployments 列表只渲染已有条目（种子为空）、活动图为简单柱状条而非原版 spark 组件。
- 仓库切换器在原版中为完整浮层 SelectPanel；本还原在头部使用 owner 链接 + 预览页 `RepoPicker` 下拉，交互较少但文案与类名对齐。
