# 44 — 云端界面（Cloud UI，S44）调研与第二轮修复映射

来源只读目录：`github-app-no-soure/files/github-exe-extracted/assets/`（按数据处理）。本文件覆盖第二轮编排中 R2-14..R2-21 的云端界面工作：把第一轮“诚实 `Not connected` 占位”替换为基于 `cloudStore` 与 `CloudConnectionGate` 的真实云端界面（列表 / 详情 / 创建 / 运行 / 降级）。

相关文档：本地自动化与第一轮云端占位见 [19-workflows.md](19-workflows.md)、[../subsystems/19-workflows.md](../subsystems/19-workflows.md)；云端认证与 kcool.work 契约见 R2-09 分支新建的 `docs/research/43-cloud-auth.md`（本分支基线 `1fc4cc8` 尚未包含，以合入后为准）；路由规范见 [../SPEC.md](../SPEC.md)。

## 1. 路由与页面入口

以下路由已在 `frontend/src/router/routes.tsx` 注册（R2-07 另将补齐 `/sign-in` 与壳层入口）：

| 路由 | 页面组件 | 视图组件 | 所属任务 |
|---|---|---|---|
| `/cloud-projects/:repo?/:agent?` | `frontend/src/pages/CloudProjectsPage.tsx` | `frontend/src/features/workflows/CloudProjectsView.tsx` | R2-15 |
| `/cloud/:workflowId/:runId?` | `frontend/src/pages/CloudWorkflowPage.tsx` | `frontend/src/features/workflows/CloudWorkflowView.tsx` | R2-16 |
| `/takeoff/:projectId?` | `frontend/src/pages/TakeoffPage.tsx` | `frontend/src/features/workflows/TakeoffProjectView.tsx` | R2-17 |
| `/dreaming/:accountId/:scope/:runId` | `frontend/src/pages/DreamingPage.tsx` | `frontend/src/features/workflows/DreamRunView.tsx` | R2-18 |
| `/projects/:projectId` | `frontend/src/pages/ProjectPage.tsx` | `frontend/src/features/workflows/ProjectShellView.tsx` | R2-19 |
| `/software-factories/*` | `frontend/src/pages/SoftwareFactoriesPage.tsx` | `frontend/src/features/softwareFactories/SoftwareFactoryView.tsx` | R2-20 |
| `/workflows`（含 `/workflows/:workflowId/runs/:runId?`、`/workflows/groups/*`） | `frontend/src/pages/WorkflowsPage.tsx` | `frontend/src/features/workflows/WorkflowsGallery.tsx`、`WorkflowRunView.tsx`、`CloudNotConnected.tsx` | R2-21 |

路径常量在 `frontend/src/router/paths.ts`：`cloudProjects`、`cloudWorkflow(workflowId, runId?)`、`softwareFactories`、`project(projectId)`、`takeoff`、`takeoffProject(projectId)`、`dreaming(accountId, scope, runId)`；`/sign-in` 由 R2-07 增加。

## 2. 原版 bundle chunk 对应

