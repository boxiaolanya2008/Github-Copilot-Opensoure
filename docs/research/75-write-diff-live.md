# 75 — 写入/创建/编辑/删除文件卡片逐行实时 diff（R8-03）

## 原版依据（只读 bundle：`github-app-no-soure/files/github-exe-extracted/assets`）

- `useConversationTaskOpener-Bff7rtj7.js`
  - `h$(toolCall, sessionId)`：参数经 `ed(arguments)` 解析，路径取 `file_path` / `path`（缺省 `unknown file`）；
    `m$(toolName)` 区分 Create / Edit；Create 读 `content` / `file_text`，Edit 读 `old_string`/`old_str` 与
    `new_string`/`new_str`；`hasContent = oldString || newString`。
  - `g$`（write/create/edit 卡片）：`v = isCreate ? 'Create' : 'Edit'`，`data-a11y-chat-announcement` 为
    `file-create` / `file-edit`，`data-testid="edit-tool-call"`；行末统计 `TS {insertions, deletions, size:'ui'}`
    （完成且未失败、非 running 时渲染），running 时显示 `…`；图标走 `ZD`（write/create 为代码/文件图标，
    failed 为 `Ah` 错误图标）。
  - `_$`（卡片主体）：失败时 `nZ(error)`；有内容且非失败时渲染 `xT` + 底部 `JD` footer
    （`data-testid="tool-call-meta"`，含 Started / Duration / Output 等）。
  - `apply_patch`（`cZ`）：多文件 patch 统计 `sZ`，单文件 `oZ` 生成 `Create/Edit/Delete <basename>` 标题。
- `DiffViewer-DRsaPty8.js`
  - diff 行模式：外层 `isolate overflow-x-hidden overflow-y-auto`，限制高度后底部按钮
    `Show full diff`（`border-muted border-t bg-[color-mix(...)] px-3 py-2 ...`），与现有 class 一致。
- `diffRenderShared-CM_26_rf.js`
  - 行容器：`flex h-full min-w-0 w-full items-center font-mono text-[12px] leading-[20px]`；
  - 行号：`flex h-full w-10 shrink-0 items-center justify-end pr-1 text-right select-none`；
  - 符号列：`flex h-full w-4 shrink-0 items-center justify-center text-center select-none`；
  - 行色：add → `bg-diffBlob-addLine` / 符号 `text-diffBlob-addSign` / 左侧 3px `bg-diffBlob-additionNum`；
    del → `bg-diffBlob-delLine` / `text-diffBlob-delSign` / `bg-diffBlob-deletionNum`；
    context → `bg-default`，符号 `text-muted`；行号色 `text-diffBlob-lineNum`。
- CSS：`styles/original/diff-surface.css`（`.diff-row-add/.diff-row-del/.diff-row-ctx` 与上述变量）、
  `styles/original/app-base.part3.css`（`.bg-diffBlob-*`、`.text-\[color\:var\(--text-color-diffBlob-lineNum\)\]`）、
  `app-base.part4.css`（`.text-diffBlob-addSign/-delSign/-lineNum`）、`app-base.part8.css`（`.diff-change-outline`）。
- 语法高亮：复用现有 `features/viewers/highlight.ts` 的 `tokenizeLines` 与 `viewers.css` 的 `.tok-*`
  （颜色来自原版 `--syntax-color-*` token，`app-base.part1.css` 已定义）。
- `useWebSocketTransport-B_zITPWP.js` / `conversationApi.ts`：工具消息在运行中持续更新
  （`tool.execution_partial_result` 累积 output，`status: 'running' | 'streaming'`）；R8-01/R8-02 在后端广播
  `arguments_delta`，前端约定在消息上携带 `streaming` / `partialArguments`（累积的部分 JSON 字符串）。

## 实现

