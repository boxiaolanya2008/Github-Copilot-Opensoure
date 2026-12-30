# Subsystem 56 · 会话 Bash / 终端工具卡片（R5-05）

## 1. 职责与文件

| 路径 | 职责 |
|---|---|
| `frontend/src/features/conversation/BashTool.tsx` | 按原版 `useConversationTaskOpener` 的 `iO`/`oO`/`sO` 还原 bash/shell/powershell 工具卡片：disclosure 触发行、shimmer 运行态、折叠面板、`$ ` 命令区、输出区（等宽、保留换行、`max-h-44` 滚动、18 行/1200 字符夹紧 + Raw 弹窗）、空态、页脚元信息 |
| `docs/research/56-bash-card.md` | 原版 bundle 依据、DOM/class 对照、与重建协议的差异 |
| `docs/subsystems/56-bash-card.md` | 本文档 |

依赖：`./types`（`ToolCardProps`）、`./icons`（`TerminalIcon`）、`./useClipboard`、`../../components/ui/Dialog`。
不新增依赖，不改后端/共享协议，不创建 `ToolCardShell.tsx`（并行契约文件尚未合并，采用本地等效结构，见研究文档 §2.1）。

## 2. 契约

```ts
export function BashTool({ message, className }: ToolCardProps): JSX.Element;
export default BashTool;
```

`message.arguments` 可为对象或 JSON 字符串（回退 `content` JSON）；`message.result` 可为字符串、数字、布尔或对象。
工具名到本卡片的映射由 `toolRegistry.tsx` 维护（`bash` / `shell` / `terminal` / `command` / `run_command` /
`run_in_terminal` / `execute` / `execute_command` / `powershell` / `cmd` / `run_shell`）。

## 3. 解析规则

- 命令：`arguments.command | cmd | script`；参数缺失且 `content` 非 JSON 时取 `content`；`trim()`，空显示 `(no command provided)`。
- 描述：`arguments.description | title`，首字母大写，缺省 `Bash`。
- cwd：`arguments.cwd | working_directory | workingDirectory | workdir | directory`（可选，见元信息）。
- 结果：字符串/数字/布尔直接作为输出；对象支持 `stdout`/`stderr`（`stdout\n[stderr] stderr`）、`outputChunks`
  （原版 `nO` 重建规则）、`output|content|text`、嵌套 `result`（≤2 层）、`error`；失败时优先 `error`。
- 退出码：`exitCode | exit_code | exitcode`，或 `message.exitCode`，或尾部 `<... exit code N>` 标记。
- 尾部标记去除：`<shellId: X completed with exit code N>`、`<exited with exit code N>`、`<command started in detached background with shellId: X>`。
- 预览命令：去开头 `cd "…" && ` / `cd '…' && ` / `cd … && `，`[\r\n]+` 压为空格并 `trim()`。

## 4. 状态与文案

| 条件 | 头部表现 | 折叠态附加 | 空输出文案 |
|---|---|---|---|
| `status` 为 `running`/`streaming` | 标签 shimmer（`[data-text-shimmer]` 2s / 0.65） | `· <formatElapsed>`（`Ns` / `Nm` / `Hh Mm`） | `Running…` |
| detached 且无退出码 | 普通标签 | — | `Started in background` |
| detached 且有退出码 | 普通标签 | — | `Process exited with code N` |
| 失败（`failed`/`error`、`success === false`、`isError`、非零退出码且 `success !== true`） | 普通标签 | — | `No output`（输出区 `text-danger`） |
| 其余（含 `cancelled`/`interrupted`） | 普通标签 | — | `No output` |

原版内联 bash 卡片头部没有状态胶囊和 chevron；默认折叠，点击切换，不因失败自动展开。

## 5. 结构与样式（原版 class）

- 根：`flex justify-start`（`data-testid="tool-call-row"`）> `w-full min-w-0`（`margin-bottom: 8px`）>
  `div[data-testid="bash-tool-call"][data-a11y-chat-announcement="cli-command"]`。
- 触发按钮：`group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default`，
  `data-disclosure-row-button`、`aria-expanded`、`aria-label`（`标签: 预览` 或标签）、展开时 `data-panel-open`。
- 折叠面板：`grid transition-[grid-template-rows] ease-[cubic-bezier(0.32,0.72,0,1)]`，200ms；内层
  `min-h-0 overflow-hidden` + 展开后 `-mx-1 -mb-1 px-1 pb-1 pt-1`，`data-collapsible-panel-clip-state`。
- 卡片：`w-full overflow-hidden rounded-medium border border-muted bg-default`。
- 命令区：`div.px-3.py-2[data-selectable]` > `pre.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block.text-default`
  = `span.select-none.text-muted` `$ ` + 命令。
- 输出区：`div.border-t.border-muted[data-testid="tool-call-output"]`；有输出时 `relative w-full` >
  `absolute top-2 right-3 z-10` Raw 按钮（夹紧时） + `div[data-selectable].h-auto.max-h-44.overflow-auto.py-2.px-3(+pr-24)`
  > `pre.min-w-0.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block`（失败 `text-danger`，否则 `text-muted`）。
- 空态：`div.px-3.py-2.text-body-ui.leading-body-ui.text-muted`。
- 页脚：`dl[data-testid="tool-call-meta"][data-agent-transcript-ancillary]`，
  `flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted`；
  项 `dt.shrink-0.text-muted` + `dd.min-w-0.break-words.text-default`。
- Raw 弹窗：`Dialog`（`width="xlarge"`、`position="center"`），标题 `Raw command output`，正文等宽 `pre`，页脚 `Copy raw output`。

## 6. 元信息与长输出

- `Started`：`formatStartedAt` → `Dec 30, 2026 · 3:04 PM`（en-US 12 小时制，原版 `Ng` 格式）。
- `Duration`：原版 `Mie`：`52ms` / `1.2s` / `1m 0s` / `2m 5s` / `1h 2m`；优先 `completedAt - startedAt`，否则 `message.durationMs`。
- `Output`：`N B` / `N.N KB|MB|GB|TB`（UTF-8 字节数）。
- R6-03：`Working directory` 与 `Exit code` 已从 UI 与解析中移除（原版无）。
- 夹紧：>18 行或 >1200 字符时卡片内截断并显示 `Raw command output` 按钮；弹窗展示完整输出。

## 7. 与原版差异

见 `docs/research/56-bash-card.md` §3：无 deferred/materialize RPC（Raw 弹窗直接展示完整输出）、无后台任务 store、
无 autoApproval/Sandbox、命令不做 shiki 高亮、无 ANSI 解析、无自动滚底、默认折叠、`Working directory`/`Exit code`/
`durationMs` 回退为重建扩展。

R6-03 起已移除 `Working directory` / `Exit code` 两个非原版页脚项（原版 `qie` 页脚只含 Started / Duration / Stored output|Output / Sandbox），`cwd` 不再参与展示；卡片只展示 `$ 命令` 与输出。

## 8. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：`BashTool.tsx` 0 错误；分支基线已有 `toolRegistry.tsx`
  6 处 `McpElicitationDialogProps` 类型错误（属 R4-31/PR #227，与本次改动无关）。
