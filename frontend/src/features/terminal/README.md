# features/terminal

工作区终端面板：原版 `TerminalPane` 的 DOM/样式还原 + 真实系统 shell 会话。

- `index.tsx` — 导出 `TerminalPane`（默认导出）、buffer、设置 store 与会话客户端
- `TerminalPane.tsx` — 终端组件（键盘/粘贴输入、ResizeObserver、重连回放、失败/写入错误显示）
- `terminalBuffer.ts` — ANSI 屏幕缓冲（SGR 颜色、清屏、光标定位/显隐、跨 chunk 转义）
- `terminalSession.ts` — `terminal_create/input/resize/close/list` 与 `pty_subscribe` WS 命令封装
- `terminalSettingsStore.ts` — 字体设置持久化

后端真实 shell 位于 `backend/src/commands/terminal.ts`，协议类型位于 `shared/src/domain/terminal.ts`。完整说明见 `docs/subsystems/12-terminal.md`。
