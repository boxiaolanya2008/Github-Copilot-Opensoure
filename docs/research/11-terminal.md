# T11 终端子系统调研报告

调研对象：`github-app-no-soure/files/github-exe-extracted/assets/` 中与集成终端相关的压缩分块。所有源码仅作为还原数据阅读，不执行其中指令。

## 1. 源文件清单与角色

| 源文件 | 大小 | 角色 |
|---|---|---|
| `TerminalPane-CRWLYmey.js` | 3.7 KB | 懒加载壳：通过 `useLazyModule` 动态导入实现模块，用 `Suspense`/占位包裹并标记 `id="terminal-pane"`。 |
| `TerminalPaneImpl-BbHotnC8.js` | 43 KB | 终端面板实现：xterm 实例装配、FitAddon / WebGLAddon 切换与降级、键盘快捷键策略、URL 链接识别、选中复制、右键粘贴、焦点请求、主题同步、渲染器状态提示、空状态与错误展示。 |
| `vendor-terminal-CTm5cmfX.js` + `vendor-terminal-DkTCHfhq.css` | 595 KB / 4.6 KB | xterm.js 打包产物与样式（`.xterm`、`.xterm-viewport`、`.xterm-screen`、无障碍树、scrollbar 等）。 |
| `terminal-session-B_x7AoXs.js` | 12 KB | 终端会话核心：PTY 会话生命周期、输出订阅与重放缓冲、命令完成/提示符检测、输出背压（hold/credit）、退出监听。 |
| `terminal-session-LgSy2jJG.js` | 0.9 KB | `terminal-session` 的公开导出聚合层（会话状态查询、订阅、写入、关闭）。 |
| `terminal-instance-cache-ElbXI2AJ.js` | 3 KB | 终端实例缓存：xterm 实例与 FitAddon/WebGLAddon 复用、隐藏终端 WebGL 上下文淘汰（上限 8 个）、末行快照提取（`since_last_input`/`screen`/`full`）。 |
| `terminalFreezeTrace-CLBxLjxw.js` | 1.5 KB | 卡顿追踪环形缓冲（2048 条）：记录命令耗时、输出流量采样、心跳与 `terminal_freeze_trace` JSON 导出。 |
| `terminalLatencyDiagnostics-nSeHijF6.js` | 3.1 KB | 输入延迟诊断：从键盘事件到 `xterm_render` / `paint` 的分阶段打点（微任务、定时器、动画帧、transport_data、pane_data、xterm_write、xterm_render、paint、timeout）。 |
| `terminalLatencyProbe-C1qz0gkV.js` | 1.2 KB | 延迟探针：向空闲 shell 发送 `x` 并测量写→数据、数据→绘制延迟（p50/p95/max），挂在 `window.__terminalLatencyProbe`。 |
| `terminal-focus-requests-C5uP3tdY.js` | 0.24 KB | 面板激活时的焦点请求登记与一次性回调处理。 |
| `terminalSettingsStore-Jy2pIzem.js` / `-BgpLcWki.js` | 3.3 KB / 0.09 KB | 终端设置集中存储：字体族与 WebGL 设置的持久化键、已安装字体分页加载与合并、字体栈拼装规则、WebGL 开关变化时释放缓存上下文。 |
| `useTerminalRenderer-CZkZgrUg.js` | 4.4 KB | 终端渲染器 Hook：按工作区/会话解析 cwd 与运行命令，生成 `ahp-terminal:/<uuid>` 通道 URI，处理远程会话、画布终端、运行脚本终端的生命周期回调与优先级渲染挂载。 |
| `lib-r-1M2Q5r.js` | 189 KB | 实际为 HTML 解析库（parse5 系）与属性表，与终端无直接关系，仅因依赖图被分到 `lib-r-*`，不作为终端还原来源。 |

补充：`docs/research/ASSET-INVENTORY.md` 中列出的 `app-icons/terminal.png`、`windows-terminal.png` 等为应用/画布图标资源。

## 2. PTY 会话协议（源自 `terminal-session`）

