# UI 端到端验证（无头 Edge + 真实后端 + 真实 Vite）

- 验证人：clean-05
- 验证时间：2026-12-29 22:07 – 22:16（最终回归 22:15）
- 结论：**15/15 路由渲染通过（0 console error / 0 未捕获异常 / 0 vite-error-overlay / 0 空白页）**，**关键交互 16/16 通过**；验证过程中发现 6 个缺陷（含 1 个 P0 全局白屏 + 1 个 P0 组件崩溃 + 1 个侧栏修复回归），均已通知对应负责人并复验修复。

## 1. 运行环境

| 组件 | 配置 |
|---|---|
| 后端 | `PORT=7801 WS_TOKEN=dev-token`，临时 SQLite `%TEMP%/clean05-verify/verify.db`（干净空库启动），`tsx backend/src/index.ts`，加载 26 个命令模块 / 473 个方法，启动 0 错误 |
| 前端 | Vite 6.4.6 `http://localhost:5173`（`BACKEND_PORT=7801`），启动前杀掉 7801/5173 旧进程 |
| 浏览器 | Microsoft Edge headless（`C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`），通过 CDP `--remote-debugging-port` 驱动，窗口 1600×1000 |
| 假 LLM | `%TEMP%/clean05-verify/fake-llm.mjs`（`127.0.0.1:4599`）：OpenAI 兼容 `/v1/models`、`/v1/chat/completions`（SSE 流式；带 `tools` 且无 `role:tool` 消息时返回一次 `list_dir` tool_call，下一轮返回 `FAKE_STREAM_REPLY: hello from fake llm`） |
| 测试数据 | 临时 git 仓库 `%TEMP%/clean05-verify/ws-demo`（含 `a.txt` = `alpha-content-12345`、`README.md`，一次提交）；WS 预置 `workspaces.open`、`upsert_model_provider`（Fake / fake-model / fake-tool-model）、`set_active_model`、`create_session(title="Verify UI Chat")` |
| 验证脚本/产物 | `%TEMP%/clean05-verify/{cdp,sweep,explore,interactions,interactions2,final-interactions,noconfig}.mjs`、截图与 JSON 报告在 `%TEMP%/clean05-verify/out/`（非仓库产物） |

检查口径：每个路由导航后等待 3s，采集 `document.title`、最终 URL、`vite-error-overlay`、`#root` 子节点数、可见文本、`Runtime.exceptionThrown`、`console.error`、`Log.entryAdded(level=error)`、`Network.responseReceived(status>=400)` 与 `Network.loadingFailed`，并截图。同时扫描渲染文本是否含 `octocat/mona/sample/demo-/mock/placeholder/Background 7` 等虚拟数据特征。

## 2. 路由验证结果（15/15 通过）

