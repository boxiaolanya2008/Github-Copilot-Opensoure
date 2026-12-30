# 54 — 会话终端 / Bash 工具卡片（R4-08）

原版依据：`github-app-no-soure/files/github-exe-extracted/assets/useConversationTaskOpener-Bff7rtj7.js`
（工具卡片分派与渲染所在 chunk；`Conversation-DTjFx5aJ.js` 只负责时间线壳层，bash 渲染在动态导入的
`useConversationTaskOpener` 中）。前端实现：`frontend/src/features/conversation/BashTool.tsx`，
子系统说明见 `docs/subsystems/54-conv-tool-bash.md`。

## 1. 原版分派与组件

- 工具名归一化后经 `nle = { bash: () => iO, ... }` 映射到变体组件；`bash` 变体为 `iO`，纯文本输出，
  不依赖 `vendor-terminal`（xterm 终端仅用于右侧终端面板与后台任务详情）。
- `iO({ toolCall, sessionId, flush })`：`div[data-testid="bash-tool-call"][data-a11y-chat-announcement="cli-command"]`
  = 触发行 `MT`（`icon` + 标签区 + 展开箭头）+ 折叠体 `sT`（展开时渲染 `oO`）。
- `sO(toolCall, sessionId)` 解析状态与输出；`oO` 渲染命令区、输出区 `data-testid="tool-call-output"`、审批行与页脚 `JD`。
- 标签：`description.trim()` 首字母大写，缺省 `Bash`；折叠时附加单行命令预览（`max-w-[250px] truncate font-mono
  text-code-inline text-disabled`），运行中标签用脉动动画（`Gl`），折叠且运行时在标签后追加 `· <elapsed>`
  （`yb`/`Cb` 定时器，`lO` 格式：`12s` / `1m 5s` / `1h 2m`）。
- 预览命令：`zD` 去掉开头 `cd "…" && `（单/双引号与无引号三种写法，正则
  `/^cd\s+(?:"(~?\/[^"]*)"|'(~?\/[^']*)'|(~?\/\S+))\s*&&\s*/s`），`BD` 把 `[\r\n]+` 压成空格并 `trim()`。
- aria-label 为 `标签: 预览`（无预览时仅标签）。

## 2. 原版输出解析（`sO`）

- 命令：`arguments.command`（仅 `typeof === 'string'`，`trim()`）；空时正文显示 `(no command provided)`。
- 命令语言：`toolName === 'powershell' ? 'powershell' : 'shellscript'`。
- 状态：`status === 'running'` 运行中；`status === 'failed'` 失败。
- 结果文本：失败取 `toolCall.error ?? ''`，否则 `toolCall.result ?? ''`；若存在 `deferredToolOutput` 取其后缀，
  `prefixComplete === false` 为部分预览（额外提示 `Partial preview. Open raw command output to load the complete output.`）。
- 去标记：`HD` 去掉尾部 `<shellId: X completed with exit code N>` / `<exited with exit code N>` 与
  `<command started in detached background with shellId: X>` 并 `trim()`；后者捕获 shellId 用于关联背景任务。
- `nO(output, outputChunks)`：当 `outputChunks` 拼接等于 `output` 且含 `stream` 时重建分段文本：
  流切换处换行并插入 `[<stream>] `，从流回到普通输出时插入 `[output] `。
- 输出存在判定：去标记后非空（`Fu`，并决定是否显示 Raw 按钮/夹紧提示 `qe`）。
- 空输出文案（`aO = 'No output'`）：
  - 运行中或后台任务进行中：`Running…`（U+2026）
  - 有 detached shellId 但尚无对应后台任务：`Started in background`
  - 后台任务已完成且有退出码：`Process exited with code ${exitCode}`
  - 其余：`No output`
- 输出区：`data-testid="tool-call-output"` 外层 `div.border-t.border-muted`；
  有输出时 `div.relative.w-full > div[data-selectable].h-auto.max-h-44.overflow-auto.py-2.px-3 > pre.min-w-0.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block`，
  失败 `text-danger`，否则 `text-muted`；输出经 `FD`（纯文本/链接/行内代码文本渲染器，`inlineCode: false`）渲染，无 ANSI 解析。
  无输出时 `div.px-3.py-2.text-body-ui.leading-body-ui.text-muted`。
- 命令区：`div.px-3.py-2[data-selectable] > pre.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block.text-default`
  = `span.select-none.text-muted` 文本 `$ ` + 命令（或 `(no command provided)`）；已折叠外层：
  `w-full overflow-hidden rounded-medium border border-muted bg-default`（flush 模式为 `w-full`）。
