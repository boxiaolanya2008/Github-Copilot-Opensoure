# 子系统 44 — 云端界面（Cloud UI）

第二轮编排 R2-14..R2-21 的云端页面子系统：用 `cloudStore`（R2-14）与共享契约 `@shared/domain/cloud`（R2-09）替换第一轮的 `CloudNotConnected` 占位，使 `/cloud-projects`、`/cloud/:workflowId/:runId?`、`/takeoff`、`/dreaming`、`/projects/:projectId`、`/software-factories`、`/workflows` 具备登录门禁、列表/详情/创建/运行与本地降级能力。

调研与文案依据见 [../research/44-cloud-ui.md](../research/44-cloud-ui.md)；本地自动化见 [19-workflows.md](19-workflows.md)；云端认证契约见 R2-09 分支的 `docs/research/43-cloud-auth.md`。

## 边界

- 属于本子系统：云端状态与公共门禁组件、7 个云端路由页面/视图、`CloudNotConnected` 兼容壳层。
- 不属于本子系统：本地自动化执行引擎（`backend/src/commands/workflows.ts`、`workflowStore`，见 S19）；云端 OAuth 客户端与后端命令实现（`backend/src/cloud/**`、`backend/src/commands/cloud*.ts`、`backend/src/cloudData/**`，见 R2-10/R2-11/R2-22 及 `docs/subsystems/43-cloud-auth.md`）；独立登录页 `/sign-in`（R2-05/R2-07，见 `docs/subsystems/45-auth-pages.md`）；i18n 词条（R2-25）。

## 文件清单

当前基线 `1fc4cc8` 已有（第一轮占位/本地自动化）：

| 路径 | 当前作用 |
|---|---|
| `frontend/src/features/workflows/CloudNotConnected.tsx` | 云功能统一占位组件：`Not connected` 徽标、标题、`CLOUD_NOT_CONNECTED_MESSAGE`、`Back to Automations` 链接 |
| `frontend/src/features/workflows/CloudProjectsView.tsx` | 渲染 `<CloudNotConnected title="Cloud Projects" />` |
| `frontend/src/features/workflows/CloudWorkflowView.tsx` | 渲染 `<CloudNotConnected title="Cloud automations" />` |
| `frontend/src/features/workflows/TakeoffProjectView.tsx` | 渲染 `<CloudNotConnected title="Takeoff" />` |
| `frontend/src/features/workflows/DreamRunView.tsx` | 渲染 `<CloudNotConnected title="Dreaming" />` |
| `frontend/src/features/workflows/ProjectShellView.tsx` | 渲染 `<CloudNotConnected title="Cloud project" />` |
| `frontend/src/features/softwareFactories/SoftwareFactoryView.tsx` | 渲染 `<CloudNotConnected title="Software factories" />` |
| `frontend/src/features/workflows/WorkflowsGallery.tsx`、`WorkflowRunView.tsx`、`WorkflowDialog.tsx`、`TemplatesContent.tsx`、`workflowApi.ts`、`workflowStore.ts` | 本地自动化画廊/运行/新建/模板与 WS 封装（S19，保留） |
| `frontend/src/pages/CloudProjectsPage.tsx`、`CloudWorkflowPage.tsx`、`TakeoffPage.tsx`、`DreamingPage.tsx`、`ProjectPage.tsx`、`SoftwareFactoriesPage.tsx`、`WorkflowsPage.tsx` | 路由页面壳，转交上述视图组件 |
| `frontend/src/router/routes.tsx`、`frontend/src/router/paths.ts` | 7 条云端路由与路径常量（`/sign-in` 由 R2-07 加入） |

R2-14..R2-21 新增/替换（分支待合并，合入后以下文件为准）：