- `WriteFileTool.tsx` 内导出共享解析与渲染helper（本分支尚未合并 R8-10 `ToolCodeView` / R8-19 `lineDiff`，
  不新建这两个文件，先实现等价逻辑，后续可替换为 import）：
  - `readToolArguments(message)`：按 `partialArguments` → `arguments` → `argumentsDelta` → `content` 优先级取参数；
    先尝试 `JSON.parse`，失败时 `extractPartialRecord` 逐字段解码未闭合的 JSON 字符串（支持转义、`\uXXXX`、
    末尾不完整转义丢弃、嵌套 `arguments`/`args`/`input` 字符串递归解包），因此 `content`/`path`/`old_string`/
    `new_string` 在模型输出参数过程中逐字符增长。
  - `buildCreateRows(content, path)`：Create 全部为 `+` 行，行号 1..N，按扩展名 `detectFileLanguage` + `tokenizeLines`
    着色。
  - `computeDiffRows(oldText, newText, path)`：行级 LCS（先裁剪公共前后缀，限制 600 行、表上限 4,000,000），
    输出 `add`/`del`/`context` 与新旧行号、语法 token、增删统计。
  - `DiffLines`：按 `diffRenderShared` 原版 class 渲染：行号列（`w-10` 右对齐）+ 符号列（`w-4`）+
    `.tok-*` 着色文本；`data-diff-line` / `data-diff-old-line` / `data-diff-new-line` 供测试与滚动定位。
  - `ToolMetaFooter`：`tool-call-meta` 页脚（Started / Duration / Lines / Output 字节，格式与 ViewTool 一致）。
- `WriteFileTool`（Create）：标题 `Create <basename>`（tooltip 完整路径），图标换成 `CodeIcon`（`<>`），
  绿色 `+N` 统计（完成态显示），默认折叠；流式且首次出现内容时自动展开（用户手动切换后不再强制展开），
  内容追加时滚动容器自动滚到底部；保持 `data-testid="edit-tool-call"`、`data-a11y-chat-announcement="file-create"`。
- `EditFileTool`（Edit/apply_patch）：同样流式解析；Edit 显示 `-` 红 / `+` 绿 / 上下文 diff 与统计，patch 走原有
  `*** Begin Patch` 解析；流式自动展开与滚动跟随；标题/图标/testid 保持契约。
- `DeleteFileTool`：使用共享流式解析，删除内容按 `-` 行 + 行号 + 高亮渲染；标题 `Delete <basename>`，
  面板头 `Deleting/Deleted <path>`。
- 长文件：超过 200 行折叠显示 `Show full diff`，点击展开全部（原版按钮 class）。

## 流式行为细节

- 已渲染行以索引为 key，追加新行时 React 复用既有行节点，不重排、不清空；文本只在旧行原有内容不变时增长。
- Edit 流式时 `new_string` 增长会重算 diff，公共前缀裁剪保证已匹配行稳定为 `context`/`add`；重新计算只影响尾部。
- 流式期间标题统计按原版规则隐藏（显示 `…`），完成后显示 `+N` / `-N +N`；面板内统计在完成态显示。
- 参数解析失败（JSON 尚未闭合且未识别到任何字段）时，不渲染空卡片内容，显示 `…`/`Loading…`，不抛错。

## 验收

- `npx tsc --noEmit -p frontend/tsconfig.json`
- `npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts`

## 已知差异 / 后续

- 本分支无 `ToolCodeView.tsx` / `lineDiff.ts`（归 R8-10 / R8-19）；合并后可把本地 `DiffLines`/`computeDiffRows`
  替换为共享契约（`ToolCodeView({ diffLines })`、`computeLineDiff(old,new)`）。
- 语法高亮复用 `viewers/highlight.ts` 轻量 tokenizer，非完整 TextMate；原版高亮由 Web Worker
  （`highlight_rows`）完成，保色近似。
- 原版 diff 有旧/新双行号槽（48px + 48px）与 intraline 词级高亮；工具卡片内当前为单行号槽（取对应的
  old/new 行号），未实现词级高亮。
- 流式增量字段 `partialArguments` 由 R8-01/R8-02 提供；本组件同时兼容 `arguments` 为增量字符串与
  `argumentsDelta`。
