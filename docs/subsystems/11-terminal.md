# S11 终端子系统（T11 / worker-11）

集成终端切片：共享协议类型、后端模拟 shell RPC 命令、前端 `TerminalPane` 组件与文档。调研来源与命名映射见 [research/11-terminal.md](../research/11-terminal.md)。

## 1. 文件职责

| 文件 | 职责 |
|---|---|
| `shared/src/domain/terminal.ts` | 终端协议类型（创建/输入/尺寸/关闭/列表/输出事件/退出事件）、尺寸常量与钳制函数 `clampTerminalSize`、事件名与载荷类型守卫、滚动回放与 OSC 常量、`TerminalRendererMode`。 |
| `backend/src/commands/terminal.ts` | 注册 `terminal.create`、`terminal.input`、`terminal.resize`、`terminal.close`、`terminal.list`；进程内模拟 shell、虚拟文件系统、命令历史与行编辑；会话状态写入 SQLite `terminals` 表。 |
| `frontend/src/features/terminal/index.tsx` | `TerminalPane` 组件（标签页、工具栏、输出渲染、输入代理、自动滚动、尺寸测量、事件订阅）。 |
| `frontend/src/features/terminal/lineBuffer.ts` | 输出缓冲区纯函数：换行、回车重绘、退格、清屏/擦行序列处理与行数截断。 |
| `frontend/src/features/terminal/ansi.ts` | ANSI SGR 解析（样式片段）与 `stripAnsi`。 |
| `frontend/src/features/terminal/terminal.css` | 面板样式、主题变量映射与 ANSI 调色板。 |
| `frontend/src/features/terminal/README.md` | 前端模块说明与用法。 |

## 2. 后端 RPC 契约

`backend/src/commands/terminal.ts` 导出 `registerCommands(registry, deps)`，`deps.db` 为 `node:sqlite` 的 `DatabaseSync`。后端启动时由 `backend/src/index.ts` 自动加载 `commands/*.ts`。

| 命令 | 入参 | 返回值 | 说明 |
|---|---|---|---|
| `terminal.create` | `{workspaceId?, cwd?, cols?, rows?}` | `{id, cols, rows, cwd}` | 生成 `term-<uuid>` 会话，写入 `terminals` 表；`cwd` 优先级：显式 `cwd` > 工作区 `path`（`workspaces` 表） > `/home/octocat`；路径规范化为 POSIX 风格虚拟路径（如 `D:\proj` → `/d/proj`）；新目录自动种子化 `src/`、`docs/`、`tests/`、`README.md`、`package.json`；通过 `ctx.emit('terminal.output', ...)` 发送欢迎语与首个提示符。 |
| `terminal.input` | `{id, data}` | `{id, accepted}` | 校验会话存在（内存或数据库，数据库命中时惰性恢复会话状态）；解析输入字符与转义序列并回显、执行命令、输出结果与提示符；`exit` 命令删除会话并触发 `terminal.exit`。 |
| `terminal.resize` | `{id, cols, rows}` | `{id, cols, rows}` | 校验数字入参，钳制到 2..500 列 / 1..200 行，更新内存会话与 `terminals` 表。 |
| `terminal.close` | `{id}` | `{id, exited: true}` | 删除内存会话与数据库行，`ctx.emit('terminal.exit', {id, code: 0})`；未知 id 返回 `NOT_FOUND`。 |
| `terminal.list` | 无 | `{terminals: TerminalSession[]}` | 按 `created_at` 升序返回持久化会话（字段映射为 camelCase）。 |

错误码：入参缺失或类型错误 → `BAD_REQUEST`；会话不存在 → `NOT_FOUND`。

### 事件

| 事件 | 载荷 | 触发时机 |
|---|---|---|
| `terminal.output` | `{id: string, data: string}` | 创建欢迎语、输入回显、命令输出、提示符重绘、清屏序列（`\x1b[2J\x1b[H`）与退格重绘（`\r\x1b[K` + 提示符 + 当前行）。 |
| `terminal.exit` | `{id: string, code: number}` | `terminal.close` 关闭（code 0）或 `exit [code]` 命令（指定退出码，默认 0）。 |

