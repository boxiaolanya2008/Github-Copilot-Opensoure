# 11 — 工作区选择器（Workspace Picker）

`/new` 页面与 Composer 页脚共用的工作区/环境选择器：列出后端真实本地工作区、通过目录浏览器选择本机文件夹打开、
列出已登录 GitHub 账户的仓库并克隆为工作区；空态、错误与未登录态全部如实展示，不使用任何假工作区/假仓库。

## 文件

| 文件 | 职责 |
|---|---|
| `frontend/src/features/workspacePicker/index.tsx` | 模块导出（组件、API 助手、字符串、类型） |
| `frontend/src/features/workspacePicker/WorkspacePicker.tsx` | 下拉触发按钮、`list` / `folder` / `github` 三视图弹层与全部交互 |
| `frontend/src/features/workspacePicker/api.ts` | 命令封装与响应归一化：`list_workspaces`、`workspaces.open`、`workspaces.pickDirectory`、`list_repositories`、`list_accounts`，错误识别与 `prepareSettingsTab` |
| `frontend/src/features/workspacePicker/types.ts` | `PickerWorkspace`、`PickerDirectoryListing`、`PickerDirectoryChoice`、`PickerRepository`、`WorkspacePickerProps` |
| `frontend/src/features/workspacePicker/strings.ts` | 界面英文文案常量 `WORKSPACE_PICKER_STRINGS` 与设置页 tab 键/事件名；标题/空态/按钮文案对齐 bundle（`Where to work`、`Open folder`、`Select folder`、`GitHub repositories`、`Loading sessions…`、`Loading repositories`、`Loading folders`、`Cloning...`、`Repository cloned to this computer.`、未选择时触发按钮 `New session`） |
| `frontend/src/features/workspacePicker/README.md` | 模块说明与 props/命令表 |
| `frontend/src/pages/NewSessionPage.tsx` | `/new` 页面集成选择器、无模型配置提示、创建会话时传递工作区 |

相关：`backend/src/commands/workspaces.ts`（feat-10 真实工作区命令）、`shared/src/domain/workspaces.ts`、
`docs/subsystems/11-workspaces.md`（工作区视图与列表页）。

## 导出契约

```ts
WorkspacePicker({
  value,              // string | null，选中的 workspace id；null 显示 "No workspace selected"
  onChange,           // (workspaceId: string | null, workspace?: PickerWorkspace | null) => void
  className?,         // 追加在外层 relative 容器上的类名
  disabled?,          // 禁用触发按钮
  placement?,         // 'top' | 'bottom'，默认 'top'（在 composer 页脚向上展开）
  selectedWorkspace?, // PickerWorkspace | null，可选：在列表加载完成前渲染触发按钮标签
})
```

`PickerWorkspace = { id, name, path, isGit, branch, repoFullName }`。

其他导出：`WORKSPACE_PICKER_STRINGS`、`prepareSettingsTab(tab)`、`listPickerWorkspaces`、`openPickerWorkspaceByPath`、
`openPickerWorkspaceByRepository`、`pickDirectoryListing`、`listGithubRepositories`、`detectGithubAccount`、
`normalizePickerWorkspace`、`basenameOf`、`errorMessage`、`isGithubAuthError`。

## 后端命令

| 交互 | 命令 | 参数 | 处理 |
|---|---|---|---|
| 打开弹层 / 重试 | `list_workspaces` | `{ include_archived: false }` | 归一化 `path`/`displayPath`、`repositoryFullName`，过滤 archived |
| 选择已有工作区 | — | — | `onChange(id, workspace)` 并关闭弹层 |
| None 清除 | — | — | `onChange(null, null)` 并关闭弹层 |
| Open folder… 浏览 | `workspaces.pickDirectory` | `{ path? }` | 返回 `{ path, parent, roots, directories }`；多盘符时显示根切换 |
| Open folder… / Select folder | `workspaces.open` | `{ path }`（绝对路径） | 成功后 upsert 到列表、`onChange(workspace.id, workspace)` |
| GitHub repositories | `list_accounts` | `{}` | 存在 `github` / `github_enterprise_server` 账户即视为已登录 |
| 仓库列表 | `list_repositories` | `{}` | 归一化为 `fullName/name/owner/description/defaultBranch/isPrivate` |
| 选择仓库 | `workspaces.open` | `{ repoFullName, branch }` | 后端 clone 到 `~/.copilot-rebuild/workspaces/<owner>__<repo>`；超时 120s，过程中显示 `Cloning…` |
| Connect GitHub | — | — | `prepareSettingsTab('account')` 后 `navigate('/settings')` |

## 状态与行为

- 打开弹层时刷新工作区与 GitHub 登录状态；弹层由 `relative` 容器绝对定位，`z-context-menu`，点击外部或 `Escape` 关闭。
- 加载/错误/空三态：`Loading sessions…`；错误文本（`role="alert"`）+ `Retry`；`No sessions yet` + `Sessions you open will appear here.`（均取自 RecentWorkspacesView chunk）。
- 弹层顶部标题为 `Where to work`（normalize-workspace-type chunk）；弹层下方固定显示 `Open folder` 与 `GitHub repositories` 两个入口；未登录时后者右侧显示 `Connect GitHub`。
- `folder` 视图：返回按钮、绝对路径输入（回车或 `Open` 提交）、可浏览目录列表（`..` 上级、子目录进入、根按钮）、
  当前目录 `Select folder` 按钮；`workspaces.pickDirectory` 失败时仍可手动输入路径并打开。
