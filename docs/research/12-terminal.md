# 12 — Terminal（终端）调研

来源：`github-app-no-soure/files/github-exe-extracted/assets/` 中的以下 chunk。

| 源 chunk | 角色 |
|---|---|
| `TerminalPane-CRWLYmey.js` | 懒加载包装：`t(p) => <ErrorBoundary?><TerminalPaneImpl .../></>` 形态；实际导出 `TerminalPane` 组件 |
| `TerminalPaneImpl-BbHotnC8.js` | 主体：xterm.js 终端实例、WebGL/DOM 渲染器切换、链接处理、右键菜单、粘贴、尺寸适配、启动错误面板 |
| `terminal-session-B_x7AoXs.js` | PTY 会话层：`pty_spawn` / `pty_subscribe` / `pty_write` / `pty_resize` / `pty_kill` / `pty_credit` / `pty_set_output_held` / `pty_exitstatus`；重放缓冲、命令完成 OSC、输出限流（hold/credit） |
| `terminal-session-LgSy2jJG.js` | 对外门面：`ensureTerminalSession`、`attachTerminalListener`、`setTerminalListenerLive`、`catchUpTerminalOutput`、`getTerminalReplayPosition`、`isTerminalSessionAlive`、`killAllTerminalSessions` 等 |
| `terminal-instance-cache-ElbXI2AJ.js` | 隐藏后保留的 xterm/WebGL 实例缓存、WebGL 上下文释放 |
| `terminal-focus-requests-C5uP3tdY.js` | 标签激活时的焦点请求登记（`tabActivation` / `onEnd`） |
| `useTerminalRenderer-CZkZgrUg.js` | `useTerminalRenderer` hook 与 `TerminalRenderPortal`（按 `surface` / `background` 优先级渲染同一终端的可见实例） |
| `terminalSettingsStore-Jy2pIzem.js` | 终端设置 store：`terminal.fontFamily`、`terminal.webgl`、字体列表、字体栈拼接 |
| `terminalFreezeTrace-CLBxLjxw.js`、`terminalLatencyDiagnostics-nSeHijF6.js`、`terminalLatencyProbe-C1qz0gkV.js` | 卡顿追踪与延迟诊断（仅遥测，无 UI） |
| `vendor-terminal-CTm5cmfX.js` / `vendor-terminal-DkTCHfhq.css` | xterm 运行库与 `.xterm*` 结构样式（已复制为 `frontend/src/styles/original/vendor-terminal.css`） |

## 1. 原版 `pty_*` 命令面（websocket 请求名，snake_case）

在 `terminal-session-B_x7AoXs.js` 中以 flat WS 命令形式出现：

- `pty_spawn` — 入参 `{ request }`：`cwd / cols / rows / shell / env / command`；返回 `{ ptyId }`
- `pty_subscribe` — 订阅输出（原版以二进制流返回；重放缓冲与 EOF 对齐）
- `pty_write` — 写输入 `{ ptyId, data }`
- `pty_resize` — `{ ptyId, cols, rows }`
- `pty_kill` — `{ ptyId }`
- `pty_credit` — `{ ptyId, consumedBytes }`，流控回执
- `pty_set_output_held` — `{ ptyId, held, sequence }`，返回数字 sequence
- `pty_exitstatus` — `{ ptyId }`，返回退出码（number 或 null）

## 2. 原版 OSC / 协议常量

- 提示符结束标记：`ESC ] 633 ; B BEL`（`\x1b]633;B\x07`）
- 命令完成标记前缀：`ESC ] 9999 ;`（`terminal-session-B_x7AoXs.js` 中 `fe = [27,93,57,57,57,57,59]`，即 `\x1b]9999;`，其后为十进制 exitCode，以 BEL 结束）
- 重放缓冲上限：`100_000` 字节（`_ = 1e5`）；单条输出 chunk 上限 512KB（`ee = 512*1024`）
- `TERMINAL_COMMAND_DONE_OSC` 在 `terminal-session-LgSy2jJG.js` 导出；重建共享协议中记为 `TERMINAL_COMMAND_DONE_OSC_PREFIX`

