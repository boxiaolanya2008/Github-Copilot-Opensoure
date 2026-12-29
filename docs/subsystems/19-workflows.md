# 子系统 19 — 工作流 / 云项目 / 软件工厂 / Takeoff / Dreaming（redo-19）

## 范围与文件

| 文件 | 职责 |
|---|---|
| `shared/src/domain/workflows.ts` | 领域契约：`WORKFLOW_RPC` / `WORKFLOW_EVENTS` 常量、全部记录类型、状态/触发/来源/ dreaming 文案函数、`PROJECT_TEMPLATES`（11 项）、`AUTOMATION_TEMPLATES`（7 项） |
| `backend/src/commands/workflows.ts` | WS 命令注册（`registerCommands(registry, { db, broadcast })`），SQLite `records` 表持久化 + 首次访问种子数据（4 个本地自动化、3 条运行、2 个云自动化、3 条云运行、1 个分组、2 个云项目、1 个软件工厂 + 2 条提案、3 条 Dreaming run） |
| `frontend/src/features/workflows/workflowApi.ts` | `wsInvoke` 类型化封装（snake_case 参数/响应字段） |
| `frontend/src/features/workflows/workflowStore.ts` | `workflowStore` + `useWorkflowDomain`：列表/运行/分组加载与创建、更新、启停、运行、停止、删除、成员变更 |
| `frontend/src/features/workflows/WorkflowDialog.tsx` | 新建/编辑自动化对话框（名称、指令、Interval 五档 + CRON、Run in the cloud、Require write access、删除确认） |
| `frontend/src/features/workflows/WorkflowsGallery.tsx` | `/workflows` 画廊：搜索/状态过滤/Clear filters、Local 与 Cloud 行、Groups 管理（Create/Edit group、添加/移除成员）、错误与空态 |
| `frontend/src/features/workflows/WorkflowRunView.tsx` | `/workflows/:workflowId/runs/:runId?`：运行时间线列表 + 运行详情（Trigger/Requested/Started/Blocked/Marked failed/Not recorded）、Run/Stop/Edit/Enable/Delete |
| `frontend/src/features/workflows/CloudWorkflowView.tsx` | `/cloud/:workflowId/:runId?`：云自动化头部、运行列表、attention 提示、run 会话加载 |
| `frontend/src/features/workflows/TemplatesContent.tsx` | `/templates`：Skills 过滤 + 7 个自动化模板卡片 + Details 打开表单 |
| `frontend/src/features/workflows/DreamRunView.tsx` | `/dreaming/:accountId/:scope/:runId`：run 概要、Memory changes 过滤（All/Added/Updated/Removed）、分页、复制 Memory ID |
| `frontend/src/features/workflows/CloudProjectsView.tsx` | `/cloud-projects/:repo?/:agent?`：仓库选择→模板选择→`create_cloud_project` 创建器、`shared/:id` 权限检查、`projects/:id` 转项目视图、其余 `Navigate to="/new"` |
| `frontend/src/features/workflows/ProjectShellView.tsx` | `/projects/:projectId`：Overview / Automations / Sessions 三个标签，Goal 编辑、Goal metrics 增删、Memory/Instructions、Repositories Detach、Stop/Resume、项目自动化 Run now/Enable/Disable |
| `frontend/src/features/workflows/TakeoffProjectView.tsx` | `/takeoff/:projectId?`：无 id 时 Cloud Projects 选择列表；有 id 时 agent 消息框、Automations 侧栏、Autonomy/Code shipping 选择、Stopped 提示与 Resume |
| `frontend/src/features/softwareFactories/SoftwareFactoryView.tsx` | `/software-factories/*`：Proposed improvements 列表、行内 Apply/Dismiss、Review improvement 对话框（Current configuration / Proposed improvement、Dismiss 原因） |
| `frontend/src/features/softwareFactories/FactoryPromptComparison.tsx` | 指令 Diff（词级）/ Instructions / Full instructions 三视图与 Expand instructions |
| `frontend/src/pages/TemplatesPage.tsx`、`WorkflowsPage.tsx`、`CloudProjectsPage.tsx`、`CloudWorkflowPage.tsx`、`SoftwareFactoriesPage.tsx`、`ProjectPage.tsx`、`TakeoffPage.tsx`、`DreamingPage.tsx` | 8 个页面默认导出，读取 `useParams` 并转交功能组件 |

