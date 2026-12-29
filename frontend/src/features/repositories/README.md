# features/repositories

仓库与代码浏览领域模块：仓库布局、代码浏览、提交历史、提交详情、仓库头部与各类对话框。数据来自真实 GitHub REST 命令（见 `backend/src/commands/repositories.ts`），无演示数据。

## 文件

| 文件 | 作用 |
|---|---|
| `api.ts` | 仓库域 RPC 封装（向 `wsInvoke` 传递 `repository_id` 或 `github_owner/github_repo/github_account_id`） |
| `format.ts` | 路径构造（`codePath`、`commitsPath`、`commitPath`、`pullsPath`、`issuesPath`、`pulsePath`）、时间/字节/计数格式化、`#N` 引用解析 |
| `clipboard.ts` | 剪贴板写入 + 成功/失败 toast 提示 |
| `RepositoryHeader.tsx` | 仓库头部：仓库切换器面包屑、可见性标签（`Visibility unavailable`）、Code/Issues/Pull requests/Pulse 页签、Watch/Fork/Star/New/Repository actions、归档横幅 |
| `RepositoryCodeView.tsx` | 代码浏览主视图：分支选择、文件树/文件列表、路径面包屑、目录选项菜单、最新提交条、README 文档、元数据面板 |
| `RepositoryCommitsView.tsx` | 提交历史：日期分组时间线、提交行、复制 hash、Browse files、Load more、Refresh |
| `RepositoryCommitDetailView.tsx` | 提交详情：消息头、元数据行、文件侧栏、补丁 diff |
| `ReadmePanel.tsx` | README / AGENTS / Code of conduct / Contributing / License / Security 文档页签 |
| `MetadataPanel.tsx` | About / Releases / Deployments / Activity / Contributors / Languages |
| `FilePreview.tsx` | 文件预览：文本行号、Markdown Preview/Source 切换、图片预览、下载文件、Copy path/permalink |
| `FileTree.tsx` | 懒加载目录树（按需拉取、搜索过滤、重试） |
| `BranchPicker.tsx` | 分支选择器（防抖搜索、loading/error/empty/`Retry branches`） |
| `CommitAuthors.tsx` | 提交作者与共同作者头像叠放、`N people`、` and ` / `, ` 连接 |
| `CommitMessage.tsx` | 提交消息与 `#N` PR/issue 引用链接 |
| `MarkdownContent.tsx` | 轻量 Markdown 渲染 |
| `StandaloneRepositoryShell.tsx` | 顶层 `/code/*`、`/commits` 共用仓库解析与外壳 |
| `ui.tsx` | 按钮、图标按钮、标签、横幅、空态、加载件、头像 |
| `icons.tsx` | 内联 SVG 图标 |
| `repositoryGroupColors.ts` | 仓库分组 8 色映射 |
| `dialogs/CreateRepoDialog.tsx` | `Create new repository` 对话框 |
| `dialogs/RepoVisibilityField.tsx` | `Visibility` Public/Private 选择 |
| `dialogs/RepoAddFailureDialog.tsx` | 8 种添加失败原因与动作按钮 |
| `dialogs/RepoInitDialog.tsx` | `This folder is not a git repository` 对话框 |
| `dialogs/RepoPicker.tsx` | 仓库选择面板（搜索、空态、`Create new repository…`） |
| `dialogs/RepositoryColorPicker.tsx` | 8 色 `Use <Color> ...` 选择器 |

页面级组件位于 `frontend/src/pages/`：`RepoLayoutPage`、`RepoCodePage`、`RepoCommitsPage`、`RepoCommitDetailPage`、`CommitsPage`、`CodePage`、`GroupPage`、`PreviewRepositoriesPage`。共享类型与命令常量在 `shared/src/domain/repositories.ts`，store 在 `frontend/src/stores/repositoryStore.ts`。
