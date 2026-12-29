# 12 — Terminal 子系统

终端子系统负责工作区/会话中的交互式终端面板：前端 `TerminalPane` 渲染终端并采集键盘输入，后端 `commands/terminal.ts` 通过 `child_process.spawn` 启动真实系统 shell，输入写入其 stdin，stdout/stderr 以 `terminal_output` 事件广播给所有客户端。

## 文件

| 文件 | 说明 |
|---|---|
| `shared/src/domain/terminal.ts` | 命令常量、事件名、`TerminalSpawnRequest` / `TerminalSpawnResult` / `TerminalSessionSnapshot` 类型、默认常量、`terminalEventSessionId`、`clampTerminalCols/Rows` |
| `backend/src/commands/terminal.ts` | `registerCommands(registry, { db, broadcast })`：真实 shell 会话表、cwd 校验、输出缓冲、进程清理 |
| `frontend/src/features/terminal/index.tsx` | 入口：导出 `TerminalPane`、buffer、store、会话函数 |
| `frontend/src/features/terminal/TerminalPane.tsx` | 终端组件：原版 DOM 结构、键盘/粘贴输入、ResizeObserver、重连回放、失败/写入错误显示 |
| `frontend/src/features/terminal/terminalBuffer.ts` | ANSI 屏幕缓冲：SGR 颜色、清屏、光标定位/显隐、退格、回车、Tab、跨 chunk 转义序列拼接 |
| `frontend/src/features/terminal/terminalSession.ts` | WS 会话封装：`terminal_create/input/resize/close/list`、`pty_subscribe` 回放、base64 输出解码 |
| `frontend/src/features/terminal/terminalSettingsStore.ts` | 终端字体设置（`terminal.fontFamily`、`terminal.webgl`，localStorage 持久化） |
| `docs/research/12-terminal.md` | 原版 chunk 调研记录 |

## 共享协议（`@shared/domain/terminal`）

### 命令

| 命令 | 参数 | 返回 |
|---|---|---|
| `terminal_create`（= `pty_spawn`） | `{ request: { workspaceId?, cwd?, cols?, rows?, shell?, command?, env? } }` 或平铺参数 | `TerminalSpawnResult { ptyId, terminalId, workspaceId?, cwd, cols, rows, shell, initialOutput }` |
| `terminal_input`（= `pty_write`） | `{ ptyId, data }` | `{ ptyId, accepted }` |
| `terminal_resize`（= `pty_resize`） | `{ ptyId, cols, rows }` | `{ ptyId, cols, rows }` |
| `terminal_close` | `{ ptyId }` | `{ ptyId, exitCode }`（关闭时 exitCode 0） |
| `terminal_list` | `{ workspaceId? }` | `{ terminals: TerminalSessionSnapshot[] }`（含 `alive`、`exitCode`、`output` 回放缓冲） |
| `pty_kill` | `{ ptyId }` | `{ ptyId, exitCode }`（关闭时 exitCode 143） |
| `pty_subscribe` | `{ ptyId }` | `{ ptyId, terminalId, data, exitCode, alive }`（`data` 为最近输出缓冲） |
| `pty_credit` | `{ ptyId, consumedBytes }` | `{ ptyId, accepted }` |
| `pty_set_output_held` | `{ ptyId, held, sequence }` | `number`（sequence；恢复时重放缓冲） |
| `pty_exitstatus` | `{ ptyId }` | `number \| null` |

错误码：`terminal_not_found`、`terminal_exited`、`terminal_invalid_cwd`、`terminal_spawn_failed`、`workspace_not_found`、`invalid_terminal_request`。

### 服务端事件（`broadcast`）

| 事件 | 负载 |
|---|---|
| `terminal_output` | `{ type, ptyId, terminalId, terminal_id, id, stream: 'stdout' \| 'stderr', encoding: 'utf8', data }` |
| `terminal_exit` | `{ type, ptyId, terminalId, terminal_id, id, exitCode }` |

前端事件匹配使用 `terminalEventSessionId(event)`（依次读取 `ptyId` / `terminalId` / `terminal_id` / `id`）；`encoding === 'base64'` 时前端用 `decodeTerminalOutputData` 解码，当前后端发送 UTF-8 文本。

## 后端真实 shell（`backend/src/commands/terminal.ts`）

- 平台默认 shell：
  - win32：`%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe -NoLogo -NoExit -Command "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; [Console]::InputEncoding=[System.Text.Encoding]::UTF8"`；不存在时回退 `%ComSpec% /Q /K`。
  - posix：`$SHELL`（或 `/bin/bash`、`/bin/zsh`、`/bin/sh`）加 `-i`。
  - 参数 `shell` 可覆盖可执行文件，参数按可执行文件名自动选择（powershell/pwsh、cmd、其他 `-i`）。
- 工作目录解析：
  - `workspaceId` → 从 SQLite `records` 集合 `workspaces` 读取记录的 `path` / `displayPath` / `cwd`，记录不存在或无路径时报 `workspace_not_found`。
  - `cwd` 为绝对路径直接使用；相对路径相对于工作区路径（无工作区时为后端进程 cwd）。
  - 最终目录必须真实存在且为目录（`statSync`），否则报 `terminal_invalid_cwd`；允许任意存在的本地目录。
