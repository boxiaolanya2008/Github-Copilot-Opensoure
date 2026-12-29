# 12 — Terminal 子系统

终端子系统负责工作区/会话中的交互式终端面板：前端 `TerminalPane` 渲染行式终端并采集键盘输入，后端 `commands/terminal.ts` 在进程内模拟一个 POSIX shell（虚拟文件系统 + 常用命令），通过 flat WS 协议交互。

## 文件

| 文件 | 说明 |
|---|---|
| `shared/src/domain/terminal.ts` | 命令常量、事件名、`TerminalSpawnRequest` / `TerminalSpawnResult` 等类型、默认常量、OSC 标记、`clampTerminalCols/Rows` |
| `backend/src/commands/terminal.ts` | `registerCommands(registry, { broadcast })`：PTY 会话表 + 虚拟文件系统 + 模拟 shell |
| `frontend/src/features/terminal/index.tsx` | 入口：导出 `TerminalPane`（默认导出与具名导出）、store、会话函数 |
| `frontend/src/features/terminal/TerminalPane.tsx` | 终端组件：原版 DOM 结构、键盘/粘贴输入、ResizeObserver、失败面板 |
| `frontend/src/features/terminal/terminalBuffer.ts` | ANSI 屏幕缓冲：SGR 颜色、清屏、光标定位、退格、回车、Tab |
| `frontend/src/features/terminal/terminalSession.ts` | WS 会话封装：spawn/subscribe/write/resize/kill/exitstatus/attachTerminalListener |
| `frontend/src/features/terminal/terminalSettingsStore.ts` | 终端字体设置（`terminal.fontFamily`、`terminal.webgl`，localStorage 持久化） |
| `docs/research/12-terminal.md` | 原版 chunk 调研记录 |

## 共享协议（`@shared/domain/terminal`）

### RPC 命令（`TERMINAL_RPC`，与原版 chunk 中的 snake_case 名一致）

| 命令 | 参数 | 返回 |
|---|---|---|
| `pty_spawn` | `{ request: { cwd?, cols?, rows?, shell?, workspaceId?, sessionId?, command?, env? } }`（也接受平铺参数） | `TerminalSpawnResult { ptyId, terminalId, cwd, cols, rows, shell, initialOutput }` |
| `pty_subscribe` | `{ ptyId }` | `{ ptyId, data, exitCode }`（`data` 为完整重放缓冲） |
| `pty_write` | `{ ptyId, data }` | `{ ptyId, accepted }` |
| `pty_resize` | `{ ptyId, cols, rows }` | `{ ptyId, cols, rows }` |
| `pty_kill` | `{ ptyId }` | `{ ptyId, exitCode }` |
| `pty_credit` | `{ ptyId, consumedBytes }` | `{ ptyId, accepted }` |
| `pty_set_output_held` | `{ ptyId, held, sequence }` | `number`（sequence） |
| `pty_exitstatus` | `{ ptyId }` | `number \| null` |

别名（`TERMINAL_ALIAS_RPC`，兼容简化契约）：`terminal_create`（= `pty_spawn`）、`terminal_input`（= `pty_write`）、`terminal_resize`（= `pty_resize`）、`terminal_close`（关闭，exitCode 0）。

错误码：`terminal_not_found`、`terminal_exited`、`invalid_terminal_request`。

### 服务端事件（`broadcast`）

| 事件 | 负载 |
|---|---|
| `terminal_output` | `{ type: 'terminal_output', ptyId, data }` |
| `terminal_exit` | `{ type: 'terminal_exit', ptyId, exitCode }` |

前端在 socket 重连后调用 `pty_subscribe` 用重放缓冲重建屏幕。

## 后端模拟 shell（`backend/src/commands/terminal.ts`）

