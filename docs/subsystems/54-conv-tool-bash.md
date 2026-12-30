# Subsystem 54 · 会话 Bash / 终端工具卡片（R4-08）

## 1. 职责与文件

| 路径 | 职责 |
|---|---|
| `frontend/src/features/conversation/BashTool.tsx` | 还原原版 bash/shell/command 工具卡片：命令展示、运行/成功/失败状态与退出码、输出区、空态、元信息 |
| `docs/research/54-conv-tool-bash.md` | 原版 bundle 依据与实现差异记录 |

依赖：`./types` 的 `ToolCardProps`、`./icons` 的 `TerminalIcon`/`ChevronRightIcon`、`./format` 的 `capitalizeFirst`/`formatTimestamp`。
不新增依赖、不改后端与共享协议。

## 2. 契约

```ts
export function BashTool({ message, className }: ToolCardProps): JSX.Element;
export default BashTool;
```

`ToolCardProps = { message: ConversationMessage; className?: string }`（由同轮 `types.ts` 提供）。
`message.arguments` 可为对象或 JSON 字符串（回退 `content` JSON）；`message.result` 可为字符串、数字、布尔或对象。

## 3. 解析规则

- 命令：`arguments.command | cmd | script`；参数缺失且 `content` 非 JSON 时取 `content`。
- 描述：`arguments.description | title`，首字母大写，缺省 `Bash`。
- cwd：`arguments.cwd | working_directory | workingDirectory | workdir | directory`（可选，展示在元信息）。
- 结果：
  - 字符串/数字/布尔直接作为输出；
  - `stdout`/`stderr`：只有 stderr 时输出 stderr；两者都有时 `stdout\n[stderr] stderr`；
  - `outputChunks`：按原版 `nO` 规则重建，流切换换行并插入 `[stream] `，回落普通输出插入 `[output] `；
  - `output | content | text`，嵌套 `result` 递归（最多 2 层），`error` 在失败且无输出时作为错误输出；
  - 退出码：`exitCode | exit_code | exitcode`，或尾部 `<... exit code N>` 标记。
- 尾部标记去除：`<shellId: X completed with exit code N>`、`<exited with exit code N>`、
  `<command started in detached background with shellId: X>`；含 detached 标记时记录为后台启动。
- 命令预览：去除开头 `cd "…" && ` / `cd '…' && ` / `cd … && `，换行压为空格。

## 4. 状态与文案

| 条件 | 徽标（`data-testid="tool-call-status"`） | 空输出文案 |
|---|---|---|
| `status` 为 `running`/`streaming` | `Running`（spinner，`bg-accent-muted text-accent`） | `Running…` |
| `status` 为 `failed`/`error` 或 `success === false`，或非零退出码且 `success !== true` | `Failed` / `Failed · exit N`（`bg-danger-muted text-danger`） | detached 且有退出码 → `Process exited with code N`，否则 `No output` |
| `status` 为 `cancelled`/`interrupted` | `Stopped`（`bg-attention-muted text-attention`） | `No output` |
| 其余 | `Completed`（`bg-success-muted text-success`） | detached 且无退出码 → `Started in background`，否则 `No output` |

- 有输出时在 `data-testid="tool-call-output"` 内渲染 `max-h-44 overflow-auto` 可滚动区域，失败整体 `text-danger`，否则 `text-muted`；
  命令区 `$ ` 提示符与命令文本（或 `(no command provided)`）。
- 运行中折叠态在标签后显示 `· <elapsed>`（`12s` / `1m 5s` / `1h 2m`），标签 `animate-pulse`；运行中展开时输出自动滚到底部。
- 默认运行中或失败时展开；失败时自动展开。点击触发器切换。
- 元信息 `dl[data-testid="tool-call-meta"]`：`Started`、`Working directory`（有 cwd 时）、`Duration`、`Output`（字节数）。

## 5. 结构与样式

- 根：`data-testid="tool-call-row"` > `data-testid="bash-tool-call"`（`data-a11y-chat-announcement="cli-command"`）。
- 触发器：`<button data-disclosure-row-button aria-expanded aria-label={`${label}: ${preview}`}>`，`TerminalIcon`、标签、折叠预览
  （`font-mono text-code-inline text-disabled max-w-[250px] truncate`）、计时、状态徽标、箭头。
- 展开体 class 逐字取自原版：卡片 `w-full overflow-hidden rounded-medium border border-muted bg-default`；
  命令区 `px-3 py-2` + `pre.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block.text-default`；
  输出区 `border-t border-muted` + `h-auto max-h-44 overflow-auto` + 同样的 `pre`；元信息 `dl` 使用原版 `UD` 的 class。
- ANSI：轻量 SGR 映射（0/1/2/3/4/22/23/24/39 与 30–37/90–97 → 现有语义色 class），其余 CSI 序列丢弃，原始文本不受影响。

## 6. 与原版差异

见 `docs/research/54-conv-tool-bash.md` 第 4 节：无 deferred/Raw 输出按钮、无 `Stored output`/`Sandbox`/审批行/backgroundTasks 关联；
新增轻量 ANSI 映射、运行中自动滚底、`Working directory` 元信息、`exitCode` 失败判定。

## 7. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：0 错误（在合并同轮 `types.ts` 的 `ToolCardProps` 定义后验证）。
- 未新增单元测试（本轮未分配测试文件）。