## 共享契约（`@shared/domain/workflows`）

- 命令常量 `WORKFLOW_RPC`：
  - 本地自动化：`list_workflows`、`create_workflow`、`update_workflow`、`delete_workflow`、`run_workflow_now`、`list_workflow_runs`、`list_workflow_runs_batch`、`cancel_workflow_run`、`delete_workflow_run`
  - 云自动化：`list_cloud_workflows`、`get_cloud_workflow`、`create_cloud_workflow`、`update_cloud_workflow`、`delete_cloud_workflow`、`list_cloud_workflow_runs`、`get_cloud_workflow_run_conversation`、`run_cloud_workflow_now`
  - 分组：`automation_grouping`
  - 模板：`get_project_templates`
  - 云项目：`list_cloud_projects`、`get_cloud_project`、`create_cloud_project`、`update_cloud_project`、`delete_cloud_project`
  - Dreaming：`list_dream_summaries`、`get_dream_memory_mutations`
  - 软件工厂：`list_software_factories`、`create_software_factory`、`get_software_factory_loop`、`get_factory_automation_proposals`、`get_factory_automation_proposal`、`decide_factory_automation_proposal`
  - Takeoff：`takeoff_home`、`takeoff_project_loop`、`takeoff_list_automations`、`takeoff_get_automation`、`takeoff_update_automation`、`takeoff_set_automation_enabled`、`takeoff_run_automation`、`takeoff_stop_automation_run`、`takeoff_list_repositories`、`takeoff_get_settings`、`takeoff_update_settings`
- 事件 `WORKFLOW_EVENTS`：`workflow_created/updated/deleted`、`workflow_run_started/completed/deleted`、`cloud_workflow_created/updated/deleted/inventory_changed`、`workflows_changed`、`takeoff_project_created/deleted`；后端另广播 `takeoff_charter_changed`、`factory_automation_proposal_decision`。
- 核心类型：`Workflow`（`source: local|remote|cloud|worktree|repository|folder|chat|project`、`triggers`、`tools`、`groupIds`、`currentRevisionId`）、`WorkflowRun`（`status` 8 值）、`WorkflowGroup`（`memberIds`、`version`）、`CloudWorkflow`、`CloudWorkflowRun`（含 `attention`）、`CloudProject`（`repositories`、`goal`、`metrics`、`memory`、`improvementContext`、`autonomy`、`codeShipping`、`state`）、`ProjectTemplate`、`SoftwareFactory`、`FactoryImprovementProposal`、`DreamRun`、`DreamMemoryChange`、`TakeoffAutomation`、`TakeoffProjectSettings`。
- 文案/格式化函数：`workflowRunStatusLabel`、`workflowTriggerLabel`、`workflowSourceLabel`、`describeWorkflowTriggerSummary`、`describeWorkflowRunTrigger`、`describeDreamRunStatus`、`describeDreamScope`、`dreamChangeKindLabel`、`repositoryFullName`。

## 后端 RPC（`backend/src/commands/workflows.ts`）