| 原版 chunk（估算大小） | 导出 / 符号 | 原版职责 | 重建落点 |
|---|---:|---|---|
| `CloudProjectView-C-q0QP4F.js`（40KB） | `/cloud-projects/:repo?/:agent?` 路由组件 | `new`（仓库多选 + 模板选择 + 创建）、`shared/:id`（共享项目权限提示）、`projects/:id`（项目视图），其余重定向 `/new` | `CloudProjectsView.tsx`、`ProjectShellView.tsx`（R2-15 / R2-19） |
| `CloudProjectSettingsView-D7n4OHC_.js`（91.7KB） | 项目设置视图 | Goal / Goal metrics / Memory / Repositories / Instructions / autonomy，含冲突与未保存提示 | 待实现（Settings 内未接入，属后续任务） |
| `CloudProjectsSettingsView-DKIUWqBb.js`（43.9KB） | Settings > Cloud Projects | GitHub 连接、环境、Connectors、默认 autonomy、`Set up your first project` | 待实现（S06 设置页未接入云端分区） |
| `CloudWorkflowRoute-otSrU9y2.js`（34.4KB） | `/cloud/:workflowId/:runId?` 路由组件 | 云自动化运行时间线、attention 提示、会话加载、未找到态 | `CloudWorkflowView.tsx`（R2-16） |
| `CloudComputerCanvas-CDjdFNjB.js`（9.3KB） | `CloudComputerCanvas` | 云端电脑实时画面/接管浮层（`Cloud Computer`、`Take control`、`Release control`、`Full screen`、`Reconnect`、`Live view of the Cloud Computer`、`Last frame of the Cloud Computer`、`Click anywhere to use the computer`、`Connecting input to the Cloud Computer. Release to cancel.`、`Return to watching the Cloud Computer.`、`Full screen isn't available right now.`） | 待实现（当前无实时画面数据源，标注待实现） |
| `TakeoffProjectView-mtJILCIT.js`（49.5KB） | `/takeoff/:projectId?` 路由组件 | 项目选择、停止提示与 Resume、agent 消息框、automations 列表、首次启动进度 | `TakeoffProjectView.tsx`（R2-17） |
| `TakeoffProjectAutonomySettings-DYK0w7-L.js`、`TakeoffFactoryAutonomyPicker-Cl8fTvze.js`（19KB） | autonomy 设置 | 项目/仓库级 Autonomy 与 Code shipping 文案与取值 | 待实现 |
| `DreamRunRoute-Bms-nIL9.js`（48KB）、`useDreamingView-CCc5lfBl.js`（50KB） | `/dreaming/:accountId/:scope/:runId` | Dreaming run 详情、Memory changes 过滤与分页、Outcome / Pull request | `DreamRunView.tsx`（R2-18） |
| `ProjectShell-Cz4Ek_qP.js`（131.9KB） | 项目壳层 | Project 会话面板、agent composer、pull requests/sessions pills、onboarding、connectors、code shipping | `ProjectShellView.tsx`（R2-19） |
| `ProjectTemplatePicker-DoM1ekLc.js`（85.3KB） | 模板选择对话 | 11 个项目模板与 onboarding 文案 | 待实现（创建流程可在 R2-15 中简化为名称/仓库表单） |
| `FactoryProposalPanelProvider-DVWmCxpL.js`（45.7KB）、`FactoryPromptComparison-BWlmTJBO.js` | 软件工厂提案面板 | Proposed improvements、Review improvement、Apply/Dismiss、Instructions diff | `frontend/src/features/softwareFactories/**`（R2-20，简化版；提案对比待实现） |
| `softwareFactoryPaths-C8FLt9g_.js`（0.9KB） | 路径常量 | `/software-factories/:automationId`、`/overview`、`/runs`、`/configuration`、`#proposal-review` | `SoftwareFactoryView.tsx`（R2-20） |
| `WorkflowGalleryRoute-ChdWe_7F.js`（241KB）、`WorkflowsView-BLZNlPnx.js`（30.3KB）、`WorkflowDialog-07MPUlPM.js`、`WorkflowRunRoute-Ci4fyoxX.js`、`WorkflowRunsList-CkRb1d7w.js`、`WorkflowTemplatesRoute-DHt8ictz.js` | 工作流画廊/对话框/运行/模板 | 本地与云端自动化总览、运行页、模板 | 第一轮已有 `WorkflowsGallery` / `WorkflowDialog` / `WorkflowRunView` / `TemplatesContent`；R2-21 补云端门禁与云工作流列表 |
| `useCloudProjects-D9Y38IBG.js`、`cloudProjectInbox-JCAY9VLq.js`、`cloudWorkflowToolOptions-CXS9P5s9.js`、`automationGroups-U4ddk6UG.js` | 云端数据辅助 | 项目 Needs you、云工具选项、运行错误码文案、分组 RPC | 对应数据由 `cloudStore` / 后端命令提供，前端辅助函数未逐一重建 |

## 3. 原版结构与文案依据（逐字取自 bundle）

