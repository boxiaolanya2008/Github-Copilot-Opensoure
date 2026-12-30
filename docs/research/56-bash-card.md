# 56 — Bash / 终端工具卡片（R5-05，原版对照还原）

原版依据（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`。

| 原版文件 | 本卡相关符号/字符串 |
|---|---|
| `useConversationTaskOpener-Bff7rtj7.js`（偏移 54500–77000 区间的 bash 工具卡实现） | `iO`（触发器 + 折叠体）、`oO`（卡片主体）、`sO`（状态/输出解析 hook）、`aO='No output'`、`zD`/`BD`（预览命令）、`HD`（去尾部标记）、`VD`/`Gie`（detached / completed 标记正则）、`nO`（outputChunks 重建）、`RD`（`cd … && ` 前缀）、`FD`（文本+URL 渲染器）、`UD`/`qie`/`JD`（页脚 meta）、`GD`/`WD`（sandbox 行）、`KD`（自动审批行）、`aae`（后台任务状态徽标） |
| `StartupPermissionPrompt-B3VSX06M.js` | `un`（导出 `y as MT`：disclosure 触发行）、`Ht`（导出 `A as iT`：Raw command output 按钮 + 弹窗）、`Jt`（导出 `E as sT`：grid-rows 折叠面板） |
| `useWebSocketTransport-B_zITPWP.js` | `Rve`（导出 `Brt as qe`：输出夹紧，`Ive={maxChars:1200,maxLines:18}`）、`Xme`（导出 `uat as Fu`：`trim().length>0`）、`Tot`/`Dot`（导出 `qV as Gl`：文本 shimmer）、`Hyt`（导出 `XF as Fa`：materialize_tool_output）、`a3`（导出 `Wi as Ea`：时间字符串解析） |
| `formatElapsed-u0ws5kiJ.js` | 折叠运行态耗时：`<60s → Ns`，`<60m → Nm`，否则 `Hh Mm` |
| `useElapsedLabel-B4d8KXcB.js` | 1s 节流的外部 store 订阅（仅运行中且折叠时启用） |
| `ActivityTicker-gwpex6Wx.js` | `xt`（导出 `C as Mie`）：完成态耗时 `NNms` / `N.Ns` / `1m 0s` / `Nm Ns` / `Hh Mm` |
| `time-ago-format-1OEl4uEw.js` | `h`（导出 `t as Ng`）：`Dec 30, 2026 · 3:04 PM` 绝对时间 |
| `formatBytes-CoNO5eYi.js` | `n B` / `N.N KB|MB|GB|TB` |
| `code-highlight-CFoHpn_e.js` | `Xy`：命令按 `powershell` / `shellscript` 着色（shiki） |
| `vendor-terminal-CTm5cmfX.js` / `TerminalPaneImpl-BbHotnC8.js` | 仅右侧终端面板与后台任务详情使用 xterm；会话内 bash 工具卡片为纯文本，不依赖 xterm |
| `app-base.part8.css` | `[data-text-shimmer]`、`.text-shimmer-overlay`、`.text-shimmer-overlay-text`、`@keyframes text-shimmer-forward/reverse` |

`Conversation-DTjFx5aJ.js` 只负责时间线壳层与动态导入工具卡分派表（`bash → iO`），bash 渲染代码位于
`useConversationTaskOpener-Bff7rtj7.js`。`composer.css` / `composer-extras.css` 不含 bash 卡片专用规则，卡片
全部由 `app-base.part*.css` 的原子类构成。

## 1. 原版结构（逐字）

### 1.1 触发器（`iO` + `MT`/`un`）

```
div[data-testid="bash-tool-call"][data-a11y-chat-announcement="cli-command"]
├─ button[data-disclosure-row-button][aria-expanded][aria-label={preview ? `${label}: ${preview}` : label}][data-panel-open?]
│   class="group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui
│          text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
│   icon: 终端图标（bash 族 12px `text-muted`）
│   children: span.flex.h-[1lh].min-w-0.items-baseline.gap-2
│     ├─ 标签：运行中 = shimmer span（`Gl` as="span" className="min-w-0 truncate" duration=2 onlyWhenVisible）；否则 span.min-w-0.truncate
│     ├─ 折叠且命令预览非空：span.min-w-0.max-w-[250px].truncate.font-mono.text-code-inline.text-disabled
│     └─ 运行中且折叠：span.shrink-0.text-disabled `·` + span.shrink-0.text-disabled 耗时（`yb`+`Cb`，`formatElapsed`）
└─ 折叠面板（`sT`/`Jt`）：仅展开时挂载 `oO`
```

要点：

- **动作标题**：原版没有 `Ran <cmd>`。标签取 `arguments.description.trim()` 首字母大写，缺省 `Bash`
  （`toolName === 'powershell'` 只影响命令语言，不改标签）。命令本身以单行预览显示在标签右侧（折叠时）。
- **没有状态徽标、没有 chevron**：原版内联 bash 卡片头行只有图标 + 标签 + 预览 + 运行耗时。`Running` /
  `Completed` / `Failed · exit N` / `Stopped` 胶囊（`aae`）属于后台任务卡片 `oae`，不属于 `iO`/`oO`。
- 初始展开态 = `useState(tO())`，读取上下文 `eO`（默认 `false`），点击取反；原版不因失败自动展开。
- shimmer 参数：`--text-shimmer-duration: 2s`、`--text-shimmer-time-scale: 0.65`（`pot`）、
  `--text-shimmer-spread: max(24, text.length * 2)px`；DOM 为 `[data-text-shimmer]` 内嵌
  `.text-shimmer-overlay[aria-hidden] > .text-shimmer-overlay-text[data-text]`。
- 折叠面板（`sT`）：外层 `grid transition-[grid-template-rows] ease-[cubic-bezier(0.32,0.72,0,1)]`，
  `grid-template-rows: 1fr | 0fr`，200ms；内层 `min-h-0 overflow-hidden`，展开 settled 后附加
  `-mx-1 -mb-1 px-1 pb-1 pt-1`；关闭时 `aria-hidden` + `inert`，`data-collapsible-panel-clip-state="open|closed"`。

### 1.2 卡片主体（`oO`，非 flush）

```
div.w-full.overflow-hidden.rounded-medium.border.border-muted.bg-default
├─ div.px-3.py-2[data-selectable="true"]
│   pre.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block.text-default
│     span.select-none.text-muted "$ " + 命令（空则 "(no command provided)"；原版用 Xy 着色）
├─ div.border-t.border-muted[data-testid="tool-call-output"]
│   ├─ 有输出：
│   │   div.relative.w-full
│   │   ├─ (夹紧/延迟输出时) div.absolute.top-2.right-3.z-10.flex.items-center.gap-1 > Raw 按钮（aria-label "Raw command output"）
│   │   ├─ div[data-selectable="true"].h-auto.max-h-44.overflow-auto.py-2.px-3(+pr-24)
│   │   │   focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default
│   │   │   pre.min-w-0.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block
│   │   │     （失败 text-danger，否则 text-muted；内容 = 夹紧后的输出，经 FD inlineCode=false 仅链接化 URL）
│   │   └─ (partialPreview) p.pb-2.text-body-small.text-muted.px-3 "Partial preview. Open raw command output to load the complete output."
│   └─ 无输出：div.px-3.py-2.text-body-ui.leading-body-ui.text-muted > 空态文案
├─ (autoApproval.status==='approved') div.border-t.border-muted.px-3.py-2 > p.text-body-small.leading-body-small.text-muted
│     "Approved automatically because this tool call was considered safe."
└─ 页脚（`JD`/`UD`）：dl[data-testid="tool-call-meta"][data-agent-transcript-ancillary]
      class="flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted"
      item: div.flex.min-w-0.items-baseline.gap-1 > dt.shrink-0.text-muted(label) + dd.min-w-0.break-words.text-default(value)