- 存储：`records` 集合 `workflows`、`workflow_runs`、`cloud_workflows`、`cloud_workflow_runs`、`workflow_groups`、`cloud_projects`、`software_factories`、`factory_proposals`、`dream_runs`、`takeoff_settings`；种子标志存于 `kv['workflows_domain_seed']`。
- 通用：缺失资源抛 `WorkflowCommandError`（`code: 'workflow_not_found' | 'workflow_run_not_found' | 'takeoff_not_found' | 'invalid_request' | ...`），错误文案逐字取自原版；写操作广播事件。
- 本地自动化：
  - `list_workflows` → `{ workflows, hasLoaded: true }`
  - `create_workflow` → `{ workflow }`（`run_in_cloud: true` 且提供 `repository` 时创建云自动化并返回 `{ workflow, cloud: true }`；`run_now: true` 时附带 `run`）；`triggers` 数组优先，否则按 `interval`（manual/hourly/daily/weekly/monthly/cron）+ `schedule_day/schedule_hour/schedule_minute/cron` 生成 cron 触发器
  - `update_workflow`（`id` + 字段补丁，刷新 `currentRevisionId`）
  - `delete_workflow`（同时删除其 run 与分组成员关系）
  - `run_workflow_now`（禁用时抛 `workflow_disabled`，创建 `running` 运行、更新 `lastRunAt`、广播 `workflow_run_started`）
  - `list_workflow_runs`（`workflow_id?`、`limit?` → `{ runs, total, next_cursor }`）
  - `list_workflow_runs_batch`（`workflow_ids` → `{ runs_by_workflow }`）
  - `cancel_workflow_run`（按 `run_id` 同时支持本地与云端运行，置为 `cancelled`）
  - `delete_workflow_run`
- 云自动化：`list_cloud_workflows`、`get_cloud_workflow`（→ `{ workflow, runs }`）、`create_cloud_workflow`、`update_cloud_workflow`（校验 `expected_revision_id`，冲突抛 `automation_revision_conflict`）、`delete_cloud_workflow`、`list_cloud_workflow_runs`、`get_cloud_workflow_run_conversation`（返回 `{ conversation: { runId, messages, status } }`）、`run_cloud_workflow_now`。
- `automation_grouping`：`operation`（或 `command`）支持 `list_groups`/`get_group`/`create_group`/`update_group`/`delete_group`/`change_membership`/`get_membership`；成员变更带 `expected_version` 校验（冲突 `automation_grouping_http_409`、重复加入 `automation_grouping_already_assigned`），同步更新 workflow 的 `groupIds`。
- 模板/云项目：`get_project_templates` → `{ templates }`（11 项）；`list_cloud_projects`、`get_cloud_project`、`create_cloud_project`（接受 `repositories` 数组或 `repository` 对象，创建 `active` 项目）、`update_cloud_project`（name/goal/state/autonomy/code_shipping/session_limit/repositories/metrics/improvement_context/memory/icon/color）、`delete_cloud_project`。
- Dreaming：`list_dream_summaries`（按 `account_id`/`scope` 过滤、按 `startedAt` 倒序）→ `{ runs }`；`get_dream_memory_mutations`（`run_id`、`cursor`、`limit`）→ `{ changes, total, next_cursor, partial }`。
- 软件工厂：`list_software_factories`、`create_software_factory`、`get_software_factory_loop`（`factory_id` → `{ factory, proposals }`）、`get_factory_automation_proposals`、`get_factory_automation_proposal`、`decide_factory_automation_proposal`（`decision: 'apply' | 'dismiss'`，apply 时写入 workflow 的 `prompt`/`reasoningEffort` 并广播 `workflow_updated`）。
- Takeoff 别名：`takeoff_home`、`takeoff_project_loop`（项目 + 项目仓库相关本地/云自动化）、`takeoff_list_automations`、`takeoff_get_automation`、`takeoff_update_automation`、`takeoff_set_automation_enabled`、`takeoff_run_automation`、`takeoff_stop_automation_run`、`takeoff_list_repositories`、`takeoff_get_settings`、`takeoff_update_settings`。

## 前端

