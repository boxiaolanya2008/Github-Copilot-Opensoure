# 子系统 19 — 工作流 / 自动化（本地真实执行）与云端未连接状态

## 范围与文件

| 文件 | 职责 |
|---|---|
| `shared/src/domain/workflows.ts` | 领域契约：`WORKFLOW_RPC` / `WORKFLOW_EVENTS`、`WorkflowStep` / `WorkflowRunStep` / `WorkflowStepLog`、全部记录类型、状态/步骤/触发/来源/ dreaming 文案函数、`CLOUD_NOT_CONNECTED_CODE` / `CLOUD_NOT_CONNECTED_MESSAGE`、`effectiveWorkflowSteps` |
| `backend/src/commands/workflows.ts` | WS 命令注册：本地自动化 CRUD + 真实步骤执行引擎（`records` SQLite 持久化，无任何种子/演示数据） |
| `frontend/src/features/workflows/workflowApi.ts` | `wsInvoke` 类型化封装（snake_case 参数/响应字段） |
| `frontend/src/features/workflows/workflowStore.ts` | `workflowStore` + `useWorkflowDomain`：列表/运行/分组加载与 CRUD；订阅 `workflow_run_started/updated/completed/deleted` 实时刷新 run 与 step 状态 |
| `frontend/src/features/workflows/WorkflowDialog.tsx` | 新建/编辑自动化：名称、Steps（Prompt / Run command 增删改，命令可选 cwd）、Workspace 选择、Interval 五档 + CRON、Require write access、删除确认 |
| `frontend/src/features/workflows/WorkflowsGallery.tsx` | `/workflows` 画廊：搜索/状态过滤/Clear filters、Local 行、Cloud 未连接说明、Groups 管理（Create/Edit group、添加/移除成员）、错误与空态 |
| `frontend/src/features/workflows/WorkflowRunView.tsx` | `/workflows/:workflowId/runs/:runId?`：运行列表 + 运行详情（步骤状态、命令、输出、错误、日志、exit code、元数据）、Run/Stop/Edit/Enable/Delete |
| `frontend/src/features/workflows/TemplatesContent.tsx` | `/templates`：对齐原版 `WorkflowTemplatesRoute`/`WorkflowTemplatesContent`——面包屑 `Automations / Templates`、`mx-auto w-full max-w-4xl p-6`、7 张内置自动化模板卡片（Issue triage、Changelog draft、Repo audit、Telemetry review、Performance improvements、Accessibility audit、Cost tips，`data-testid="gallery-card"`，右上角触发标签 Daily/Weekly/Manual）；点击卡片以 `WorkflowDialog` 的 `preset` 预填并创建自动化。原版 Skills 区依赖本地技能目录，本地无技能数据时不渲染 |
| `frontend/src/features/workflows/CloudNotConnected.tsx` | 云功能统一诚实状态组件（Not connected + 说明 + 返回 Automations） |
| `frontend/src/features/workflows/CloudWorkflowView.tsx`、`CloudProjectsView.tsx`、`ProjectShellView.tsx`、`TakeoffProjectView.tsx`、`DreamRunView.tsx` | 云自动化 / 云项目 / Takeoff / Dreaming 页面，统一渲染 `CloudNotConnected` |
| `frontend/src/features/softwareFactories/SoftwareFactoryView.tsx` | `/software-factories/*`，渲染 `CloudNotConnected` |
| `frontend/src/pages/TemplatesPage.tsx` 等 8 个页面 | 默认导出页面组件，转交对应功能组件 |

## 步骤与运行模型

- `WorkflowStep`：`{ id?, kind: 'prompt' | 'run_command', title?, prompt?, command?, cwd?, timeoutMs? }`；`Workflow.steps?` 为空时回退为单个 `prompt` 步骤（`effectiveWorkflowSteps(workflow)`）。
- `Workflow.workspaceId` 指定命令步骤执行的工作区（`records` 集合 `workspaces` 中的记录，取 `path`）。
- `WorkflowRun.steps: WorkflowRunStep[]`：每步记录 `status`（`pending/running/succeeded/failed/skipped/cancelled`）、`startedAt`/`finishedAt`、`output`、`error`、`exitCode`、`logs: WorkflowStepLog[]`。
- 执行引擎（`backend`）：
  - `prompt`：解析模型（`workflow.model`（支持 `providerId::model` 或已保存模型名）或 `kv['active_model']` → 首个启用 provider 模型）；调用 `backend/src/llm/index.ts` 的 `streamChat`（OpenAI 兼容 / Anthropic）；无 provider 时步骤失败并给出 `No model provider configured. Add an API key in Settings → Model providers.`；输出写入 `step.output` 并作为 run `summary`（截断 2000 字符）。
  - `run_command`：在 `workspaceId` 对应目录（可选 `cwd`，越界拒绝）用 `child_process.spawn(command, { shell: true })` 执行，默认超时 60s（`timeoutMs` 限制 1s–300s），收集 stdout/stderr（截断 20000 字符）；exit code 0 成功，否则步骤失败；取消或超时时终止进程树。
  - 每步状态变化即持久化并广播 `workflow_run_updated`（`{ workflowId, runId, run }`）；开始广播 `workflow_run_started`，最终广播 `workflow_run_updated` + `workflow_run_completed`。失败步骤之后的 pending 步骤标记为 `skipped`。
  - 取消：`cancel_workflow_run` 通过 AbortController 中止 LLM 请求/杀进程，run 置为 `cancelled`；`delete_workflow_run` 先取消再删除。
  - 启动时把上次进程遗留的 `running/queued/pending` run 标记为 `failed`（`Run interrupted when the backend restarted.`）。