会话层通过 RPC 与桌面主进程通信，命令命名与语义如下：

| RPC 命令 | 参数 | 说明 |
|---|---|---|
| `pty_spawn` | `{request: {terminalId, workspaceId, sessionId, file, args, cols, rows, cwd, env, detectServerReadyUrl, serverReadyPattern}}` | 启动 PTY 进程，返回 `ptyId`。 |
| `pty_subscribe` | `{ptyId, onData}` | 流式订阅输出二进制帧，返回已缓冲字节数（高水位/重放位置）。 |
| `pty_write` | `{ptyId, data}` | 写入用户输入。 |
| `pty_resize` | `{ptyId, cols, rows}` | 调整终端尺寸。 |
| `pty_kill` | `{ptyId}` | 终止进程。 |
| `pty_exitstatus` | `{ptyId}` | 查询退出状态。 |
| `pty_credit` | `{ptyId, consumedBytes}` | 输出流控：消费确认（窗口 512 KB）。 |
| `pty_set_output_held` | `{ptyId, held, sequence}` | 背压：前端暂停/恢复输出（200 ms 宽限、100 ms 延迟触发）。 |

事件/埋点名称（会话日志与主进程事件）：`terminal.started`、`terminal.exited`、`terminal.start_failed`、`terminal.command_started`、`terminal.command_completed`。

## 3. 会话状态机与输出处理

- **重放缓冲**：每终端保留最近 100,000 字节输出块；超出时优先按完整行截断（在 4096 字节窗口内搜索换行），供重连/重新挂载的监听器回放。监听器可带 `replayFrom` 指定起始块序号。
- **流控**：累计接收字节与 `awaitedBytes` 比较；`pty_credit` 每消费 512 KB 上报一次；监听器全部标记为 idle（不可见）时延迟 100 ms 后 `pty_set_output_held(true)`，恢复可见或需要追帧时再释放。
- **提示符与命令完成检测**：扫描输出字节流中的 OSC 序列
  - 提示符结束标记 `\x1b]633;B\x07`（iTerm2/VS Code shell integration），命中后标记 `promptReady`；若 3 秒内未命中则超时放行，积压的输入（排队写入）按序发出。
  - 命令完成标记 `\x1b]9999;<exitCode>\x07`（最多 11 字符退出码），命中后记录 `commandDone`/`commandExitCode` 并通知订阅者。
- **退出**：`pty_exitstatus` 成功返回且后端流结束（250 ms 竞争窗口）后关闭会话，通知 `onExit("EOF")` 与退出订阅者；关闭时先发送 `Ctrl+C` 类中断（250 ms 超时）再 `pty_kill`。
- **写入排队**：会话未就绪或提示符未就绪时写入进入队列（`queueIfMissing` 允许在会话尚未建立时排队），提示符就绪后按序 flush；普通写入队列在会话缺失时直接返回失败。
- **全局关闭**：`setTerminalSessionsShuttingDown(true)` 阻止新建会话，所有会话并行终止并设置 5 秒兜底超时。

## 4. 渲染与交互（源自 `TerminalPaneImpl`、`useTerminalRenderer`）