- `workflowStore` 状态：`workflows`、`cloudWorkflows`、`runs: Record<workflowId, WorkflowRun[]>`、`cloudRunsByWorkflow`、`groups`、`hasLoaded`、`isLoading`、`isCloudLoading`、`groupsLoading`、`loadError`、`cloudError`、`groupError`。
- 动作：`loadWorkflows`、`loadCloudWorkflows`、`loadGroups`、`loadRuns`、`loadAllRuns`、`loadCloudRuns`、`refreshWorkflowDomain`、`createWorkflow`、`updateWorkflowById`、`updateCloudWorkflowById`、`toggleWorkflowEnabled`、`toggleCloudWorkflowEnabled`、`removeWorkflow`、`removeCloudWorkflow`、`runWorkflow`、`runCloudWorkflow`、`stopRun`、`removeRun`、`createGroup`、`updateGroup`、`removeGroup`、`changeGroupMembership`。
- 失败时可重试（`Try again` / `Retry`），不伪造成功；创建/编辑/启停/运行/删除均走真实 WS 命令并广播驱动刷新；保存冲突由后端返回文案展示在表单/页面内。
- 样式：全部使用原版 CSS 中已存在的 Tailwind 工具类（`rounded-medium`、`border-muted`、`bg-default`、`text-body-ui`、`text-body-small`、`text-title-medium`、`bg-control-transparent-selected` 等），对话框使用 `bg-black/25` 遮罩（原版 CSS 存在 `.bg-black\/25`），未新增任何 CSS 或主题令牌。
- 原版 testid 已复用：`automation-list-row`、`automation-card-title`、`automation-group-summary`、`workflow-run-row`、`scheduled-task-edit`、`scheduled-run-stop`、`cloud-project-stopped-notice`、`dream-run-view`、`dream-run-content`、`automation-new-action`。

## 已知差异与未完成项（如实记录）

1. 原版大量使用图标组件（`icons-BkU4bVZY.js`）与 Radix/Ark 菜单、Popover、Tabs 基础件；本还原用原生 `<button>`/`<select>`/`<input>` 与原版文案替代，未接入原版图标与弹层基础件，菜单项改为行内按钮展示，视觉密度与原版有差异。
2. `AutomationDetailRoute` 的 `/workflows/:id` 详情页（Run via API 的 curl/API URL、Metadata 表、工具列表）未单独建页面；`WorkflowsPage` 仅处理 `/workflows` 画廊与 `WorkflowRunView`，未实现 `/workflows/:workflowId` 详情与 `/workflows/groups/:group/path` 分组完整页（仅保留 `The group link is incomplete.` 提示）。
3. `WorkflowDialog` 未实现 AI credit limits、工具选择器（Suggest tools）、触发器事件/Actor 过滤、Personal/Shared 类型选择、Create manually/Create with agent 菜单；仅保留核心字段。
4. `ProjectShellView` 是精简版项目壳：未实现原版 `ProjectShell` 的 agent composer、Pull requests pills、session 列表、onboarding 流程、connector 推荐、CloudProjectSettingsView 的 instructions 演化和 environment/connector 设置；`CloudProjectsSettingsView`（设置页分区）未实现（属 redo-06 设置域页面，本成员仅登记在调研文档）。
5. 自动化运行是同步创建 `running` 记录，没有真实调度器/执行引擎去推进 `pending → running → succeeded/failed`，也没有接管 `session_event`；`list_workflows` 的种子数据是静态演示数据。
6. 云项目创建器未实现按 GitHub 搜索仓库的真实网络请求与 `create_repository_from_folder` 创建仓库流程，仅使用种子仓库 + 本地过滤；`create_cloud_project` 的 20+ 条失败文案已在调研文档登记，但前端只原样显示后端错误消息。
7. 软件工厂未实现后台检查循环（`Checking improvements...` 为静态态）、未实现 `FactoryProposalPanelProvider` 的全局面板挂载与行虚拟化；工厂数据来自种子。
8. 分组链接 `/workflows/groups/*`、`/dreaming/:accountId/:scope/:runId` 依赖 redo-02 的路由表挂载；本成员只创建页面默认导出，未改 `router/routes.tsx`。