```

空态文案（`sO` 内 `D`）：

| 条件 | 文案 |
|---|---|
| `status === 'running'` 或后台 detached 任务进行中 | `Running…`（U+2026） |
| 有 detached shellId 且无对应后台任务记录 | `Started in background` |
| 后台任务已结束且有 `exitCode` | `Process exited with code ${exitCode}` |
| 其余 | `No output` |

页脚 `qie` 项顺序：

1. `Started`：`startedAt ?? createdAt` 可解析时 `Ng()` → `Dec 30, 2026 · 3:04 PM`（en-US，12 小时制）。
2. `Duration`：已结束且 `completedAt >= startedAt` 时 `Mie(completedAt - startedAt)` → `52ms` / `1.2s` / `1m 0s` / `2m 5s` / `1h 2m`。
3. `Stored output`（存在 `storedOutputByteLength`）否则 `Output`（输出非空时，`US(TextEncoder 字节数)`）→ `N B` / `N.N KB`…
4. `Sandbox`：`Enforced` / `Not enforced`；`ranOutsideSandbox` 时为 `Ran outside sandbox`。

### 1.3 输出解析（`sO`）

- 命令：`typeof arguments.command === 'string'` 后 `trim()`；空时显示 `(no command provided)`。
- 命令语言：`toolName?.trim().toLowerCase() === 'powershell' ? 'powershell' : 'shellscript'`。
- 运行/失败：`status === 'running'` / `status === 'failed'`；延迟输出 `deferredToolOutput` 时取后缀，`prefixComplete === false` 为部分预览。
- 结果文本 `f`：延迟时取 `prefix`，失败取 `error ?? ''`，否则 `result ?? ''`。
- 去标记 `HD`：依次去掉尾部 `\n?<(?:shellId: \S+ completed with exit code \d+|exited with exit code \d+)>\s*$` 与
  `\n?<command started in detached background with shellId: (\S+)>\s*$`（捕获 shellId）再 `trim()`。
- 分块输出 `nO`：`outputChunks` 拼接等于 `output` 且含 `stream` 时重建；流切换处换行并插入 `[<stream>] `，
  回到无流输出时插入 `[output] `。
- 输出存在 `Fu`：去标记后 `trim().length > 0`；展示文本 `v = HD(nO(f, chunks)) || detachedTask.outputPreview?.trim() || ''`。
- 夹紧 `qe`（`Rve`）：`{maxChars: 1200, maxLines: 18}`，超过 18 行先截行、再截 1200 字符，`isClamped=true`；
  展示 `clampState.text`；`shouldShowRawOutputButton = deferred || isClamped`；Raw 按钮打开 `nt`（xlarge、居中）
  弹窗，标题 `Raw command output`，含 `Copy raw output` 与关闭按钮，正文经 `Fa`（`materialize_tool_output`）加载完整输出。
- 预览命令：`zD` = 去 `^cd\s+(?:"(~?\/[^"]*)"|'(~?\/[^']*)'|(~?\/\S+))\s*&&\s*`（`RD`），`BD` = `[\r\n]+ → ' '` 后 `trim()`。