## 3. 原版 `TerminalPaneImpl` 结构（DOM / className / 文案）

最终渲染（从 chunk 尾部 JSX 产物还原）：

```jsx
<>
  {error ? (
    <div className="flex h-full items-center justify-center">
      <div>{error.title}</div>
      <div data-selectable="true">{error.description}</div>
    </div>
  ) : null}
  <div
    hidden={error !== null}
    className="relative h-full w-full p-3"
    data-terminal-id={terminalId}
    data-link-open-modifier={pressed ? 'pressed' : 'released'}
    style={{ backgroundColor: theme.background, fontFamily }}
  >
    <div ref={containerRef} className="h-full w-full">
      {/* xterm 创建 .xterm / .xterm-viewport / .xterm-screen / .xterm-helper-textarea */}
      {/* 调试徽标 */}
      {debug ? (
        <div className="absolute right-5 top-5 max-w-80">
          <Badge variant={renderer === 'webgl' ? 'success' : 'attention'}>{renderer === 'webgl' ? 'WebGL' : 'DOM'}</Badge>
          {detail ? <p className="mt-1 rounded-small bg-muted px-1.5 py-1 text-caption text-muted" data-selectable="true">{detail}</p> : null}
        </div>
      ) : null}
    </div>
  </div>
</>
```

设置中 / 不可用占位：

- 加载中：`Setting up session…`（`flex h-full items-center justify-center`，前缀 `mb-2 flex justify-center text-muted/70` 的 spinner）
- 不可用：`Terminal unavailable` + `Repository path unavailable.`（`data-selectable="true"`）
- 启动失败：`Terminal failed to start`，description 为错误消息
- 会话结束：`\x1b[2mShell session ended.\x1b[0m\r\n`

xterm 配置（chunk 中可见）：

- `fontSize: 12`、`lineHeight: 1.25`、`minimumContrastRatio: 3`、`scrollback: 2000`、`scrollbar: { width: 8 }`
- `convertEol: false`、`cursorBlink: true`、`allowProposedApi: true`、`vtExtensions: { kittyKeyboard: true }`
- 字体栈默认：`ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`

遥测事件名（原版）：`terminal.started`、`terminal.start_failed`、`terminal.exited`、`terminal.command_started`、`terminal.command_completed`，以及诊断事件 `write_dispatched`、`xterm_write`、`xterm_render`、`webgl-fallback`。

## 4. 主题变量（`main-DsiH8pLb.css`）

原版终端配色来自当前 color scheme 的 `terminal.*` 键，CSS 中暴露为：

- `--terminal-ansi-red / green / yellow / blue / magenta / cyan` 及 `--terminal-ansi-bright-*`
- `--terminal-cursor: var(--cv-category-1)`

本重建中颜色通过 `var(--terminal-ansi-*, 回退色)` 引用，背景 `var(--terminal-background, var(--background-color-surface, #ffffff))`，前景 `var(--terminal-foreground, var(--text-color-default, #1f2328))`。

## 5. 终端设置 store（`terminalSettingsStore-Jy2pIzem.js`）

- Store 名：`TerminalSettingsStore`
- 持久化键：`terminal.fontFamily`、`terminal.webgl`
- 默认字体族 `null` → `ui-monospace` 栈；字体族用 `"${family}", ${stack}` 拼接（转义换行、反斜杠、双引号）
- 内置字体候选列表：`ui-monospace`（System monospace）、`Courier New`、`Georgia`
- 字体加载：`list_system_fonts_page` RPC，100/页；本重建使用内置候选列表

## 6. 重建约束与取舍