事件通过 `ctx.emit` 发回发起请求的客户端；服务端 `EventBus` 按 `clientId` 投递。

### 数据表

使用 `backend/src/db.ts` 已创建的 `terminals` 表：

```sql
CREATE TABLE IF NOT EXISTS terminals (id TEXT PRIMARY KEY, workspace_id TEXT, cwd TEXT, cols INTEGER, rows INTEGER, created_at TEXT)
```

`cd` 成功后同步更新 `cwd` 列，`terminal.close` 与 `exit` 删除对应行。

## 3. 模拟 shell 行为

- **提示符**：`\x1b[32moctocat@copilot\x1b[0m:\x1b[34m<displayCwd>\x1b[0m$ `，家目录显示为 `~`，家目录下子路径显示为 `~/...`。
- **行编辑**：可打印字符追加并回显；`\x7f`/`\b` 退格并整行重绘（空行响铃 `\x07`）；`\r`/`\n` 提交（CRLF 视为一次）；`\x03` 取消当前行输出 `^C` 与新提示符；`\x0c` 清屏并重绘提示符与当前行；`\x15` 清空当前行；`\t` 补全唯一命令名（多个或无匹配响铃）；`\x1b[A` / `\x1b[B` 浏览历史（最多 200 条，不记录连续重复命令）；其他 CSI 序列忽略。
- **命令解析**：支持单/双引号与反斜杠转义（`tokenizeCommandLine`）。
- **内置命令**：

| 命令 | 行为 |
|---|---|
| `help` | 列出全部命令与说明。 |
| `clear` | 输出清屏序列。 |
| `pwd` | 输出当前虚拟绝对路径。 |
| `cd [dir]` | 支持 `~`、`~/*`、相对/绝对、`.`、`..`；目标不存在报 `No such file or directory`。 |
| `ls [-a] [dir]` | 按名称排序列出目录（目录带 `/` 后缀，默认隐藏 `.` 开头条目，`-a` 显示）。 |
| `echo [text...]` | 输出参数（保留引号内空格）。 |
| `cat <file...>` | 输出虚拟文件内容；缺失文件报错并以退出码 1 结束。 |
| `mkdir <dir>` / `touch <file>` / `rm <file>` | 虚拟目录与文件管理，错误信息与 bash 风格一致。 |
| `history` | 带行号的命令历史。 |
| `whoami` / `date` / `uname [-a]` | 用户、当前日期、系统信息。 |
| `git status\|branch\|log\|help` | 固定演示输出；未知子命令报错。 |
| `exit [code]` | 以指定整数退出码关闭终端会话并触发 `terminal.exit`。 |
| 其他 | `bash: <cmd>: command not found`，退出码 127。 |

虚拟文件系统为进程级内存树，预置 `/home/octocat`（`README.md`、`.bashrc`、`Documents/welcome.txt`、`projects/notes.md`、`projects/copilot-rebuild/**`）、`/etc`、`/tmp`；通过 `cwd` 创建终端时为新路径自动种子化工作区目录。

## 4. 前端组件契约

`frontend/src/features/terminal/index.tsx` 导出命名导出 `TerminalPane` 与默认导出。

```ts
export interface TerminalPaneProps {
  workspaceId?: string;
  cwd?: string;
  className?: string;
}
```

- **创建**：首次挂载自动调用 `terminal.create`（携带容器测量得到的 `cols`/`rows` 与 `workspaceId`/`cwd`）。创建期间到达的 `terminal.output`/`terminal.exit` 事件按 id 暂存于挂起队列，响应返回后合并到新标签页，避免丢失欢迎语与提示符。
- **标签页**：工具栏显示标签列表（状态点：运行中为成功色，退出后置灰）、关闭按钮、`+` 新建按钮、`Clear` 按钮；标题按 `Terminal <n>` 递增编号。
- **输出渲染**：
  - `lineBuffer.applyTerminalOutput` 维护 `{lines, currentLine}`：`\n` 提交一行并按 `TERMINAL_SCROLLBACK_LINES`（2000）截断；`\r`（非 CRLF）清空当前行实现行内重绘；`\b` 删除最后一个可见字符；`\x1b[2J` 清空全部行；`\x1b[H` 与 `\x1b[K`/`\x1b[0K` 忽略（重绘由 `\r` 完成）；SGR 序列（`\x1b[...m`）原样保留到行文本。
  - `ansi.parseAnsiSpans` 渲染时把行解析为 `{text, className}` 片段，支持 30-37/90-97 前景、40-47/100-107 背景、1/2/3/4/22/23/24/39/49/0 属性，跳过 38/48 扩展色参数。