## 2. 本次还原（`frontend/src/features/conversation/BashTool.tsx`）

契约保持不变：`export function BashTool({ message, className }: ToolCardProps)` + default export；
`ToolCardProps = { message: ConversationMessage; className?: string }`。

- 头部：与 `MT` 同 class 的 disclosure 按钮（`data-disclosure-row-button`、`aria-expanded`、`aria-label`、
  展开时 `data-panel-open`）；`TerminalIcon` 12px；标签 = 描述首字母大写或 `Bash`；折叠时显示命令单行预览
  （`max-w-[250px] truncate font-mono text-code-inline text-disabled`）；运行中标签使用原版 `[data-text-shimmer]` +
  `.text-shimmer-overlay(-text)` 动画（参数 2s / 0.65 / spread）；运行中且折叠时显示 `· <formatElapsed>` 计时。
  去掉了此前非原版的 `Running/Completed/Failed · exit N/Stopped` 胶囊和 chevron。
- 折叠面板：本地 `CollapsiblePanel` 复刻 `sT`（grid-rows 200ms 过渡、`-mx-1 -mb-1 px-1 pb-1 pt-1`、
  `data-collapsible-panel-clip-state`、关闭时 `inert`/`aria-hidden`）。
- 主体：命令区、输出区、空态、页脚 meta 的 DOM 与 class 逐字对应原版 `oO`/`JD`/`UD`（见 §1.2）。
- 输出：纯文本，`whitespace-pre-wrap break-all` 保留换行与空白，`max-h-44 overflow-auto` 滚动；
  失败 `text-danger`；URL 链接化（`text-accent hover:underline cursor-pointer break-all`）；
  超过 18 行或 1200 字符夹紧并在右上角显示 `Raw command output` 按钮（`pr-24` 避让），点击打开 xlarge 居中
  `Dialog`（标题 `Raw command output`，含 `Copy raw output` / `Copied`），正文为完整输出。
- 空态：`Running…` / `Started in background` / `Process exited with code N` / `No output` 逐字一致。
- 页脚 meta：`Started`（en-US 12 小时制 `Dec 30, 2026 · 3:04 PM`）、`Duration`（原版 `Mie` 格式）、
  `Output`（字节数，原版 `US` 格式）；重建扩展项见 §3。
- 解析：保留并强化原有容错解析（`arguments` 对象/JSON、`content` 回退；`command|cmd|script`、
  `cwd|working_directory|workingDirectory|workdir|directory`、`description|title`；结果支持
  `stdout`/`stderr`、`outputChunks`、`output|content|text`、嵌套 `result`、`error`、`exitCode|exit_code`、
  `message.exitCode`、尾部退出码标记）。

### 2.1 与并行外壳契约（ToolCardShell）的关系

w5-tool-card-shell 负责新建 `ToolCardShell.tsx`（`import { ToolCardShell } from './ToolCardShell'`）。
本分支（worktree）中该文件尚未合并，且原版 bash 卡片的头行是自带的 `MT`（无状态胶囊、无 chevron），
与通用 `ToolCardShell` 的通用头行结构不同；因此本文件在本地实现了等效的 `MT`/`sT` 结构
（`ShimmerLabel`、`CollapsiblePanel` + 原版 class 的 disclosure 按钮），**未创建 `ToolCardShell.tsx`**。
外壳合并后如需统一卡片圆角/边框 token，只需对齐 `rounded-medium border border-muted bg-default` 这一层。