- 旧版种子数据清理：首次运行若 `kv['workflows_domain_seed']` 为 true，删除旧演示 ID（`wf_issue_triage` 等）并移除标记。

## 后端 RPC（`backend/src/commands/workflows.ts`）

- 本地自动化：`list_workflows`、`create_workflow`（`name`、`prompt`、`steps?`、`workspace_id?`、`triggers` 或 `interval`+`schedule_*`/`cron`、`run_now?`；`run_in_cloud: true` 抛 `cloud_not_connected`）、`update_workflow`、`delete_workflow`、`run_workflow_now`（禁用抛 `workflow_disabled`）、`get_workflow_run`、`list_workflow_runs`、`list_workflow_runs_batch`、`cancel_workflow_run`、`delete_workflow_run`。
- 分组：`automation_grouping`（`list_groups` / `get_group` / `create_group` / `update_group` / `delete_group` / `change_membership` / `get_membership`，`expected_version` 冲突 `automation_grouping_http_409`，重复加入 `automation_grouping_already_assigned`）。
- 模板：`get_project_templates` → `{ templates }`，仅返回 `records` 集合 `project_templates` 中本地保存的模板（初始为空）。
- 云功能（云自动化 `list/get/create/update/delete_cloud_workflow`、`list_cloud_workflow_runs`、`get_cloud_workflow_run_conversation`、`run_cloud_workflow_now`；云项目 `list/get/create/update/delete_cloud_project`；`list_dream_summaries`、`get_dream_memory_mutations`；软件工厂 `list/create_software_factory`、`get_software_factory_loop`、`get/get_factory_automation_proposals`、`get/decide_factory_automation_proposal`；`takeoff_*`）：一律抛 `WorkflowCommandError(CLOUD_NOT_CONNECTED_MESSAGE, 'cloud_not_connected')`，不返回任何伪造数据。
- 创建者 `createdBy` 取 `records` 集合 `accounts` 的默认/首个账户登录名，无账户时 `{ login: 'local' }`。

## 前端

- 删除所有前端 demo 回退（octocat 仓库、静态 skills、静态自动化/项目模板目录、假云项目/工厂/ dreaming 数据、假图）；云页面统一显示 `Not connected` 诚实状态。
- `WorkflowDialog` 的 command 步骤要求选择工作区（无工作区时保存报错）；`WorkflowRunView` 实时展示步骤结果与日志。
- 对齐 bundle（T22）：`WorkflowsGallery` 根 `data-testid="workflow-gallery"`、新建按钮 `data-new-automation-action`、分组空态 `data-testid="automation-group-empty-state"`；`WorkflowRunView` 运行区分栏 `data-testid="workflow-run-canvas-split-container"`；`TemplatesContent` 改为 bundle 内置模板画廊与面包屑（见上表）。`WorkflowDialog` 新增 `preset` 预填（名称、prompt、interval、schedule_day/schedule_hour）。
- 模块 README：`frontend/src/features/canvas/README.md`、`frontend/src/features/workflows/README.md`、`frontend/src/features/softwareFactories/README.md`。
- 样式：全部使用原版 CSS 中已存在的 Tailwind 工具类（`rounded-medium`、`border-muted`、`bg-default`、`text-body-ui`、`text-body-small`、`text-title-medium`、`bg-control-transparent-selected` 等），对话框使用 `bg-black/25` 遮罩；未新增 CSS 或主题令牌。

## 已知限制

1. 调度器未实现：Interval/CRON 触发器仅保存，不会按计划自动运行；运行只能手动触发（`run_workflow_now`）。
2. 云端功能（云自动化、云项目、软件工厂、Takeoff、Dreaming）依赖 GitHub Cloud API，本本地构建未接入，统一返回 `cloud_not_connected` 并显示 Not connected。
3. `get_project_templates` 仅返回 `project_templates` 集合中的本地记录，当前无 UI 写入入口。