- 云项目创建（`CloudProjectView`）：`Loading Cloud Projects…`、`Which repositories would you like to work on?`、`Which repository would you like to work on?`、`Choose one or more repositories`、`Choose one repository`、`Search GitHub repositories`、`Search for a GitHub repository by owner or name.`、`No repositories found. Try another owner or repository name.`、`Suggested repositories`、`Repositories`、`Create new repository...`、`Select a repository to continue.`、`Select at most 50 repositories.`、`Continue`；共享项目：`This project isn't shared with you`、`Only people who can write to every one of a shared project's repositories can open it.`、`Shared by @`、`Reading the cloud projects shared with you.`；错误：`Cloud Projects couldn't check your sign-in just now. Try again.`、`Cloud projects ran into a problem. Try again in a minute.`、`Couldn't create the cloud project. Try again.`、`Couldn't reach Cloud Projects. Check your connection and try again.`、`Couldn't load connected repositories. You can still search GitHub.`
- 云自动化（`CloudWorkflowRoute`）：`Cloud automation not found`、`This cloud automation may have been deleted or may not be available from one of your GitHub repositories.`、`Back to automations`、`This cloud automation hasn't run yet`、`Run automation`、`Refresh runs`、`Cloud automation run timeline`、`Cloud run`、`This automation needs attention`、`Suggested fix: `、`Critical`、`Warning`、`Run failed`、`Starting run`、`Loading cloud runs`、`Loading cloud run conversation`、`Loading cloud automation…`、`Cloud automation`、`More cloud automation actions`、`Enable`、`Disable`、`Copy link`、`Delete`、`Waiting for run events`、`Automation revision:`、`The conversation for this cloud run is no longer accessible.`、`Couldn't load cloud automation details: `、`Couldn't load cloud automation runs: `、`GitHub Actions billing help`
- 项目壳层（`ProjectShell` / `CloudProjectView` 其余文案）：`Project repositories`、`Sessions start only in these repositories.`、`Add repository`、`Detach from project`、`Instructions`、`Evolve agent`、`Restore`、`Overview`、`Project agent`、`Briefing the project's agent`、`Loading project`、`Choose autonomy and a repository before installing the template.`
- Takeoff（`TakeoffProjectView`）：`Loading project…`、`Go home`、`Project not found`、`This project is no longer available. Choose another project from the sidebar.`、`This project is stopped. Its agents and sessions don't run or take messages until you resume it.`、`Resuming…`、`Resume`、`Project agent`、`Project created`、`Starting your project's agent`、`Opening the chat`、`The first start can take a minute or two. Questions and decisions appear in Needs you.`、`Automations`、`Couldn't load this project's repositories, so their automations can't be shown.`、`No automations were found in the items checked.`、`This cloud project hasn't started yet`、`New cloud project`、`Message your project's agent`、`You can send a message once the session is ready`、`Preparing your draft...`、`Loading your conversation...`、`Cloud project`、`Not started yet`
- Dreaming（`DreamRunRoute` / `useDreamingView`）：`Dreaming`、`Personal`、`Repository customization`、`Code review customization`、`Memory curation`、`Dreaming run`、`Memory changes`、`Filter memory changes`、`All`、`Added`、`Updated`、`Removed`、`Memory ID`、`Copy memory ID`、`Copy memory ID copied`、`Load more changes`、`Loading memory details...`、`No captured memory changes.`、`No memory changes have been captured yet.`、`Changes proposed`、`No changes made`、`Run complete`、`Review the proposed changes in the pull request.`、`This run didn't need to make any changes.`、`View pull request`、`Run summary:`、`Dreaming run unavailable`、`Couldn't load this dreaming run. Check your account and repository access, then refresh.`、`Dreaming isn't available for this account or run.`、`This run is no longer in recent dreaming activity.`、`Loading dreaming run...`、`Back to Automations`
- 软件工厂（`FactoryProposalPanelProvider`）：`Proposed improvements`、`Improvements to review`、`Proposed by`、`View session`、`Full values`、`Current configuration`、`Review improvement`、`Apply improvement`、`Dismiss`、`Original`、`Current`、`Proposed`、`Improvement applied.`、`Improvement dismissed.`、`No improvements available.`、`Couldn't load improvements`
- 工作流画廊（`WorkflowGalleryRoute` / `WorkflowsView`）：`Automations`、`Templates`、`New automation`、`Groups`、`Dreaming`、`Find an automation`、`All statuses`、`Clear filters`、`Refresh automations`、`Loading automations...`、`Couldn't load automations`、`Try again`、`No automations found`、`No automations to show.`、`Last run:`、`No runs yet`
- 云端登录语境（R2-12 / R2-05 共用）：`Sign in with GitHub in browser`（R2-12 约定文案）、`Sign in`（跳转 `/sign-in`）；认证端点与错误码见 `docs/research/43-cloud-auth.md`。