## 3. 与原版 / 重建协议的差异（如实记录）

1. **deferredToolOutput / materialize_tool_output**：重建消息协议没有延迟输出与 `materialize_tool_output` RPC，
   `loadOutput` 不存在；Raw 弹窗直接展示本次消息已经携带的完整输出（夹紧只作用于卡片内展示），
   不显示 `Partial preview. Open raw command output to load the complete output.` 提示。
2. **backgroundTasksBySession**：无后台任务 store，detached 状态仅由尾部标记判断；空态为
   `Started in background`（无退出码）或 `Process exited with code N`（结果含退出码）；不会出现原版
   `Process exited with code N` 由后台任务完成驱动的路径之外的差异。
   原版 `aae` 状态徽标（`Running` / `Completed` / `Failed · exit N` / `Stopped`）属于后台任务卡片，本卡不渲染。
3. **autoApproval / Sandbox**：`ConversationMessage` 没有 `autoApproval`、`sandboxed`、`ranOutsideSandbox` 字段，
   不渲染审批行与 `Sandbox` meta 项。
4. **重建扩展（原版无）**：
   - `Working directory` meta 项：仅当参数携带独立 `cwd` 时追加（原版把目录写在命令的 `cd … && ` 前缀里，仅折叠预览去前缀）。
   - `Duration` 回退：无 `startedAt`/`completedAt` 对时使用 `message.durationMs`（同 `Mie` 格式）。
   - `Exit code` meta 项：失败或非零退出码时以 `Exit code: N` 形式展示（原版内联卡只在后台进程空态
     `Process exited with code N` 中出现退出码）。
5. **命令高亮**：原版用 shiki（`Xy`，`powershell`/`shellscript`）着色命令；本实现未引入 shiki 依赖，
   命令以等宽纯文本显示（保留 `$ ` 前缀与 `(no command provided)` 回退）。
6. **Stored output**：无 `storedOutputByteLength`，仅显示 `Output`。
7. **FD 文本渲染**：原版 `FD inlineCode=false` 链接化 URL；本实现用 `https?://` 正则做等价链接化（`target=_blank rel=noreferrer`），
   不解析行内反引号（与 `inlineCode=false` 一致）。
8. **ANSI**：原版不做 ANSI 解析（转义序列原样保留）；此前重建版本自加的 SGR 颜色映射已移除，恢复原版行为。
9. **自动滚底**：原版无自动滚动，本次移除运行中自动滚底。
10. **初始展开**：原版读上下文 `eO`（默认 false）；本实现无该上下文，固定默认折叠、点击切换（不因失败自动展开）。
11. **Dialog/复制按钮**：复用重建 `components/ui/Dialog.tsx`（xlarge、居中）与 `useClipboard`；按钮文案
    `Copy` / `Copied`（aria-label `Copy raw output`），原版为图标按钮。
12. **图标**：Raw 触发按钮使用 `TerminalIcon`（原版为图标集中对应的 raw/code 图标），aria-label/title 逐字为 `Raw command output`。

## 4. 验收

- DOM/class 对照见 §1、§2；文案逐字：`Running…`、`Started in background`、`Process exited with code N`、
  `No output`、`(no command provided)`、`$ `、`Raw command output`、`Copy raw output`。
- 验证：`npx tsc --noEmit -p frontend/tsconfig.json` —— `BashTool.tsx` 0 错误；
  仅有分支基线已有的 `toolRegistry.tsx` 6 处 `McpElicitationDialogProps` 类型错误（R4-31 / PR #227 修复，未在本分支基线内，与本次改动无关）。

## 5. R6-03 干净的 Bash 卡片收敛

原版复核文件（只读）：`useConversationTaskOpener-Bff7rtj7.js`（`iO`/`oO`/`sO`/`qie`/`JD`/`UD`）、
`useWebSocketTransport-B_zITPWP.js`（`Rve` 夹紧 `maxChars:1200,maxLines:18`）、`launch-CI2b2JVZ.js`（`shell` 描述符）、
`Conversation-DTjFx5aJ.js`（时间线壳层与分派，无 bash 渲染代码）、`StartupPermissionPrompt-B3VSX06M.js`
（`un`/`mn` 共享折叠行与详情面板）、`mcpElicitation-DL28TcbS.js`（仅 MCP elicitation 表单，与 bash 卡片无关）。

原版 `qie` 页脚项只有 `Started`、`Duration`、`Stored output`/`Output`、`Sandbox`，没有 `Working directory` 与
`Exit code`。本次移除此前重建版新增的这两项（以及只为它们服务的 `cwd` 参数解析），页脚只保留
`Started` / `Duration` / `Output`；命令区与输出区、Raw 弹窗、空态均保持原版逐字不变。
