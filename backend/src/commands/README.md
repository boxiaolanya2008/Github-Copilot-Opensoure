# backend/src/commands

每个 `*.ts` 模块导出 `registerCommands(registry, deps)`，`backend/src/index.ts` 启动时按文件名顺序动态加载。
`registry.register(type, async (params, ctx) => data)` 返回的 `data` 由 `server.ts` 包装为 `{ request_id, data }`；
处理器抛出带 `code` 的 `Error` 会转为 `{ request_id, error, error_code, data: null }`。`deps` 包含
`{ db, broadcast, connectionCount, port, token }`，`ctx.broadcast(payload)` 向所有已认证连接推送服务端事件。

| 模块 | 领域 |
|---|---|
| `app.ts` | 应用状态 KV（`bootstrap_app_state` / `get_app_state` / `set_app_state_value*`） |
| `core.ts` | 探针与传输信息（`ping` / `version` / `get_server_info` / `get_websocket_info`） |
| `files.ts` | 工作区文件命令（`list_dir` / `read_file` / `write_file` / ...） |
| `accounts.ts` | GitHub 账户/登录/PAT/设备码 |
| `sessions.ts` | 会话 CRUD、消息、已读状态、发送/中止（驱动 `engine`） |
| `providers.ts` | 模型提供商与模型目录 |
| `settings.ts` | 设置项 KV |
| `workspaces.ts` | 工作区打开/克隆、文件树、Git 变更 |
| `terminal.ts` | 真实 PTY/子进程终端 |
| `git.ts` | Git 状态/diff/分支/提交/评审锚点 |
| `repositories.ts` | 仓库列表/代码/提交/分支 |
| `pullRequests.ts` | Pull Request 列表/详情/评审/合并 |
| `workItems.ts` / `inbox.ts` | Issues、My Work、Inbox |
| `canvases.ts` / `spaces.ts` / `gists.ts` / `insights.ts` | 画布、Spaces/小组件、Gist、活动/安全/Pulse |
| `workflows.ts` | 工作流/云项目/软件工厂/Takeoff |
| `extensions.ts` | MCP/插件/技能/连接器 |
| `voice.ts` / `notifications.ts` | 语音/Dispatch、通知 |
| `browser.ts` / `search.ts` / `diagnostics.ts` / `flags.ts` | 浏览器预览、搜索、诊断/年度回顾、特性开关/遥测 |

命令总数、原版命令对照与 `session_event` 事件契约见 `docs/subsystems/30-command-surface.md` 与
`docs/research/30-command-surface.md`。