| 路由 | 结果 | 渲染要点（未登录 / 空库真实状态） | 控制台/网络错误 |
|---|---|---|---|
| `/` | PASS | 壳层 + composer（`fake-tool-model`）+ Get started 清单；Repositories 显示 **Connect GitHub** 引导（未登录）；侧栏 Sign in，无假仓库/假会话计数 | 0 / 0 |
| `/new` | PASS | 壳层 + composer；未选工作区显示 “No workspace selected”；模型默认与 Active model 一致（`fake-tool-model`）；无 provider 时显示 “No models configured” + “No model provider configured. Add an API key in Settings → Model providers.” + Open settings | 0 / 0 |
| `/chats` | PASS | 空库时 “No sessions yet”；有会话后列出 “Verify UI Chat” | 0 / 0 |
| `/chats/<新会话 id>` | PASS | 空会话引导 “What would you like to work on?” + 3 条建议；发送后显示流式回复、工具调用卡片 “Listed workspace / Completed”、时间、页脚 sessionId/模型；刷新后消息持久化；右侧边栏可展开 | 0 / 0 |
| `/settings` | PASS | 设置弹窗（role=dialog aria-label=Settings，920×760）浮于背景路由之上；14 个 tab 均可切换；内容区可滚轮滚动（scrollTop 0→480） | 0 / 0 |
| `/workspaces` | PASS | 空库时 “No workspaces yet”；打开临时目录后表格列出 `ws-demo` / `master` / Git=Yes / 本地路径 / 打开时间 | 0 / 0 |
| `/workspaces/<id>` | PASS | Files/Changes/Terminal 主视图；文件树（a.txt 20 B、README.md 7 B）、搜索、打开文件显示 `alpha-content-12345`；Changes 显示真实 `+0 −0 / No changes yet`；Terminal 显示真实 PowerShell 提示符；右上 Toggle panel 打开右侧 4 tab 面板（Files/Changes/Terminal/Context） | 0 / 0 |
| `/pulls` | PASS | 未登录显示 “Connect your GitHub account / Sign in to GitHub to continue. Pull requests are read from your GitHub account.” + Sign in / Try again，0 计数无假 PR | 0 / 0 |
| `/issues` | PASS | 未登录显示 “Sign in to GitHub to continue / Connect your GitHub account to view and manage issues.” | 0 / 0 |
| `/mywork` | PASS | 未登录显示 “Connect your GitHub account / Sign in to GitHub to continue”，无假工作项 | 0 / 0 |
| `/inbox` | PASS | 未登录显示 “Connect your GitHub account / Sign in to GitHub to continue”，无假通知 | 0 / 0 |
| `/extensions` | PASS | MCP “No MCP servers configured”；Skills 列表来自本机真实 skills 目录（含真实描述/来源），非内置演示数据；分类 All/MCP servers/Skills/Extensions/Connectors 正常 | 0 / 0 |
| `/spaces` | PASS | “No dashboards yet” + New dashboard，无假空间/假小组件数据 | 0 / 0 |
| `/workflows` | PASS | “No automations to show” + 空态引导；Cloud 区显示 “Not connected. Cloud automations run on GitHub Cloud, which this local build can't reach.” | 0 / 0 |
| `/search` | PASS | “Recent / No recent items yet / Items you open will appear here.”，无假命中 | 0 / 0 |

补充：所有 15 个路由渲染文本扫描均 **无** `octocat/mona/sample/demo-/mock/placeholder/Background 7` 等虚拟数据；`/settings` 背景路由渲染 home，`/settings` 直接深链可打开。

## 3. 关键交互验证结果（16/16 通过）