- 包内不引入 xterm 依赖，终端改为「行式终端模拟」：DOM 沿用原版根节点 class 与 `data-terminal-id` / `data-link-open-modifier` 属性，内部使用原版 `.xterm` / `.xterm-viewport` / `.xterm-screen` / `.xterm-rows` 结构，原版 `vendor-terminal.css` 直接生效。
- 后端在进程内模拟 POSIX shell 与虚拟文件系统，输出经 WS 事件 `terminal_output` / `terminal_exit` 广播（原版为二进制 PTY 流，本协议为 JSON flat envelope）。
- 前端用自实现的 ANSI 屏幕缓冲（`TerminalBuffer`）解析 SGR 颜色、清屏、光标、退格、`\r`，输出到 `.xterm-rows`。

## 7. T16 对照核对（TerminalPane / TerminalPaneImpl / vendor-terminal）

逐字与结构对照 `TerminalPane-CRWLYmey.js`、`TerminalPaneImpl-BbHotnC8.js` 后确认并修正：

- 根节点：`<div className="relative h-full w-full p-3" data-terminal-id={terminalId} data-link-open-modifier={pressed?'pressed':'released'} style={{ backgroundColor: theme.background, fontFamily }}>`
  —— 内联 style 只有 `backgroundColor` 与 `fontFamily`，不含 `color`（前景色由 `.xterm` 主题控制，重建中放到 `.xterm` 元素上）。
- 内部容器：`<div ref={containerRef} className="h-full w-full" />`。
- 调试徽标（原版开发者设置开启时）：`<div className="absolute right-5 top-5 max-w-80">`，内含 `WebGL` / `DOM` 徽标与
  `<p className="mt-1 rounded-small bg-muted px-1.5 py-1 text-caption text-muted" data-selectable="true">{detail}</p>`；重建无 WebGL，未启用该徽标。
- 无路径（`cwd` 为空且无 workspace/transport）时原版不是空终端：
  - `isWorkspaceProvisioning === true && isActive` → 占位 `Setting up session…`，前缀 `<div className="mb-2 flex justify-center text-muted/70">` + small spinner；
  - 否则 → 标题 `Terminal unavailable`，描述 `Repository path unavailable.`（`data-selectable="true"`）。
  - 这两者与启动失败（`Terminal failed to start` + 错误消息）都使用 EmptyState：外层 `flex h-full items-center justify-center`，
  内容 `flex flex-col items-center justify-center text-center text-muted`（small：`min-h-40 py-6 px-4`），标题 `text-body-medium font-semibold text-default`，
  描述 `mt-1 text-body-ui text-muted`。
- 原版在 spawn 连接期间不显示 `Setting up session…`，xterm 宿主立即挂载；重建已移除 spawn 期的同文案遮罩。
- `shouldAutoFocus` 缺省等于 `isActive`（原版 `ue === undefined ? g : ue`），`focusRequestKey` 缺省 0。
- `data-link-open-modifier` 由平台链接修饰键（mac：Meta；其他：Ctrl）按下状态与 `isActive` 决定，松开/失焦回到 `released`。
- 字号与行高：`fontSize: 12`、`lineHeight: 1.25`、`minimumContrastRatio: 3`、`scrollback: 2000`、`scrollbar.width: 8`、
  `allowProposedApi: true`、`convertEol: false`、`cursorBlink: true`、`vtExtensions: { kittyKeyboard: true }`。
- 字体选择：原版 `resolveFontFamily(family, { availableFonts, requireInstalledMatch })` 在已加载字体列表中找不到（大小写不敏感）时回退到
  默认 `TERMINAL_FONT_STACK`；`setFontFamily` 在 `fontLoadComplete` 时丢弃未安装字体。重建的 `resolveTerminalFontFamily` 已补齐同样参数与回退。
- 右侧面板（full-height right panel）文案来自 `ChatPanel-CQdhw6-p.js` 的 `fullHeightLabels = { resize: 'Resize session panel', tabs: 'Session panel tabs', heading: 'Session' }`，
  标签页标签 `Files` / `Changes` / `Terminal` / `Context` 来自 `WorkspaceView-Chy-k-E3.js`；切换按钮 `Toggle panel` / `data-testid="review-panel-toggle"`。