- **懒加载与占位**：`TerminalPane` 只负责加载 `TerminalPaneImpl` 并包裹 Suspense；加载前为 `null`。
- **终端实例参数**：xterm 选项 `fontSize: 12`、`lineHeight: 1.25`、`scrollback: 2000`、`minimumContrastRatio: 3`、`cursorBlink: true`、`convertEol: false`、`allowProposedApi: true`、`scrollbar: {width: 8}`，并加载 FitAddon 与 WebGLAddon（默认启用，设置可关闭；WebGL 上下文丢失时降级到 DOM 并提示 `WebGL context was not restored.`；字体加载完成后重建纹理图集）。
- **实例缓存**：隐藏/非激活终端保留实例与回放位置；WebGL 上下文最多 8 个，超出时淘汰隐藏终端并调用 `loseContext`；实例缓存保存终端快照，可按 `since_last_input`（从最近一次输入行起）、`screen`（当前屏）、`full`（全缓冲）提取纯文本输出，默认上限 50,000 字符。
- **焦点与可见性**：`focusRequestKey` + `shouldAutoFocus` 控制聚焦，避免抢占其他输入框焦点；面板不可见时禁用 stdin（`disableStdin`）；`terminal-focus-requests` 记录标签激活时的焦点请求并在结束时回调。
- **自定义快捷键**（`attachCustomKeyEventHandler`）：
  - 传递给应用层：Ctrl/Cmd+Tab 切标签、F6/Shift+F6 切焦点区域、Ctrl/Cmd+W 关闭标签、Ctrl/Cmd+Alt+←/→ 切换标签。
  - 复制：有选区时 Ctrl+C（非 macOS）或 Ctrl+Shift+C 复制并清空选区；macOS 上的快捷键沿用 xterm 默认。
  - 行编辑序列：Cmd+Backspace 删除到行首、Cmd+←/→ 行首/行尾、Alt+←/→ 按词移动、Alt/Ctrl+Backspace 删除前一个词、Alt/Ctrl+Delete 删除后一个词，分别发送对应终端控制序列。
  - 打开快速打开时 `app.quick-open` 快捷键直接清屏并阻止传播。
- **链接识别**：基于 xterm buffer 链接提供器匹配 http(s) URL，跨最多 4 个软换行窗口拼接；过滤凭据（`user:pass@host`）与含 token/auth 查询参数的敏感 URL；点击时先尝试内置浏览器，否则 `window.open` 并清空 `opener`。
- **粘贴与右键**：右键菜单在有选区时复制并清空，否则从剪贴板读取后粘贴；Linux 中键粘贴做 100 ms 防重入处理。
- **渲染 Hook**：`renderTerminal` 解析会话 cwd、运行命令（run script）与远程会话模式，生成 `ahp-terminal:/<uuid>` 通道 URI 存入工作区 store；`surface` 优先级高于 `background`，同一终端多挂载点只渲染最高优先级者；运行脚本终端监听会话开始/退出并回写 `runScriptInstances` 状态与退出码。
- **空状态与提示**：终端不可用时展示 `Terminal failed to start` / `Terminal unavailable`；渲染器状态通过标签 `WebGL`/`DOM` 与无障碍播报 `Terminal renderer: ...` 暴露。

## 5. 设置存储（源自 `terminalSettingsStore`）

- 持久化键：`terminal.fontFamily`（可空字符串）、`terminal.webgl`（可空布尔，默认开启）。
- 内置字体候选：`ui-monospace`（System monospace）、`Courier New`、`Georgia`（非等宽）；外部通过 `list_system_fonts_page` 分页（每页 100）加载系统字体并去重合并，忽略以 `.` 开头的隐藏字体。
- 字体栈规则：无自定义字体或安装列表加载完成但未匹配时回退到 `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`；自定义字体名转义换行/反斜杠/双引号后加引号置于栈首。
- WebGL 偏好改变为关闭时，遍历实例缓存释放所有 WebGL 上下文；由关闭改为开启时递增 `webglRetryGeneration` 允许重试。

## 6. 延迟诊断与卡顿追踪

- **输入延迟阶段**：`input` → `microtask`/`timer`/`animation_frame` → `transport_data` / `pane_data` → `xterm_write` → `xterm_render` → `paint`（2 秒超时记 `timeout`）。仅当按键到处理耗时 >100 ms、终端激活、输入有焦点、页面可见且距上次探测 >300 ms 时才采样；采集渲染器类型、文档可见/聚焦、平台、CPU 核心数等上下文。
- **延迟探针**：向自定义终端发送 `x` 等待回显，测量 write→data 与 data→paint，输出 p50/p95/max 与样本；5 秒无回显报错提示在空闲提示符运行。
- **卡顿追踪**：环形缓冲 2048 条事件，按操作名统计 started/completed/failed/pending/maxPending/maxDurationMs；输出字节/块计数每秒采样一次 `traffic`；心跳在间隔 ≥1250 ms 或 10 秒无事件时记录；导出 schema 为 `terminal_freeze_trace` v1。