| 路径 | 所属任务 | 目标作用 |
|---|---|---|
| `frontend/src/stores/cloudStore.ts` | R2-14 | 云端状态 store：`status/user/baseUrl/loading/error/projects/workflows/runs/takeoffProjects/dreams/factories` 与动作 `refreshStatus`、`completeAuth`、`refreshMe`、`logout`、`loadProjects`/`createProject`、`loadWorkflows`/`startWorkflowRun`、`loadTakeoff`、`loadDreams`/`startDream`、`loadFactories`/`createFactory`；`bindCloudEvents` 订阅 `cloud_*` 事件；失败写 `error` 不崩 UI |
| `frontend/src/features/cloud/CloudConnectionGate.tsx` | R2-14 | 登录门禁：未登录显示提示与跳转 `/sign-in` 的 `Sign in` 按钮；加载/错误态；`<CloudConnectionGate>{children}</CloudConnectionGate>` |
| `frontend/src/features/cloud/CloudEmptyState.tsx`、`CloudLoading.tsx`、`CloudError.tsx`、`CloudCard.tsx`、`index.ts`、`README.md` | R2-14 | 公共云端 UI 基础件与 barrel 导出 |
| `frontend/src/features/workflows/CloudProjectsView.tsx`、`frontend/src/pages/CloudProjectsPage.tsx` | R2-15 | `/cloud-projects` 项目列表、搜索/筛选、创建表单（`createProject`）、加载/错误/空态，门禁接入 |
| `frontend/src/features/workflows/CloudWorkflowView.tsx`、`frontend/src/pages/CloudWorkflowPage.tsx` | R2-16 | `/cloud/:workflowId/:runId?` 元信息、运行历史、运行详情时间线/日志/状态、启动运行（`startWorkflowRun`）、面包屑 |
| `frontend/src/features/workflows/TakeoffProjectView.tsx`、`frontend/src/pages/TakeoffPage.tsx` | R2-17 | `/takeoff/:projectId?` 项目列表/详情、阶段与动作、空/加载/错误重试 |
| `frontend/src/features/workflows/DreamRunView.tsx`、`frontend/src/pages/DreamingPage.tsx` | R2-18 | `/dreaming/:accountId/:scope/:runId` 运行列表/详情、scope/状态、日志、启动新运行（`startDream`） |
| `frontend/src/features/workflows/ProjectShellView.tsx`、`frontend/src/pages/ProjectPage.tsx` | R2-19 | `/projects/:projectId` 项目头部、标签页/概览、会话/工作流/运行区块、刷新与入口操作 |
| `frontend/src/features/softwareFactories/**`、`frontend/src/pages/SoftwareFactoriesPage.tsx` | R2-20 | `/software-factories/*` 工厂列表/创建/详情、运行/停止、空/加载/错误重试 |
| `frontend/src/pages/WorkflowsPage.tsx`、`frontend/src/features/workflows/CloudNotConnected.tsx` | R2-21 | `/workflows` 对齐画廊结构并展示云端工作流；`CloudNotConnected` 改为基于 `CloudConnectionGate` 或兼容导出并引导 `/sign-in` |

## 依赖

- 共享契约：`shared/src/domain/cloud.ts`（`CLOUD_COMMANDS`、`CLOUD_EVENTS`、`CLOUD_ERROR_CODES`、`CloudProject`/`CloudWorkflow`/`CloudWorkflowRun`/`CloudTakeoffProject`/`CloudDreamRun`/`CloudFactory`、`CloudListResult<T>{items,source}`、`CloudItemResult<T>{item,source}`）与 `shared/src/domain/workflows.ts`（`CLOUD_NOT_CONNECTED_MESSAGE` 等）；前端经 `@shared/domain/cloud` 引用。
- 状态与门禁：`@/stores/cloudStore` 的 `useCloudStore` / `cloudStore`；`@/features/cloud` 的 `CloudConnectionGate`、`CloudEmptyState`、`CloudLoading`、`CloudError`、`CloudCard`。
- 协议：`wsInvoke`（`@/protocol/client`）调用 19 条 `cloud_*` 命令；`:workflowId`、`:runId`、`:projectId`、`:accountId/:scope/:runId` 通过 `react-router-dom` `useParams` 读取。
- 登录：未登录统一跳/引导 `/sign-in`（R2-05 页面、R2-07 路由与壳层入口）；浏览器云端登录组件 `CloudBrowserLogin` 位于 `frontend/src/features/cloudAuth/**`（R2-12）。
- 后端：R2-10/R2-11/R2-22 提供 `cloud_*` 命令，优先代理 kcool.work（默认 `http://kcool.work`，`CLOUD_API_BASE` 可覆盖），不可达时使用本地 SQLite records 并返回 `source: 'local'`。
- 样式：沿用原版 CSS 工具类与 `surface-floating` 等既有表面类，未新增主题令牌。

## 路由与登录门禁