- 页脚元信息 `JD` → `UD` → `dl[data-testid="tool-call-meta"][data-agent-transcript-ancillary]`，
  样式 `flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted`；
  `qie` 生成项：`Started`（原版时间格式）、`Duration`（完成且 `completedAt >= startedAt`）、
  `Stored output` / `Output`（超过阈值时的字节大小）、`Sandbox`（`Enforced` / `Not enforced` / `Ran outside sandbox`）。
- 审批：`autoApproval.status === 'approved'` 时在输出区与页脚之间插入审批行（`KD`）。
- 后台任务卡片另有状态徽标（`aae`）：`Running`（accent 胶囊 + spinner）、`Completed`、
  `Failed` / `Failed · exit ${exitCode}`、`Stopped`；这是原版 `exit` 文案的出处。

## 3. 本次还原（`BashTool.tsx`）

契约：`export function BashTool({ message, className }: ToolCardProps)`，`ToolCardProps` 来自 `./types`
（`{ message: ConversationMessage; className?: string }`）。

- 触发器：`TerminalIcon` + 标签（`description` 首字母大写，否则 `Bash`）+ 折叠态单行预览 + 运行中计时（`· 12s`），
  右侧状态徽标（`Running` 带 spinner / `Completed` / `Failed · exit N` / `Stopped`）与展开箭头；
  按钮带 `data-disclosure-row-button`、`aria-expanded`、`aria-label`。运行中标签 `animate-pulse`（替代原版 `Gl`）。
- 展开体：外层卡片 `w-full overflow-hidden rounded-medium border border-muted bg-default`；命令区逐字沿用原版结构、
  class 与 `$ ` 前缀；输出区 `data-testid="tool-call-output"`、`max-h-44 overflow-auto`、`data-selectable`、
  错误 `text-danger`；空态使用原版文案（`Running…`、`Started in background`、`Process exited with code N`、`No output`）。
- 参数解析：`arguments` 对象或 JSON 字符串（回退 `content` JSON）；`command`/`cmd`/`script`；
  可选 `cwd`（`cwd`/`working_directory`/`workingDirectory`/`workdir`/`directory`）；`description`/`title`。
  无参数对象且 `content` 非 JSON 时把 `content` 当作命令。
- 结果解析：字符串/数字/布尔；对象支持 `stdout`、`stderr`（合并为 `stdout\n[stderr] stderr`）、
  `outputChunks`（按原版 `nO` 规则加 `[stream] ` 前缀）、`output`/`content`/`text`、嵌套 `result`、
  `error`、`exitCode`/`exit_code`；也支持从尾部 `<... exit code N>` 标记提取退出码。
- 预览与去标记：逐字复用原版 `CD_PREFIX_RE`、`SHELL_COMPLETED_RE`、`DETACHED_RE` 与应用顺序。
- 元信息：`Started`、`Working directory`（当参数含 cwd）、`Duration`、`Output`（字节数），
  `dl[data-testid="tool-call-meta"]` 沿用原版结构/class。
- 折叠：默认运行中或失败时展开，失败时自动展开；运行中展开时输出区自动滚到底部，折叠时显示已运行时长。

## 4. 与原版的差异

- 不实现原版 `deferredToolOutput`/Raw 输出按钮/夹紧提示（`Partial preview…`、`Raw command output`）与 `tool-call-meta`
  中的 `Stored output`/`Sandbox` 项（当前消息协议没有延迟输出、sandbox、backgroundTasks 字段）。
- 原版无 ANSI 解析（转义序列原样显示）；本实现做轻量 SGR 映射：`0/1/2/3/4/22/23/24/39` 与 30–37/90–97
  映射到现有 Tailwind 语义色（`text-danger`/`text-success`/`text-attention`/`text-accent`/`text-disabled`/`text-default`），
  其余 CSI 序列丢弃，未识别码忽略；不新增依赖。
- 原版 `status` 驱动的任务徽标在后台任务卡片中，这里将同样的文案（`Failed · exit N` 等）用于工具行状态徽标，
  并将 `exitCode` 纳入失败判定（非零且 `success !== true` 视为失败）。
- 原版无自动滚动；运行中展开时本实现自动滚到底部。
- 原版 `Started`/`Duration` 使用原版时间与时长格式函数；本实现 `Started` 复用 `formatTimestamp`（本地时区 `h:mm`），
  `Duration`/计时采用原版 `lO` 的 `12s` / `1m 5s` / `1h 2m` 格式，`Output` 采用 `N B` / `N.N KB`。
- 不渲染审批行（`autoApproval`），当前 `ConversationMessage` 无该字段；不关联 `backgroundTasksBySession`。
- 原版失败时输出区红色同样适用；本实现保留。