- **输入**：隐藏 textarea 作为键盘捕获代理，自动聚焦并在点击终端空白处重新聚焦；按键转发规则见模块 README。Ctrl+C 在存在浏览器选区时放行浏览器复制，否则发送中断序列；粘贴事件取剪贴板文本（CRLF 规范化为 LF）整段发送。
- **滚动**：默认贴底自动滚动；用户向上滚动超过 24 px 阈值后暂停自动贴底，回到底部恢复。
- **尺寸**：`ResizeObserver` 监听 `.terminal-body`，按字符宽 8 px、行高 19 px 估算列行并 120 ms 防抖，向当前活动终端发送 `terminal.resize` 并更新状态栏 `cols x rows`。
- **关闭/重启**：关闭标签立即移出界面，对未退出标签调用 `terminal.close`；`exit` 命令导致退出时保留标签并展示 `[process exited with code N]`、底部退出横幅与 `Restart` 按钮（关闭旧标签并新建）。
- **状态栏**：显示活动 cwd、尺寸与退出状态。
- **错误**：RPC 失败在面板顶部显示错误横幅，可手动关闭。

## 5. 验证

- 类型检查（针对本切片文件）：
  - `npx tsc --noEmit -p shared/tsconfig.json`：通过（无输出）。
  - `npx tsc --noEmit -p backend/tsconfig.json`：`terminal.ts` 无错误（其余报错来自 `flags.ts`、`workflows.ts` 等其他成员文件）。
  - `npx tsc --noEmit -p frontend/tsconfig.json`：`features/terminal/**` 无错误（其余报错来自其他成员文件与尚未生成的 `pages/*`）。
- 后端行为冒烟（tsx 内存 SQLite）：`terminal.create` → 欢迎语与提示符；`help`/`ls -a`/`pwd`/`echo`/`cd`/`cat`/`mkdir`/`touch`/`history`/`git status`/`uname -a`/`clear`/`badcmd` 输出正确；退格与上下历史重绘正确；`terminal.resize` 更新为 120×40 并持久化；`workspaceId` 解析工作区路径并种子化目录；`exit 7` 触发 `terminal.exit { code: 7 }` 并删除记录；`terminal.close` 触发 `terminal.exit { code: 0 }`；未知 id 输入返回 `NOT_FOUND`。
- 前端纯逻辑冒烟（tsx）：`applyTerminalOutput` 对多块输出、退格、清屏、SGR 保留与行内重绘的处理结果符合预期；`parseAnsiSpans` 正确拆分颜色/粗体片段与默认片段。

## 6. 已知差异与限制

- 后端为进程内模拟 shell，不启动真实 PTY 进程，也不执行宿主机命令；`terminal.*` 是本重建工程的新契约，与源 `pty_*` 命令不是线缆级兼容（源使用 Tauri/桌面 IPC，静态 Web 版通过 WebSocket JSON-RPC 暴露）。
- 未实现源中的输出流控（credit/hold）、100 KB 重放缓冲、OSC 633/9999 提示符与命令完成检测、WebGL 渲染与实例缓存、延迟诊断/卡顿追踪/延迟探针、字体分页加载（设置域 `shared/src/domain/settings.ts` 已提供终端字体栈与设置项）。
- 行缓冲按行截断回放，不支持光标左右移动与屏幕内多行重绘以外的全屏 TUI（vi/top 类程序）。
- 虚拟文件系统仅存在于后端进程内存中，后端重启后只保留 `terminals` 表中的会话记录，目录内容恢复到种子状态。