| 路径 | 页面 | 未登录行为 | 已登录行为 |
|---|---|---|---|
| `/cloud-projects/:repo?/:agent?` | `CloudProjectsPage` → `CloudProjectsView` | `CloudConnectionGate` 提示 + `Sign in` → `/sign-in` | 加载/展示项目列表，支持创建（`cloud_create_project`）、空/错误重试；`source:'local'` 时仍可展示本地降级数据 |
| `/cloud/:workflowId/:runId?` | `CloudWorkflowPage` → `CloudWorkflowView` | 同上 | 加载工作流与运行历史（`cloud_list_workflows` / `cloud_get_workflow`），启动运行（`cloud_start_workflow_run`），无记录显示空/未找到态 |
| `/takeoff/:projectId?` | `TakeoffPage` → `TakeoffProjectView` | 同上 | 加载 Takeoff 项目列表/详情（`cloud_list_takeoff_projects` / `cloud_get_takeoff_project`），展示阶段与操作 |
| `/dreaming/:accountId/:scope/:runId` | `DreamingPage` → `DreamRunView` | 同上 | 加载运行列表/详情（`cloud_list_dreams`），启动运行（`cloud_start_dream`） |
| `/projects/:projectId` | `ProjectPage` → `ProjectShellView` | 同上 | 加载项目详情（`cloud_get_project`）与概览区块，支持刷新与跳转工作流/会话 |
| `/software-factories/*` | `SoftwareFactoriesPage` → `SoftwareFactoryView` | 同上 | 加载工厂列表（`cloud_list_factories`）、创建（`cloud_create_factory`）、详情（`cloud_get_factory`） |
| `/workflows` | `WorkflowsPage` → `WorkflowsGallery` | 本地自动化保持可用；云端区块经 `CloudConnectionGate` 引导 `/sign-in` | 本地与云端工作流（`cloud_list_workflows`）并列/筛选展示，`CloudNotConnected` 不再作为死路 |

门禁判定由 `cloudStore.status` 驱动：`unknown` 先 `refreshStatus`（`cloud_status`）；`signed_out` 或 `error`（含未认证）渲染登录提示；`signed_in` 渲染子内容。所有列表/详情请求失败时写 `error` 并提供 `Try again` / `Retry` 重试，不因单个命令失败使整个页面崩溃。

## 验收标准

1. 未登录访问 7 条路由：显示 `CloudConnectionGate`（含 `Sign in` 按钮），点击跳转 `/sign-in`；不再只显示第一轮的 `Not connected` 死路；`/workflows` 的本地自动化仍可用。
2. 登录后（通过 `/sign-in` 的 `CloudBrowserLogin` 完成 `cloud_auth_complete` 或 `cloud_status` 返回已认证）：
   - `/cloud-projects` 加载项目列表并可创建项目，空态/加载态/错误重试可用；
   - `/cloud/:workflowId/:runId?` 加载工作流与运行历史，可启动运行并展示运行详情时间线/日志/状态；
   - `/takeoff` 加载项目列表与详情，展示阶段/任务与操作；
   - `/dreaming/:accountId/:scope/:runId` 加载运行列表/详情并支持启动新运行；
   - `/projects/:projectId` 展示项目头部与概览区块；
   - `/software-factories/*` 展示工厂列表、创建表单与详情操作。
3. 降级：kcool.work 不可达或返回错误时，后端返回 `source: 'local'` 的本地 SQLite 数据（若有）或清晰错误；前端写 `error` 并提供重试，不崩溃、不伪造云端成功状态。
4. 类型与构建：合入 R2-14..R2-21 及依赖 R2-09/R2-12/R2-05/R2-07 后，`npx tsc --noEmit -p frontend/tsconfig.json` 通过；`npm run build -w frontend` 通过。
5. 测试：`tests/cloud-store.test.ts`、`tests/cloud-deeplink.test.ts`（R2-24）覆盖 store 状态机与深链解析；`npx vitest run tests/cloud-auth-flow.test.ts`（R2-13）覆盖认证链路。
6. 文档：`docs/research/44-cloud-ui.md`、`docs/subsystems/44-cloud-ui.md` 已存在并在 `docs/INDEX.md` / `docs/COVERAGE.md`（R2-30 登记 S44）中状态为 complete；`frontend/src/features/workflows/README.md` 列出云端模块文件与依赖。

## 待实现项（本轮不做）

- `CloudComputerCanvas` 实时画面与输入接管（无云端画面流数据源）。
- 项目设置（`CloudProjectSettingsView` / `CloudProjectsSettingsView`）与 Settings 的 Cloud Projects 分区。
- `ProjectTemplatePicker` 11 个模板选择流程。
- 软件工厂提案 Review/Apply/Dismiss 对话框与指令 diff。
- Dreaming `Memory changes` 增量分页与 PR 链接。
- Takeoff 原版 `takeoff_*` 命令面与 project autonomy 设置。
- kcool.work 真实 `/api/<resource>.php` 字段联调（当前按 R2-11/R2-22 约定路径与字段实现，真实服务响应差异需后续对齐）。