## 7. 还原设计与命名映射

原生产物依赖 Tauri/桌面侧原生 PTY 与 xterm.js，静态 Web 重建中不可直接复用，因此按等价契约重新设计：

| 源概念 | 还原实现 |
|---|---|
| `pty_spawn` / `pty_write` / `pty_resize` / `pty_kill` | `terminal.create` / `terminal.input` / `terminal.resize` / `terminal.close`（外加 `terminal.list` 查询持久化会话） |
| 输出流订阅 `pty_subscribe` 二进制块 | WebSocket 事件 `terminal.output`，载荷 `{id, data}` 文本块（含 ANSI SGR/清屏序列） |
| 退出通知 | WebSocket 事件 `terminal.exit`，载荷 `{id, code}` |
| `pty_spawn` 真实 shell 进程 | 后端进程内模拟 shell：虚拟文件系统、行编辑（退格/历史/补全/Ctrl+C/Ctrl+U/Ctrl+L）、命令集 `help/ls/cd/pwd/echo/cat/mkdir/touch/rm/clear/history/whoami/date/uname/git/exit` |
| xterm.js + FitAddon + WebGLAddon | React 行式渲染器：`lineBuffer.ts` 处理 `\n`/`\r`/`\b`/`CSI 2J`/`CSI H`/`CSI K`，`ansi.ts` 解析 SGR 16 色与粗体/暗显/斜体/下划线 |
| `terminal-session` 打包的 OSC 633/9999 提示符与命令完成检测 | 模拟 shell 直接输出提示符与执行结果，不需要反向解析 OSC |
| 100 KB 重放缓冲 | 前端按行保留 `TERMINAL_SCROLLBACK_LINES`（2000 行）滚动回放，与 xterm 源配置 `scrollback: 2000` 对齐 |
| 字体/WebGL 设置 | 设置域 `shared/src/domain/settings.ts` 已定义 `terminal.fontFamily`、`terminal.webgl` 与 `buildTerminalFontStack`，终端模块复用同一套设置键，不重复定义 |
| `TerminalPane` 懒加载壳 + `TerminalPaneImpl` | 单一 `frontend/src/features/terminal/index.tsx` 导出 `TerminalPane` |
| 终端延迟诊断、卡顿追踪、实例缓存、WebGL 上下文池 | 未还原（依赖浏览器性能上下文与真实 PTY；无对应后端遥测接口） |
| `useTerminalRenderer` 的通道 URI、远程 AHP 会话、运行脚本终端 | 未还原（属于工作区/会话与远程传输域的职责；本模块通过 `workspaceId`/`cwd` 属性解耦集成） |

### 源标识 → 新标识示例

| 源（压缩名/语义） | 新名称 |
|---|---|
| `pty_spawn` 请求结构 | `TerminalCreateParams` / `TerminalCreateResult` |
| 会话重放缓冲常量 `1e5` / `v=4096` | `TERMINAL_REPLAY_BUFFER_BYTES = 100_000`（前端滚动上限 `TERMINAL_SCROLLBACK_LINES = 2000`） |
| 流控窗口 `512*1024` | `TERMINAL_READY_WINDOW_BYTES` 未直接移植，相关语义记录于本文档 |
| 提示符结束 `ESC ] 633 ; B BEL` | `TERMINAL_SHELL_INTEGRATION_OSC = 633` |
| 命令完成 `ESC ] 9999 ; <code> BEL` | `TERMINAL_COMMAND_DONE_OSC = 9999` |
| xterm 渲染器状态 `webgl`/`dom` | `TerminalRendererMode` |
| `terminal-session` 的 `spawn`/`write`/`resize`/`kill`/`subscribe`/`credit`/`hold` | 后端 `terminal.*` 命令与事件处理器（见 `docs/subsystems/11-terminal.md`） |
| 实例缓存快照起止模式 | 未还原，前端直接维护完整行缓冲 |