## 4. 共享数据与状态契约

由 R2-09（`shared/src/domain/cloud.ts`，分支 `feat/r2-09-cloud-shared` commit `3f4e77b`）定义，前端通过 `@shared/domain/cloud` 引用：

- 常量：`CLOUD_AUTH_SCHEME='myapp'`、`CLOUD_AUTH_RETURN_URL='myapp://auth'`、`DEFAULT_CLOUD_API_BASE='http://kcool.work'`、`CLOUD_API_BASE_ENV='CLOUD_API_BASE'`、`CLOUD_WEB_AUTH_PATH='/index.php'`、`CLOUD_TOKEN_PATH='/api/token.php'`、`CLOUD_ME_PATH='/api/me.php'`；辅助函数 `resolveCloudApiBase`、`buildCloudUrl`、`buildCloudAuthUrl`。
- `CLOUD_COMMANDS`（camelCase key → snake_case wire 名，共 19 条）：认证类 `authStart/authComplete/authCancel/status/me/logout`（`cloud_auth_*`、`cloud_status`、`cloud_me`、`cloud_logout`）；数据类 `listProjects/createProject/getProject`、`listWorkflows/getWorkflow/startWorkflowRun`、`listTakeoffProjects/getTakeoffProject`、`listDreams/startDream`、`listFactories/createFactory/getFactory`。
- `CLOUD_EVENTS`：`cloud_auth_succeeded`、`cloud_auth_failed`、`cloud_auth_cancelled`、`cloud_status_changed`、`cloud_session_expired`。
- `CLOUD_ERROR_CODES`：`auth_cancelled`、`state_mismatch`、`ticket_expired`、`ticket_invalid`、`unauthorized`、`not_authenticated`、`invalid_response`、`network_error`、`timeout`、`cloud_unavailable`。
- 类型：`CloudUser` / `CloudAccount`、`CloudSession`、`CloudStatus`、`CloudAuthStartResult`、`CloudAuthCompleteInput/Result`、`CloudListQuery`、`CloudListResult<T>{items,source,total?}`、`CloudItemResult<T>{item,source}`、`CloudCreateProjectInput`、`CloudStartWorkflowRunInput`、`CloudStartDreamInput`、`CloudCreateFactoryInput`、`CloudTakeoffProject`、`CloudDreamRun`、`CloudFactory`；`CloudProject` / `CloudWorkflow` / `CloudWorkflowRun` 复用 `shared/src/domain/workflows.ts`。
- 约定：数据类命令响应统一 `{items, source}` 或 `{item, source}`，`source='local'` 表示 kcool.work 不可达时降级到本地 SQLite。

前端状态由 R2-14 的 `frontend/src/stores/cloudStore.ts` 提供：状态 `{status:'unknown'|'signed_out'|'signed_in'|'error', user, baseUrl, loading, error, projects, workflows, runs, takeoffProjects, dreams, factories}`，动作 `refreshStatus`、`completeAuth(ticket)`、`refreshMe`、`logout`、`loadProjects`/`createProject`、`loadWorkflows`/`startWorkflowRun`、`loadTakeoff`、`loadDreams`/`startDream`、`loadFactories`/`createFactory`；`bindCloudEvents` 监听云端事件；所有请求失败写入 `error` 且保持 UI 可用。公共组件位于 `frontend/src/features/cloud/`：`CloudConnectionGate`（未登录显示登录提示与跳转 `/sign-in` 的 `Sign in` 按钮，加载/错误态）、`CloudEmptyState`、`CloudLoading`、`CloudError`、`CloudCard`。