| # | 交互 | 结果 | 证据/细节 |
|---|---|---|---|
| 1 | 设置弹窗打开 | PASS | 侧栏齿轮（aria-label "Settings, Ctrl + Comma"）从 `/chats/<id>` 打开展示 `/settings` modal，dialog 可见 |
| 2 | 设置弹窗内容区滚轮滚动 | PASS | scroller 718px 可视 / 1980px 内容；鼠标滚轮 deltaY=480 → scrollTop 0→480 |
| 3 | 设置 14 个 tab 切换 | PASS | General、Notifications、Sessions、Computer Use、Network、Themes、Model providers、Accessibility、Cloud Projects、Voice dictation、Accounts、GitHub、Experimental、Debug tools 全部点击成功、标题更新、0 报错 |
| 4 | 设置 Model providers 列表 | PASS | 显示已配置 provider “Fake / OpenAI compatible”、baseUrl、模型数、API key 掩码、Test connection / Edit / Delete、Active model 选择器 |
| 5 | 表单新增 provider 并保存 API key | PASS | 填 Name=UI Provider、Base URL=`http://127.0.0.1:4599/v1`、API key=`ui-fake-key-123`、Models 两行 → Save provider → 列表出现 UI Provider；WS `list_model_providers` 落库且 `hasApiKey:true`、`apiKeyMasked`，响应/DOM 无明文 key |
| 6 | 保存后拉取 provider 模型 / Test connection | PASS | `list_provider_models` 走假 LLM `/v1/models` 返回 remote 模型；Test connection 给出反馈，无报错 |
| 7 | 设置弹窗关闭 | PASS | Escape 关闭并回到背景路由 `/chats/<id>`；Close 按钮同样生效（回到 `/` 或背景路由） |
| 8 | 设置弹窗打开/关闭（直接 `/settings`） | PASS | 可见背景 home，Close 返回 `/` |
| 9 | `/new` 工作区选择器存在并展开 | PASS | 点击 “No workspace selected” 弹出列表，列出真实本地工作区 `ws-demo` 及路径、Open folder / GitHub repo 入口 |
| 10 | 选择工作区 | PASS | 点击 `ws-demo` 后 composer 页脚显示 `W ws-demo` |
| 11 | 聊天右侧边栏 Toggle panel 展开 | PASS | `conversation-panel-toggle` 点击后 aria-pressed=true，面板出现 Files / Changes / Terminal / Context 四个 tab；Context tab 显示 Workspace ws-demo、base branch master、Active 模型 `fake-tool-model`、可用模型数 2 |
| 12 | 工作区页右侧边栏 Toggle panel | PASS | `workspace-right-panel-toggle` 展开同 4 tab；面板显示 master、+0 −0、No changes yet、Refresh |
| 13 | 工作区 Files 查看文件 | PASS | 点击 `a.txt` 显示 `alpha-content-12345`（行号 1） |
| 14 | 工作区主 tab：Changes / Terminal | PASS | Changes 显示真实 git 状态空态（+0 −0 / No changes yet）；Terminal 启动真实 PowerShell 提示符 `PS <ws-demo>>` |
| 15 | 聊天发送消息（假 LLM，工具调用） | PASS | 输入并 Enter 后用户气泡出现；随后出现工具卡片 “Listed workspace / Completed” 与流式文本 “FAKE_STREAM_REPLY: hello from fake llm”；刷新页面消息仍在（持久化） |
| 16 | 未配置 provider 的空态引导 | PASS | 删除全部 provider 后：`/new` 显示 “No models configured” + “No model provider configured. Add an API key in Settings → Model providers.” + Open settings；`/chats/<id>` 发送消息显示同一错误与 “Open Settings → Model providers” 按钮，无假回复 |

## 4. 验证中发现的缺陷与处理

| 级别 | 缺陷 | 归属 | 发现时间 | 处理 |
|---|---|---|---|---|
| P0 | 前端整体白屏：`features/activity/activityData.ts` 重写后不再导出 `RepositoryActivityState` / `buildActivityChartPoints` / `demoActivityWeeks`，`features/pulse/PulseDashboard.tsx` 与 `PulseWidgets.tsx` 仍引用，Vite 加载即 `SyntaxError`，`routes.tsx` 静态导入全部页面导致 15 个路由全部 rootChildren=0 | feat-20（特批 clean-05 修复） | 21:36 | 已修复：PulseDashboard 改用 `RepositoryActivityResult`、`setActivity(activityResult)`；PulseActivityWidget 改用 `activity.points/total/error`，移除假 demo 周数据；`tsc -p frontend` 0 错误，复验通过 |
| P0 | `/`、`/new`、`/settings` React 崩溃白屏：`workspacePickerLoader.ts` `useState(cached)` 在 cached 为组件函数时被 React 当 lazy initializer 调用 `WorkspacePicker(null)` → `Cannot destructure property 'value' of 'object null'` | feat-09 | 22:05 | 已修复：改为 `useState(() => cached)`、`setComponent(() => loaded)`；22:07 复验 `/`、`/new`、`/settings` 渲染正常 |
| P1 | `/` 首页 Repositories 区块永久停在 “Checking GitHub connection…”：homeData 挂载时 `requestAccountsList()` 带 `queueIfDisconnected:false`，首屏 WS 未连通即 reject，catch 调用的 `setAuthLoaded` 未置 `accountsLoaded:true`，且不重试 | feat-16 / feat-01 | 22:12 | 已修复（22:14 复验）：未登录时显示 “Connect GitHub / Connect your GitHub account to see your repositories.” + 按钮 |
| P1 | 聊天页 Toggle panel 只改 uiStore 状态、未挂载 RightPanel，点击无面板出现 | feat-08 / feat-12 | 22:09 | 已修复（22:10 后复验）：ChatDetailPage 已挂载 `RightPanelToggle` + `<RightPanel sessionId>`，22:14 复验 4 tab 正常 |
| P2 | `/new` 默认模型显示 `fake-model`，与后端 `get_active_model`（`fake-tool-model`）不一致 | feat-11 / feat-09 | 22:12 | 已修复（22:14 复验）：`/new` 默认显示 `fake-tool-model` |
| P3 | 侧栏 Sessions 分组标题显示原始 workspace id `ws-ca7cd9a8-384` 而非工作区名 `ws-demo` | feat-19 / feat-08 | 22:12 | 已修复（22:14 复验）：分组标题显示 `ws-demo`；修复过程中 22:13 曾出现瞬时 `SidebarSessions.groupLabelFor` 读取 undefined `workspaceNames` 崩溃，随后由 feat-19 补齐 `Sidebar.tsx` 传参，22:14 起 tsc 0 错误、复验通过 |

