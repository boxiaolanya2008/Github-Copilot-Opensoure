# 80 — Bash / PowerShell 命令卡片（R8-09）

Owned paths: `frontend/src/features/conversation/BashTool.tsx`,
`docs/research/80-bash-card.md`, `docs/subsystems/80-bash-card.md`。

## Purpose

会话时间线中的 bash / shell / terminal / powershell 工具调用卡片。还原原版
`useConversationTaskOpener-Bff7rtj7.js` 的 `iO`（触发行）+ `oO`（主体）+ `sO`（状态解析）+
`JD`/`UD`/`qie`（页脚 meta），对应原版 `StartupPermissionPrompt-B3VSX06M.js` 的 `MT`（触发行）与
`sT`（折叠面板）。R8-09 补齐三处：命令语法着色、输出区复制按钮与滚动条、组内子工具紧凑布局。
原版依据与差异详见 `docs/research/80-bash-card.md`。

## Exports

| Export | Kind | Contract |
|---|---|---|
| `BashTool` | named + default | `(props: BashToolProps) => JSX.Element`；`BashToolProps extends ToolCardProps`（`message: ConversationMessage; className?: string`） |
| `BashToolProps` | interface | 额外可选 `compact?: boolean`（组内子工具，首行 chevron + 标题、更紧行距、等效 flush）、`flush?: boolean`（原版 `oO` flush：无边框/圆角）、`quietWhenEmpty?: boolean`（原版 `oO` quietWhenEmpty：空输出且文案为 `No output` 时隐藏输出段） |
| `tokenizeCommand(command, language)` | function | `language: 'powershell' \| 'shellscript'` → `{ text, scope }[]`，纯函数，供调试/抽查 |

注册：`toolRegistry.tsx` 的 `TOOL_CARD_ALIASES` 把 `bash|shell|terminal|command|run_command|run_in_terminal|
execute|execute_command|powershell|cmd|run_shell` 指向 `BashTool`。`ToolCallRow.tsx` 也以
`renderRegisteredTool(message)` 走同一条路径。

## DOM / testid 契约

```
div[data-testid="tool-call-row"]                         外层行（marginBottom 8，compact 为 4）
└─ div[data-testid="bash-tool-call"][data-a11y-chat-announcement="cli-command"]
   ├─ button[data-disclosure-row-button][aria-expanded][aria-label="<Label>[: <preview>]"][data-panel-open?]
   │    默认：TerminalIcon + Label + 折叠预览(max-w-[250px] mono text-disabled) + 运行中 · elapsed
   │    compact：ChevronRightIcon(rotate-90 when open) + Label + 预览 + elapsed，text-body-small / gap-1.5
   └─ CollapsiblePanel (grid-rows 200ms, data-collapsible-panel-clip-state=open|closed, inert when closed)
      └─ 卡片体：默认 `w-full overflow-hidden rounded-medium border border-muted bg-default`；compact/flush 为 `w-full`
         ├─ div[data-selectable][px-3 py-2 | py-2]
         │   pre.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block.text-default
         │     ├─ span[data-testid="bash-command-prompt"].select-none.text-muted  "$ "
         │     └─ <HighlightedCommand>（token span[data-syntax-token=<scope>][style=color:var(--syntax-color-*)>）
         │        或 "(no command provided)"
         ├─ div[data-testid="tool-call-output"].border-t.border-muted     （quietWhenEmpty 时可能省略）
         │   ├─ 有输出：div.relative.w-full
         │   │   ├─ 浮层 div.absolute.top-2.right-3.z-10.flex.items-center.gap-1
         │   │   │   ├─ button[data-testid="bash-output-copy"][aria-label="Copy output"][data-copied?]
         │   │   │   └─ (仅夹紧) button[aria-label="Raw command output"].TerminalIcon
         │   │   └─ div[data-selectable].max-h-44.overflow-auto.py-2(+px-3).pr-12|pr-24 + 滚动条工具类
         │   │       pre...(失败 text-danger[data-output-state="error"]，否则 text-muted) > URL 链接化文本
         │   └─ 无输出：div.text-body-ui.leading-body-ui.text-muted > 空态文案
         └─ dl[data-testid="tool-call-meta"][data-agent-transcript-ancillary] > Started / Duration / Output
```

Dialog（仅夹紧输出时由 Raw 按钮打开）：`title="Raw command output"`，`width="xlarge"`，`position="center"`，
正文 `<pre>` 展示完整输出，底部按钮 aria-label `Copy raw output`（文案 `Copy` / `Copied`）。

## 行为要点

- 标签：`arguments.description | title` 首字母大写，缺省 `Bash`；不入参时命令原样以 `$ ` 行显示。
- 命令语言：`toolName === 'powershell'` → `powershell`，其余 `shellscript`（原版 `sO`）。
- 语法着色：使用重建 CSS 中已有的 `--syntax-color-*` 变量（constant=蓝、keyword=红、string、entity=紫、
  variable=橙、comment=灰；`$var` 等 `variable.other` 继承默认前景色）。作用域映射见 research 文档 §2。
- 输出夹紧：`maxLines 18`、`maxChars 1200`（原版 `Ive`）；夹紧时显示 Raw 按钮，右上角复制按钮复制完整输出。
- 空态文案：`Running…` / `Process exited with code N`（detached 或失败且非零退出码且无输出）/
  `Started in background` / `No output`。
- 页脚：`Started`（`Dec 30, 2026 · 7:11 PM`，en-US 12h）、`Duration`（`781ms` / `1.2s` / `1m 0s` / `1h 2m`，
  无完成时间时回退 `message.durationMs`）、`Output`（`117 B` / `1.0 KB`，按 UTF-8 字节数）。
- 结果解析兼容：`arguments` 对象或 JSON 字符串、`command|cmd|script`、`description|title`；结果支持
  `stdout`/`stderr`、`outputChunks`（流切换插入 `[stream] `）、`output|content|text`、嵌套 `result`、
  `error`、`exitCode|exit_code`、`message.exitCode`、尾部 `<... completed with exit code N>` 标记。

## 与外壳的关系

- 不依赖 `ToolCardShell.tsx`：沿用原版 `MT` 自带头行（无状态胶囊、非 compact 无 chevron），compact 时按任务
  要求提供 chevron + 标题的组内子工具样式。
- 插件/组渲染方可直接传 `compact` / `flush` / `quietWhenEmpty`；`toolRegistry` 的 `ComponentType<ToolCardProps>`
  签名不受影响。

## 测试

- `tests/conversation-tools.test.ts`：`BashTool` 命名导出与注册表别名。
- `tests/conversation-components.test.ts`：组件源码契约。
- `tests/r6-tool-cards-clean.test.ts`：无 `Show input` / 原始 JSON 参数块。
- 验证命令：`npx tsc --noEmit -p frontend/tsconfig.json`；
  `npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts tests/r6-tool-cards-clean.test.ts`。
