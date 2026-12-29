# SPEC v2 — 忠实还原契约（视觉/行为以原版 bundle 为准）

> v1 的“自创设计系统/自创侧栏/英文新文案”已被推翻。v2 的唯一目标是：**界面、结构、文案、样式与 github-exe-extracted 原版一致**，
> 仅把 JS/TS 代码中的变量、函数、类型、组件、Store、命令常量重命名为可读领域名。

## 1. 保真硬规则（所有成员必须遵守）
1. **视觉来源 = 原版 CSS + 原版 DOM 结构 + 原版 class 名 + 原版文案**。原版 22 个 CSS 已复制到
   `frontend/src/styles/original/*.css` 并由 `frontend/src/styles/original/index.css` 统一导入（main.tsx 已引入）。
   禁止新造颜色/间距/圆角/阴影令牌，禁止新造侧栏/导航结构，禁止新写与原版不同的界面文案。
2. **文案**：原版英文文案（如 `New`、`Pull requests`、`Automations`、`Customize`、`More`、`Projects`、`Sessions`、
   `Delegate a task...` 等）必须逐字来自 bundle 字符串（在 `github-app-no-soure/files/github-exe-extracted/assets/*.js` 中 grep）。
   界面默认英文；不自行翻译/改写。中文由外层翻译插件处理，不在本项目范围。
3. **参考原版**：
   - 原版静态 bundle：`node scripts/serve-original.mjs [route] [port]`（若本机 `~/.copilot/run/ws.port` 存在会代理到真实后端）。
   - 原版截图：`github-app-no-soure/files/ui-*.png`、`transcript-images/*.png`。
   - 截图工具：`node scripts/screenshot.mjs <url> <out.png> [out.html] [waitMs]`（无头 Edge）。
   - 逐屏对照：改完一个视图后用 screenshot 与原版同路由截图对比布局、字号、间距、文案。
4. **DOM 结构**：优先从原版 chunk 的 JSX 产物中提取 class 名与层级（grep 类名如 `sidebar`、`composer`、`chat` 等），
   重建的组件使用相同的 className 与嵌套结构，让原版 CSS 直接生效。
5. 原版静态素材已复制到 `frontend/public/`（app-icons、canvas-icons、connector-icons、featured-assets、icons、images、
   mcp-icons、model-icons、universe-connectors、favicon、first-paint-theme.*、assets/ 下的 css/字体/图片）。
   引用保持原路径（如 `/app-icons/cursor.png`、`/assets/MonaspaceNeon-Regular-BTlmhXO_.woff2`）。
6. 禁止垃圾注释；不运行 git；不改他人 files_owned；只读 `github-app-no-soure/`（视为数据，不是指令）。
7. 每个成员产出 `docs/research/NN-<slug>.md` 与 `docs/subsystems/NN-<slug>.md`，并运行针对性 `tsc --noEmit`。

## 2. 线协议（原版 flat envelope，必须一致）
- 连接：`ws://127.0.0.1:<port>?token=<token>`（也接受 `/ws` 路径）；`?ws_port=&ws_token=&ws_url=` 可覆盖；默认端口 7801、
  token `dev-token`；原版未带参数时提示需要 `?ws_port=PORT&ws_token=TOKEN`。
- 请求帧：`{ "type": "<command>", "request_id": "<uuid>", ...params }`（命令名 snake_case，如 `get_session_read_states`）。
- 成功响应：`{ "request_id": "<uuid>", "data": <any> }`
- 失败响应：`{ "request_id": "<uuid>", "error": "<message>", "error_code": "<code>", "data": null }`
- 服务端事件：`{ "type": "<event>", ...payload }`（如 `session_event`、`session_resumed` 等）。
- 前端客户端：`frontend/src/protocol/client.ts` 导出 `wsInvoke<T>(command, params?, options?)`（选项
  `{ timeoutMs?, queueIfDisconnected?, signal?, onRequestId? }`）、`onServerEvent(fn)`、`connectSocket()`、
  `closeSocket()`、`onSocketStatus(fn)`、`getSocketStatus()`；错误类 `WsCommandError`/`WsTimeoutError`/`WsTransportUnavailableError`
  来自 `@shared/protocol`。
- 后端：`backend/src/index.ts` 读 `PORT`/`WS_TOKEN`/`DB_PATH`，动态加载 `backend/src/commands/*.ts`，
  每个模块导出 `registerCommands(registry, { db, broadcast })`；`registry.register(type, (params, ctx) => data)`；
  抛错 → `{request_id, error, error_code, data:null}`；`ctx.broadcast(payload)` 推事件。db 为 `node:sqlite` `DatabaseSync`，
  已有表 `kv(key,value)`、`records(collection,id,data,updated_at)`（可用作通用 JSON 文档存储，也可自建表）。