### 验证过程中出现的瞬时集成问题（并发编辑期间，已在最终回归前自行消除）

- 21:18–21:27：`shared/src/domain/search.ts` 缺 `buildSearchGroups`、`shared/src/domain/extensions.ts` 缺 `EXTENSION_CATEGORY_CONFIG`、`shared/src/domain/spaces.ts` 缺 `DEFAULT_SPACE_ID`、`frontend/src/stores/workspaceStore.ts` 缺 `loadDiskUsage`、`frontend/src/features/activity/activityData.ts` 缺 `buildActivityChartPoints` —— 均为其他成员并发重写期间旧引用未同步，最终均随对应成员落盘消失。
- 21:18 首次启动后端时 `accounts.ts`（`DEFAULT_ACCOUNT_HOST is not defined`）与 `workItems.ts`（引用已删除的 `shared/src/mock/backendRecords`）加载失败，22:14 前后重启后端已 0 模块加载失败（26 modules / 473 methods）。

## 5. 最终回归快照（22:15–22:16）

- `npx tsc --noEmit -p frontend` → 0 错误
- `npx tsc --noEmit -p backend` → 0 错误
- 全量路由 sweep（15 路由，含 `/chats/<id>`、`/workspaces/<id>`）：15/15 PASS，全部 `overlay=no`、`root=1`、`errors=0`、`netErrors=0`
- 关键交互脚本（settings / workspace / chat）= 8/8 PASS；此前交互组 8/10（两项为测试断言/时序问题：文件内容渲染在 code 编辑器 DOM 内、聊天 RightPanel 为 22:10 才挂载），最终 `final-interactions.mjs` 8/8 PASS；无 provider 空态（2 项）均 PASS

## 6. 复跑方法

```bash
# 1) 起假 LLM（默认 4599）
node %TEMP%/clean05-verify/fake-llm.mjs 4599

# 2) 起真实后端（PORT=7801 / WS_TOKEN=dev-token / 临时 DB）
cd backend && PORT=7801 WS_TOKEN=dev-token DB_PATH="%TEMP%/clean05-verify/verify.db" node ../node_modules/tsx/dist/cli.mjs src/index.ts

# 3) 起 Vite（5173）
cd frontend && BACKEND_PORT=7801 node ../node_modules/vite/bin/vite.js --port 5173 --strictPort

# 4) 准备临时 git 仓库与数据（见第 1 节 IDs），运行验证脚本
node %TEMP%/clean05-verify/setup.mjs
ROUTES="home,new,chats,chats/<sessionId>,settings,workspaces,workspaces/<workspaceId>,pulls,issues,mywork,inbox,extensions,spaces,workflows,search" node %TEMP%/clean05-verify/sweep.mjs
node %TEMP%/clean05-verify/final-interactions.mjs
```

说明：验证脚本与截图位于系统临时目录（未纳入仓库）；仓库内只新增本文档。