- 启动：`spawn(command, args, { cwd, env, stdio: ['pipe','pipe','pipe'], windowsHide: true })`；等待 `spawn` 事件确认成功后返回，失败（如 ENOENT）报 `terminal_spawn_failed`。`env` 合并 `process.env`、请求 `env`、`TERM=xterm-256color`、`COLORTERM=truecolor`。
- 输入：写入子进程 stdin；win32 将 `\r\n` / `\r` / `\n` 统一为 `\r\n`，posix 统一为 `\n`；对已退出会话报 `terminal_exited`。`command` 参数在启动后作为首行输入。
- 输出：stdout/stderr 各自用 `StringDecoder('utf8')` 解码（避免跨 chunk 多字节截断），追加到会话缓冲（上限 `TERMINAL_BUFFER_LIMIT` = 128KB）并广播 `terminal_output`。
- 退出：子进程退出时冲刷解码器尾部、置 `alive=false`/`exitCode`/`endedAt`，广播一次 `terminal_exit`；`terminal_close` / `pty_kill` 先广播退出事件再结束 stdin 并 `child.kill()`。
- 会话保留：已退出会话保留在内存中供 `pty_subscribe` / `terminal_list` 回放，超过 `TERMINAL_MAX_EXITED_SESSIONS`（32）时按结束时间淘汰最早的。
- 清理：`process` 退出钩子与导出函数 `cleanupTerminalSessions()` 杀掉所有存活子进程；所有命令注册前用 `registry.has` 守卫避免重复注册。

## 前端组件

```tsx
import TerminalPane from '@/features/terminal';

<TerminalPane workspaceId={id} cwd={cwd} />
```

Props（除 `workspaceId` / `cwd` 外均为可选，沿用原版 `TerminalPane` 命名）：

`terminalId`、`workspaceId`、`cwd`、`sessionId`、`isActive`、`shouldAutoFocus`、`focusRequestKey`、`readOnly`、`command`、`env`、`isWorkspaceProvisioning`、`onSessionStart`、`onSessionExit`、`onShellExit`。

行为：

- 挂载/关键 props 变化时调用 `terminal_create` 并写入 `initialOutput`；随后 `pty_subscribe` 拉取后端回放缓冲补上 spawn 响应前到达的输出。
- 监听 `terminal_output` / `terminal_exit` 事件渲染真实输出；卸载时调用 `terminal_close` 结束子进程（标签关闭即释放对应 shell）。
- `ResizeObserver` 监听容器尺寸，按 12px × 0.6 字符宽、15px 行高换算 cols/rows 并调用 `terminal_resize`。
- 键盘输入逐字符发送（Enter→`\r`、Backspace→`\x7f`、Tab→`\t`、Esc→`\x1b`、Ctrl-C→`\x03`、Ctrl-L→`\x0c`）；粘贴换行归一为 `\r`。
- 收到 `terminal_exit` 时追加 `Shell session ended.`（dim）并隐藏光标。
- socket 重新 `open` 时调用 `pty_subscribe` 重建屏幕（重连回放）；`terminal_list` 可列出现存会话与回放缓冲。
- `cwd` 为空且无 `workspaceId` 时按原版显示占位：`isWorkspaceProvisioning` 且 `isActive` 时显示 `Setting up session…`（small spinner 前缀 `mb-2 flex justify-center text-muted/70`），否则显示标题 `Terminal unavailable` + 描述 `Repository path unavailable.`（`data-selectable="true"`）。
- 启动失败显示失败面板（标题 `Terminal failed to start` + 后端错误消息）；输入写入失败在终端顶部显示 `role="alert"` 错误条。
- `shouldAutoFocus` 缺省跟随 `isActive`；`data-link-open-modifier` 在平台链接修饰键（mac Meta / 其他 Ctrl）按下且激活时为 `pressed`，否则 `released`。
- 终端字体：`resolveTerminalFontFamily(fontFamily, { availableFonts, requireInstalledMatch })` 在已加载字体中不存在时回退 `TERMINAL_FONT_STACK`；`setTerminalFontFamily` 在 `fontLoadComplete` 时丢弃未安装字体。
- 连接/spawn 期间不显示 `Setting up session…` 遮罩，xterm 宿主立即挂载（与原版一致）。
- 不产生任何模拟输出。

DOM（与原版一致）：

- 根节点：`<div className="relative h-full w-full p-3" data-terminal-id data-link-open-modifier style={{ backgroundColor, fontFamily }}>`（前景色在 `.xterm` 上设置）
- 终端：`.xterm.allow-transparency` → `.xterm-viewport` → `.xterm-screen` → `.xterm-rows`（复用 `vendor-terminal.css`）
- 占位/失败面板：`<div className="flex h-full items-center justify-center">` 内 `flex min-h-40 flex-col items-center justify-center px-4 py-6 text-center text-muted`，
  标题 `text-body-medium font-semibold text-default` + `data-selectable="true"` 描述；失败时终端根节点 `hidden`。

样式变量：背景 `var(--terminal-background, var(--background-color-surface, #ffffff))`，前景 `var(--terminal-foreground, var(--text-color-default, #1f2328))`，ANSI 色 `var(--terminal-ansi-<name>, 回退色)`，光标 `var(--terminal-cursor, currentColor)`。默认字体栈与原版一致（`TERMINAL_FONT_STACK`）。

## 验证

```bash
npx tsc --noEmit -p shared/tsconfig.json
npx tsc --noEmit -p backend/tsconfig.json
npx tsc --noEmit -p frontend/tsconfig.json
```

端到端冒烟（临时 DB/端口启动真实后端 + WS 客户端）：`terminal_create`（cwd=仓库目录）→ `terminal_input` 发送 `echo hi\r` → 收到 `terminal_output` 包含 `hi` → `terminal_list` / `pty_subscribe` 返回回放缓冲 → `terminal_close` 返回 exitCode 0 且收到一次 `terminal_exit` → 不存在的 cwd 返回 `Working directory does not exist`。已在 Windows + PowerShell 环境通过。