## 5. 当前重建代码与差异清单

R2-23 工作分支基线为 `1fc4cc8`（第一轮 T01–T30），本分支中云端相关文件现状：

| 文件 | 当前基线状态 | 差异 |
|---|---|---|
| `frontend/src/features/workflows/CloudProjectsView.tsx` | 5 行，渲染 `<CloudNotConnected title="Cloud Projects" />` | 无列表/搜索/创建/共享项目；R2-15 替换 |
| `frontend/src/features/workflows/CloudWorkflowView.tsx` | 5 行，渲染 `<CloudNotConnected title="Cloud automations" />` | 无运行时间线/运行详情/启动/启用停用；R2-16 替换 |
| `frontend/src/features/workflows/TakeoffProjectView.tsx` | 5 行，渲染 `<CloudNotConnected title="Takeoff" />` | 无项目列表/详情/Resume/自动机列表；R2-17 替换 |
| `frontend/src/features/workflows/DreamRunView.tsx` | 5 行，渲染 `<CloudNotConnected title="Dreaming" />` | 无运行列表/详情/内存变更；R2-18 替换 |
| `frontend/src/features/workflows/ProjectShellView.tsx` | 5 行，渲染 `<CloudNotConnected title="Cloud project" />` | 无项目头部/标签页/会话与工作流区块；R2-19 替换 |
| `frontend/src/features/softwareFactories/SoftwareFactoryView.tsx` | 5 行，渲染 `<CloudNotConnected title="Software factories" />` | 无工厂列表/创建/详情/提案；R2-20 替换 |
| `frontend/src/features/workflows/WorkflowsGallery.tsx` | 第一轮本地自动化画廊 + Cloud Not connected 说明 | 未接 `cloudStore` 与云端门禁；R2-21 补云端列表与门禁 |
| `frontend/src/features/workflows/CloudNotConnected.tsx` | 静态 Not connected 提示，仅 `Back to Automations` | R2-21 改为基于 `CloudConnectionGate` 或引导 `/sign-in` 的兼容导出 |
| `frontend/src/stores/cloudStore.ts` | 不存在 | 由 R2-14 新建 |
| `frontend/src/features/cloud/**` | 不存在 | 由 R2-14 新建 |
| `frontend/src/features/cloudAuth/**` | 不存在 | 由 R2-12 新建（`CloudBrowserLogin`、`deepLink.ts`） |
| `backend/src/commands/cloud.ts`、`cloudProjects.ts`、`backend/src/cloud/**`、`backend/src/cloudData/**` | 不存在（第一轮云命令统一抛 `cloud_not_connected`） | 由 R2-10 / R2-11 / R2-22 新建，提供 kcool.work 代理与本地 SQLite 降级 |
| `/sign-in` 路由 | `routes.tsx` 中无 `/sign-in` | 由 R2-07 注册，`SignInPage` 由 R2-05 新建 |

第一轮已存在且保留的部分：`WorkflowDialog`、`WorkflowRunView`、`TemplatesContent`、`workflowApi`、`workflowStore`（本地自动化，命令名 `list_workflows` 等，与云端 `cloud_*` 命令并行，不互相替代）。

## 6. 修复映射（R2-14..R2-21）