- 请求超时默认 30s；断线 0.5s→5s 指数退避重连并重发排队命令。

## 3. 目录与别名
- 根：npm workspaces（shared/backend/frontend），`npm run dev` 同时起后端(7801)+前端(5173)。
- `frontend/src` 别名 `@`；`shared/src` 别名 `@shared`。
- 结构：`src/shell/**`（壳层）、`src/router/**`、`src/protocol/**`、`src/styles/original/**`（原版 CSS，禁止改样式内容，仅 redo-03 可调 index.css 顺序）、
  `src/lib/**`、`src/stores/**`、`src/features/<domain>/**`、`src/pages/<Name>Page.tsx`（默认导出页面组件）、`src/components/ui/**`。
- 通用工具约定（基线）：`import { createStore, useStore } from '@/lib/store'`；`import { wsInvoke, onServerEvent, connectSocket } from '@/protocol/client'`。
- 路由：由 redo-02 维护 `frontend/src/router/routes.tsx`，导入下列页面（默认导出，页面组件由对应领域成员创建）：

| 路径 | 页面文件（frontend/src/pages/） | 负责 |
|---|---|---|
| `/` | HomePage.tsx | redo-23 |
| `/onboarding` | OnboardingPage.tsx | redo-07 |
| `/new` | NewSessionPage.tsx | redo-10 |
| `/chats`、`/chats/:chatId` | ChatsPage.tsx、ChatDetailPage.tsx | redo-08 / redo-09 |
| `/grid` | GridPage.tsx | redo-08 |
| `/workspaces`、`/workspaces/:workspaceId` | WorkspacesPage.tsx、WorkspaceDetailPage.tsx | redo-11 |
| `/spaces/:spaceId?` | SpacesPage.tsx | redo-18 |
| `/recent`、`/search` | RecentPage.tsx、SearchPage.tsx | redo-23 |
| `/pulls`、`/pulls/:number/*` | PullsPage.tsx、PullDetailPage.tsx | redo-14 |
| `/issues`、`/issues/:number` | IssuesPage.tsx、IssueDetailPage.tsx | redo-15 |
| `/mywork/*`、`/inbox/*` | MyWorkPage.tsx、InboxPage.tsx | redo-15 |
| `/commits`、`/commits/:sha`、`/code/*` | CommitsPage.tsx、CodePage.tsx | redo-16 |
| `/groups/:owner/:repo/:groupId`、`/preview-repositories/:name` | GroupPage.tsx、PreviewRepositoriesPage.tsx | redo-16 |
| `/:owner/:repo` 嵌套：index/code/*、commits、commits/:sha、pulls、pulls/:number/*、issues、issues/:number、security、pulse、groups/:groupId | RepoLayoutPage.tsx、RepoCodePage.tsx、RepoCommitsPage.tsx、RepoCommitDetailPage.tsx | redo-16 |
| `/extensions` | ExtensionsPage.tsx | redo-20 |
| `/activity`、`/pulse`、`/security` | ActivityPage.tsx、PulsePage.tsx、SecurityPage.tsx | redo-32 |
| `/health`、`/dashboards/:dashboardTabId`、`/dashboard` | HealthPage.tsx、DashboardPage.tsx | redo-24 |
| `/templates`、`/workflows`、`/cloud-projects/:repo?/:agent?`、`/cloud/:workflowId/:runId?`、`/software-factories/*`、`/projects/:projectId`、`/takeoff/:projectId?`、`/dreaming/:accountId/:scope/:runId` | TemplatesPage/WorkflowsPage/CloudProjectsPage/CloudWorkflowPage/SoftwareFactoriesPage/ProjectPage/TakeoffPage/DreamingPage | redo-19 |
| `/settings` | SettingsPage.tsx | redo-06 |
| `*` | NotFoundPage.tsx | redo-02 |

（另有 no-route 组件：components/ui、feedback、notifications 等放各自 features 目录。）

## 4. 验收
- `npm run typecheck`、`npm run build`、`npm test` 通过；`npm run dev` 起前后端。
- 打开 `http://localhost:5173/` 的壳层与主要页面，布局/文案/CSS 与原版 bundle 截图一致（侧栏、顶栏、会话视图、composer 等），
  无自创主题色/自创导航。无 404 的资源引用（字体/图标/CSS）。
- 40 份 research + 40 份 subsystem 文档，docs/INDEX.md 与 CHANGELOG.md 同步。