- 每个 `pty_spawn` 生成 `pty-<uuid>` 会话：`cwd`（默认 `/workspace`，相对路径归一为 `/workspace/...`）、`cols/rows`（clamp：2–400 / 1–200）、`inputLine`、`history`、输出缓冲（上限 128KB）。
- 虚拟文件系统为进程级 `Map<path, dir | file>`，初始包含 `/workspace`（`README.md`、`package.json`、`src/index.ts`、`src/app.ts`、`docs/ARCHITECTURE.md`、`.git/HEAD`）。
- 提示符：`\x1b[1;32m<user>@copilot\x1b[0m:\x1b[1;34m<~或cwd>\x1b[0m$ `。
- 支持字符级 PTY 输入：可打印字符回显、`\r` 执行、退格 `\x7f`/`\b` 回显 `\b \b`、Ctrl-C 中断、Ctrl-L 清屏、Tab 两空格；`exit [code]` 结束会话并广播 `terminal_exit`。
- 支持 `&&` / `;` 串联命令；引号与转义由 tokenizer 处理。
- 命令：`help`、`pwd`、`cd`、`ls [-a]`、`cat`、`echo`、`mkdir [-p]`、`touch`、`rm [-rf]`、`clear`、`git`（`--version/status/branch/log/diff/remote/add/commit/rev-parse/config/stash`）、`whoami`、`hostname`、`date`、`uname [-a]`、`env`、`history`、`which`、`true`、`false`、`exit`；未知命令返回 `bash: <cmd>: command not found`。
- `pty_write` 对已退出会话返回 `terminal_exited`；`pty_kill` 将 exitCode 置 143 并广播退出事件。

## 前端组件

```tsx
import TerminalPane from '@/features/terminal';

<TerminalPane workspaceId={id} cwd={cwd} />
```

Props（除 `workspaceId` / `cwd` 外均为可选，沿用原版 `TerminalPane` 命名）：

`terminalId`、`workspaceId`、`cwd`、`sessionId`、`isActive`、`shouldAutoFocus`、`focusRequestKey`、`readOnly`、`command`、`env`、`onSessionStart`、`onSessionExit`、`onShellExit`。

行为：

- 挂载时 `pty_spawn`，写入 `initialOutput`；监听 `terminal_output` / `terminal_exit` 事件；卸载或关键 props 变化时 `pty_kill`。
- `ResizeObserver` 监听容器尺寸，按 12px × 0.6 字符宽、15px 行高换算 cols/rows 并调用 `pty_resize`。
- 键盘输入逐字符发送（Enter→`\r`、Backspace→`\x7f`、Tab→`\t`、Esc→`\x1b`、Ctrl-C→`\x03`、Ctrl-L→`\x0c`）；粘贴换行归一为 `\r`。
- 收到 `terminal_exit` 时追加 `Shell session ended.`（dim）并隐藏光标。
- socket 重新 `open` 时调用 `pty_subscribe` 重建屏幕。

DOM（与原版一致）：

- 根节点：`<div className="relative h-full w-full p-3" data-terminal-id data-link-open-modifier style={{ backgroundColor, color, fontFamily }}>`
- 容器：`<div className="h-full w-full">`
- 终端：`.xterm.allow-transparency` → `.xterm-viewport` → `.xterm-screen` → `.xterm-rows`（复用 `vendor-terminal-DkTCHfhq.css`）
- 失败面板：`<div className="flex h-full items-center justify-center">` 内标题 `Terminal failed to start` + `data-selectable="true"` 描述；失败时终端根节点 `hidden`。
- 启动占位：`Setting up session…`（居中）。

样式变量：背景 `var(--terminal-background, var(--background-color-surface, #ffffff))`，前景 `var(--terminal-foreground, var(--text-color-default, #1f2328))`，ANSI 色 `var(--terminal-ansi-<name>, 回退色)`，光标 `var(--terminal-cursor, currentColor)`。默认字体栈与原版一致（`TERMINAL_FONT_STACK`）。

## 验证

```bash
npx tsc --noEmit -p shared/tsconfig.json
npx tsc --noEmit -p backend/tsconfig.json
npx tsc --noEmit -p frontend/tsconfig.json
```

后端 smoke（无需启动服务器，直接注册命令并调用 handler）：`pty_spawn` → 多次 `pty_write`（`ls`、`cd src`、`cat index.ts`、`git status`、`exit 3`）→ 校验 `terminal_output` / `terminal_exit` 事件与 `pty_exitstatus` 返回 3、`pty_subscribe` 重放 `exitCode: 3`。已在本地通过。