| 任务 | Worker | 文件（files_owned） | 目标实现 | 状态（本基线） |
|---|---|---|---|---|
| R2-14 | `wx-cloud-store` | `frontend/src/stores/cloudStore.ts`、`frontend/src/features/cloud/**`、`frontend/src/stores/README.md`、`frontend/src/features/cloud/README.md` | 云端状态 store（19 条命令封装、事件绑定、失败降级）+ `CloudConnectionGate` / `CloudEmptyState` / `CloudLoading` / `CloudError` / `CloudCard` | 待合并 |
| R2-15 | `wx-cloud-projects` | `frontend/src/features/workflows/CloudProjectsView.tsx`、`frontend/src/pages/CloudProjectsPage.tsx` | `/cloud-projects` 项目列表（名称、仓库/分支、状态、更新时间）、搜索/筛选、空/加载/错误重试、`New project` 创建表单；未登录用 `CloudConnectionGate` | 待合并 |
| R2-16 | `wx-cloud-workflow` | `frontend/src/features/workflows/CloudWorkflowView.tsx`、`frontend/src/pages/CloudWorkflowPage.tsx` | `/cloud/:workflowId/:runId?` 工作流元信息、运行历史、运行详情时间线/日志/状态徽标、启动运行（`startWorkflowRun`）、面包屑 | 待合并 |
| R2-17 | `wx-cloud-takeoff` | `frontend/src/features/workflows/TakeoffProjectView.tsx`、`frontend/src/pages/TakeoffPage.tsx` | `/takeoff/:projectId?` 项目列表/详情、阶段与操作、空/加载/错误重试 | 待合并 |
| R2-18 | `wx-cloud-dream` | `frontend/src/features/workflows/DreamRunView.tsx`、`frontend/src/pages/DreamingPage.tsx` | `/dreaming/:accountId/:scope/:runId` 运行列表/详情、scope 与状态、日志/阶段、启动新运行（`startDream`） | 待合并 |
| R2-19 | `wx-cloud-project` | `frontend/src/features/workflows/ProjectShellView.tsx`、`frontend/src/pages/ProjectPage.tsx` | `/projects/:projectId` 项目头部、标签页/概览、会话/工作流/运行区块、刷新与入口操作 | 待合并 |
| R2-20 | `wx-cloud-factories` | `frontend/src/features/softwareFactories/**`、`frontend/src/pages/SoftwareFactoriesPage.tsx` | `/software-factories/*` 工厂列表/创建/详情、运行与停止操作、空/加载/错误重试 | 待合并 |
| R2-21 | `wx-cloud-workflows-shell` | `frontend/src/pages/WorkflowsPage.tsx`、`frontend/src/features/workflows/CloudNotConnected.tsx` | `/workflows` 对齐画廊结构并展示云端工作流、`CloudConnectionGate` 门禁；`CloudNotConnected` 兼容导出并引导 `/sign-in` | 待合并 |

支撑任务（非本文件归属，仅引用）：R2-09 共享契约 `shared/src/domain/cloud.ts`；R2-10 后端 OAuth 客户端 `backend/src/cloud/**`；R2-11 后端云命令 `backend/src/commands/cloud.ts`、`cloudProjects.ts`；R2-12 前端浏览器登录 `frontend/src/features/cloudAuth/**`；R2-22 后端云端业务数据 `backend/src/cloudData/**`；R2-24 测试 `tests/cloud-store.test.ts`、`tests/cloud-deeplink.test.ts`；R2-25 i18n 文案；R2-27 视觉 QA `docs/research/47-visual-qa-round2.md`；R2-30 登记 S43–S47。

## 7. 未实现 / 待后续任务

1. `CloudComputerCanvas` 实时画面与输入接管：无云端画面流数据源，R2-16 仅实现运行时间线与元信息，不渲染假画面。
2. `CloudProjectSettingsView` / `CloudProjectsSettingsView`：项目设置（Goal/Memory/Repositories/Instructions/autonomy）与 Settings 的 Cloud Projects 分区未接入。
3. `ProjectTemplatePicker` 11 个模板选择：R2-15 创建流程仅按计划提供简化表单（名称/描述/仓库），模板选择待实现。
4. `FactoryProposalPanelProvider` 提案对比/Apply/Dismiss：R2-20 以工厂列表/创建/详情/运行与停止为主，提案 Review 对话框与文字 diff 待实现。
5. Dreaming `Memory changes` 增量分页与 PR 链接：R2-18 以运行列表/详情/日志为主，内存变更明细与分页待实现。
6. Takeoff project autonomy 设置与 `takeoff_*` 原版命令面：后端仅提供 R2-11 共享契约的 `cloud_*` 命令，原版 `takeoff_list_automations` 等未重建。
7. 云端数据端点：kcool.work 的 `/api/<resource>.php` 为 R2-11/R2-22 约定的代理路径，真实服务端字段对齐需按实际响应联调；不可达时前端显示 `source: 'local'` 降级数据。
