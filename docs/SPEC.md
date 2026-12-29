# SPEC — Copilot Desktop 重建契约（已批准 v1）

## 1. 包与目录
- 根 package.json（workspaces: shared, backend, frontend；scripts: dev:backend, dev:frontend, start, build, typecheck, test）。
- shared/: src/index.ts 汇总导出 protocol、domain/*、mock/index；domain/<domain>.ts 每域一个文件。
- backend/: src/index.ts（PORT/WS_TOKEN/DB_PATH）、server.ts（startServer）、registry.ts（CommandRegistry）、events.ts（EventBus）、db.ts（node:sqlite，全部表）、seed.ts、engine/**、commands/<domain>.ts（导出 registerCommands(registry, {db,bus})）、github/**。
- frontend/: vite.config.ts、index.html、src/main.tsx、src/App.tsx、src/router/{routes.tsx,nav.ts}、src/styles/**、src/components/ui/**、src/lib/{transport,store,utils,i18n,native,telemetry}.ts、src/stores/*.ts、src/features/<domain>/**、src/pages/*.tsx。别名 @ → frontend/src，@shared → shared/src。

## 2. 线协议
- 连接 ws://127.0.0.1:<port>/ws?token=<token>（或 ws_token、auth 帧）；默认端口 7801，token 默认 dev-token；Vite 代理 /ws。
- 请求 {kind:"req", id, method:"<domain>.<action>", params}
- 成功 {kind:"res", id, ok:true, result}；失败 {kind:"res", id, ok:false, error:{code,message,details?}}
- 事件 {kind:"event", method, params}
- 错误码：UNAUTHORIZED, BAD_REQUEST, NOT_FOUND, CONFLICT, TIMEOUT, INTERNAL, UNSUPPORTED
- 超时 15s（前端 WsTimeoutError）；断线 0.5s→5s 指数退避重连并重发未完成请求；错误 token 以 4401 关闭。

## 3. RPC 方法（domain.action）
app.bootstrap / app.info / app.health；settings.getAll|update|reset；accounts.list|add|remove|signIn|switch|setDefault；
sessions.list|get|create|update|delete|sendMessage|cancel；workspaces.list|get|open|close|update|saveLayout；
terminal.create|input|resize|close|list（事件 terminal.output|exit）；git.status|diff|branches|checkout|commit|log|discard；
repos.list|get|tree|file|commits|create|add|branches；pulls.list|get|create|update|merge|close|review|addComment；
issues.list|get|create|update|close|comment；mywork.list|update；inbox.list|markRead|markAllRead；
canvases.list|open|get|close|saveState|registry；spaces.list|get|create|update|delete|save；widgets.catalog；
cloudProjects.list|get|create|update|delete；workflows.list|get|create|update|delete|runs|runNow；templates.list；automations.list；factories.list；dreaming.get；
extensions.list|get|install|uninstall|setEnabled|updateConfig；mcp.listServers|saveServer|removeServer；connectors.list|connect|disconnect；skills.list；
voice.startSession|stopSession|transcribe|listModels|history；notifications.list|push|markRead|markAllRead|dismiss；
flags.evaluate|set|list；telemetry.track|recent；diagnostics.health|report；updates.check；yearInReview.get；productUpdates.list；browser.*；native 命令。
未列命令由领域成员按同风格扩展并写入 docs/subsystems。

## 4. SQLite 表（backend/src/db.ts 统一创建）
settings(key,value), accounts(id,login,name,host,avatar_url,is_default,created_at), repositories(id,owner,name,description,private,default_branch,language,stars,updated_at),
sessions(id,title,model,status,workspace_id,repo_id,created_at,updated_at), messages(id,session_id,role,content,kind,tool_name,created_at),
workspaces(id,repo_id,name,branch,path,status,layout,created_at), terminals(id,workspace_id,cwd,cols,rows,created_at),
pull_requests(id,repo_id,number,title,body,author,state,draft,head_ref,base_ref,additions,deletions,created_at,updated_at), pr_checks(id,pr_id,name,status), pr_comments(id,pr_id,path,line,author,body,resolved,created_at),
issues(id,repo_id,number,title,body,author,state,labels,assignees,created_at,updated_at), work_items(id,kind,title,subtitle,repo_id,status,priority,due_at,updated_at),
spaces(id,name,layout,widgets), canvases(id,space_id,kind,title,state), extensions(id,slug,name,description,publisher,kind,installed,enabled,config),
workflows(id,name,description,trigger,steps,enabled,last_run_at), workflow_runs(id,workflow_id,status,started_at,finished_at,log), cloud_projects(id,repo,agent,goals,settings),
notifications(id,kind,title,body,read,created_at), inbox_items(id,kind,title,source,read,created_at), flags(key,value,rollout), events(id INTEGER PK AUTOINCREMENT,name,props,created_at)。
各领域可在自有模块内 CREATE TABLE IF NOT EXISTS 自己的附加表（前缀 domain_）。

## 5. 前端约定
- store：import { createStore, useStore } from "@/lib/store"；RPC：import { invoke, subscribe } from "@/lib/transport"；app bootstrap 状态：useAppStore（@/stores/appStore）。
- UI 组件：@/components/ui 导出 Button、IconButton、Input、Textarea、Select、Field、Switch、Badge、Avatar、Spinner、Skeleton、Card、PageHeader、EmptyState、ErrorState、Banner、Dialog、Tabs、Accordion、DataTable、Tooltip、Menu、Toast、ToastStack、SectionTitle。
- 路由（URL 保持兼容）：/、/onboarding、/new、/chats、/chats/:chatId、/workspaces、/workspaces/:workspaceId、/spaces/:spaceId?、/recent、/pulls、/pulls/:number/*、/issues、/issues/:number、/commits、/commits/:sha、/code/*、/mywork/*、/inbox/*、/extensions、/pulse、/security、/activity、/grid、/health、/templates、/workflows、/cloud-projects/:repo?/:agent?、/cloud/:workflowId、/cloud/:workflowId/:runId、/software-factories/*、/projects/:projectId、/takeoff/:projectId?、/dashboards/:dashboardTabId、/dreaming/:accountId/:scope/:runId、/groups/:owner/:repo/:groupId、/preview-repositories/:name、/search、/:owner/:repo/*（code/commits/commits/:sha/pulls/pulls/:number/issues/issues/:number/security/pulse/groups/:groupId）。
- 主题：data-theme=light|dark，localStorage 键 copilot-rebuild.theme；引导标记 copilot-rebuild.onboarded；语言 copilot-rebuild.locale。
- 页面必须有可见内容（加载/空/错误三态），异步数据走 invoke 并容错。

## 6. 验收
- npm install、npm run typecheck、npm run build、npm test 通过。
- 后端启动后 WS 握手成功，app.bootstrap 返回种子数据；无 token 被拒；未知 method 返回 NOT_FOUND。
- 前端 main 路由可渲染，壳层导航与页面可用。
- docs/research、docs/subsystems、docs/INDEX.md、CHANGELOG.md 同步。

## 7. 边界
- 无 token/错 token WS 拒绝并 4401 关闭；处理器异常转 error 帧不崩溃。
- 前端无后端时显示连接横幅并可重试，不白屏；node:sqlite 不可用时回退内存实现（同接口）。
- 大二进制素材（glb/mp4/woff）不复制进构建，仅清单声明。
- 写入互斥：只写 files_owned；共享入口文件不得修改（除非属于自己交付物）。