- `github` 视图：未登录显示 `Connect GitHub` 与说明；已登录加载仓库列表，空/错误/加载三态；`github_unauthorized`
  类错误会自动切回未登录态；克隆错误（网络/无 token）在弹层内以 `role="alert"` 显示。
- 无任何内置/种子工作区或仓库，列表完全来自后端响应。

## NewSessionPage 集成

- 保留 `/new` 原布局（Invertocat、居中 composer、底部提示）。`MessageComposer` 通过 `footerStart` 渲染
  `<WorkspacePicker value={workspaceId} onChange={handleWorkspaceChange} selectedWorkspace={workspace} placement="top" />`；
  未选择时触发按钮显示 `New session`（`WORKSPACE_PICKER_STRINGS.noWorkspaceSelected`）。
- 模型列表：调用 `list_models`（兼容 feat-07 的 `LlmModelInfo`：`id/displayName/providerName` 与旧目录项
  `id/name/description`），过滤无效项后作为 `models` 传入 composer（无模型时不传递假模型数组）；随后调用
  `get_active_model` 并用 `extractActiveModelId` 解析，选中项优先为 active model（不在列表中时退回 `isDefault`/首项），
  以受控 `selectedModelId` + `onModelChange` 传给 composer，并在 `create_session` 中传 `model`/`model_id`。
- 无 LLM 配置判定：调用 `list_model_providers`，仅统计 `kind` 为 `openai`/`anthropic`、未被禁用且已配置密钥的提供方；
  无可用提供方或模型列表为空时显示 `No model provider configured. Add an API key in Settings → Model providers.`
  （`@shared/domain/llm` 的 `NO_MODEL_PROVIDER_MESSAGE`），附 `Open settings` 按钮（写入
  `localStorage['copilot:settings:active-tab'] = 'model-providers'` 并跳转 `/settings`）。若 `list_model_providers`
  不可用则退回按模型列表是否为空判定。
- 创建会话：`create_session` 传入 `cwd: workspace?.path ?? ''`、`workspaceId`、`workspace_id`，
  仓库工作区额外传 `repository_id: workspace.repoFullName`；导航到 `/chats/:id` 时在 `location.state` 中附带
  `{ initialPrompt, attachments, workspaceId, workspacePath }`，供会话页首条 `send_message` 继续携带 `workspaceId`。
- 失败时保留草稿并通过 `draftRestore` 重新挂载 composer，错误文本以 `role="alert"` 展示。

## 验证

- `npx tsc --noEmit -p frontend`：`workspacePicker/**` 与 `NewSessionPage.tsx` 零错误（仓库其他成员在途文件仍有各自错误）。
- 手工核对命令契约与 feat-10 `backend/src/commands/workspaces.ts`（`workspaces.open` 返回 `{ workspace }`，
  `workspaces.pickDirectory` 返回 `{ path, parent, roots, directories }`）及 feat-07 `shared/src/domain/llm.ts`
  （`list_models` 返回 `{ models: LlmModelInfo[] }`）一致。

## T15 对齐记录

- 原版 workspace/environment 选择器拆在 `normalize-workspace-type-B3pZQB2H.js`（触发按钮 `Workspace: ${label}`、`Where to work`、`New worktree`、`Current checkout`、`Checkout branch`、`Base branch`、`Keep current branch`、`Default comparison`、`Cloning...`、`Repository cloned to this computer.`）、`repository-picker-Jrrak9Kj.js`（`Select repository`、`Search repositories`、`No matching branches found`）、`DirectoryPickerTree-BA7qbKns.js`（`Filter files...`、`Search and filter files`、`New file`、`New folder`）与 `StartupPermissionPrompt-B3VSX06M.js`（`Open folder`、`Select folder`、`Cancel`）。
- `shared/src/domain/workspaces.ts` 新增对应常量：`WORKSPACE_WHERE_TO_WORK_LABEL`、`WORKSPACE_NEW_WORKTREE_LABEL`、`WORKSPACE_CURRENT_CHECKOUT_LABEL`、`WORKSPACE_CHECKOUT_BRANCH_LABEL`、`WORKSPACE_BASE_BRANCH_LABEL`、`WORKSPACE_KEEP_CURRENT_BRANCH_LABEL`、`WORKSPACE_DEFAULT_COMPARISON_LABEL`、`WORKSPACE_CLONED_TO_COMPUTER_TEXT`。
- 未逐字还原原版「worktree / 当前 checkout / 分支子菜单」三段式环境选择器：本重建的工作区选择器绑定真实本地目录与 GitHub 仓库克隆，保留 `list` / `folder` / `github` 三视图，仅将可见文案与无障碍标签对齐 bundle 原词。

## 已知事项 / 交接

- `MessageComposer`（feat-09 归属）若需在聊天页接入选择器，可直接
  `import { WorkspacePicker, type PickerWorkspace } from '@/features/workspacePicker'` 并放入 `footerStart`。
- 会话页（`frontend/src/pages/ChatDetailPage.tsx`，feat-08 归属）需读取 `location.state.workspaceId`
  并在 `send_message` 中传 `workspaceId`，本模块只负责在 `/new` 创建会话与跳转时携带该字段。
- 后端 `core.ts` 当前仍注册旧版 `list_models` / `list_model_providers`（含内置假模型与 `copilot` 占位 provider），
  在 feat-07 的 `backend/src/commands/providers.ts` 生效前，无模型判定按「无 openai/anthropic 提供方」显示配置提示。
- `docs/INDEX.md` 为自动生成索引，本子系统文档登记需由文档维护者运行 `node tools/audit-coverage.mjs --write-index`。
