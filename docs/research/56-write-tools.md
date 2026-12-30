# 56 — 写文件 / 创建 / 编辑 / 删除工具卡片还原调研（R5-04）

本文记录第五轮对原版 Copilot 桌面端（`github-app-no-soure/files/github-exe-extracted/assets/`）中
写文件 / 创建 / 编辑 / 删除工具卡片的取证结果，以及重建实现
（`frontend/src/features/conversation/{WriteFileTool,EditFileTool,DeleteFileTool}.tsx`）的对照与取舍。
原版文件只读，仅用于行为、DOM、class 与逐字文案取证。R4 的 `docs/research/54-conv-tool-files.md` 给出过函数级索引，
本轮补充了容器/面板/行渲染的原版 class 依据。

## 1. 原版文件与符号

| 符号（原版混淆名） | 文件 | 作用 |
|---|---|---|
| `g$` | `useConversationTaskOpener-Bff7rtj7.js` | `edit-tool-call` 卡片根组件（创建/编辑共用；`data-a11y-chat-announcement` 为 `file-create` 或 `file-edit`） |
| `_$` | 同上 | 展开体：失败且无内容时 `nZ(error)`；`hasContent && !failed` 时渲染 `xT` diff 卡片；`qD` 自动批准徽标 |
| `h$(toolCall, sessionId)` | 同上 | 数据解析：`m$(name)` 判断 create（`create`/`write`/`write_file`）；路径取 `file_path`/`path`，缺失为 `unknown file`；创建取 `content`/`file_text`，编辑取 `old_string`/`old_str` 与 `new_string`/`new_str` |
| `MT`（`un`） | `StartupPermissionPrompt-B3VSX06M.js` | 折叠行头按钮（`button[data-disclosure-row-button][aria-expanded][data-panel-open]`） |
| `sT`（`Jt`） | 同上 | 展开容器：`grid transition-[grid-template-rows] ease-[cubic-bezier(0.32,0.72,0,1)]` 200ms，内层 `min-h-0 overflow-hidden`，展开态外加 `-mx-1 -mb-1 px-1 pb-1 pt-1` |
| `xT`（`rr`） | 同上 | 文件 diff 卡片：调用 `mn`（面板外壳）+ `nr`（文件名头）+ DiffViewer `_t`（`hideLineNumbers: true`）+ `footer` |
| `mn` / `nr` | 同上 | 文件卡片面板：`mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default`；头 `px-3 py-1.5 border-b border-muted`；内容 `data-testid="tool-call-output"`；文件名头 `flex min-w-0 max-w-full items-center gap-1.5 text-muted` + 12px 文件图标 + `block min-w-0 truncate` |
| `TS` | `DiffStat-CjerlshW.js` | 增删统计：`inline-flex items-center gap-1 whitespace-nowrap text-body-ui leading-body-ui`，`span.text-success`(`+N`)、`span.text-danger`(`-N`)，都为 0 时不渲染 |
| `_t`（`wt`） | `DiffViewer-DRsaPty8.js` | diff 行视图；工具卡片传入 `originalContent`、`newContent`、`hideLineNumbers: true`，不传 `contextLines`/`maxLines` |
| `d(ae)` | `diffRenderShared-CM_26_rf.js` | 行 class：add → `bg-diffBlob-addLine`，del → `bg-diffBlob-delLine`，context → `bg-default`；符号颜色 `text-diffBlob-addSign` / `text-diffBlob-delSign` / `text-muted`；左侧强调条 `bg-diffBlob-additionNum` / `bg-diffBlob-deletionNum` |
| `J`（accordion 图标） | `accordion-BKLkmnUX.js` | 行头图标：默认图标在 hover/焦点/open 时淡出，同位置出现旋转 90° 的 chevron（`group-hover:opacity-0` 等） |
| `Yme` / `d5e` / `u5e` | `useWebSocketTransport-B_zITPWP.js` | 标题与播报类别：`edit`/`create`/`write` 基础标题 `Edit <basename>`，`file-create` 分支把 `Edit ` 改写为 `Create `；`file-edit` 仍为 `Edit <basename>`；`apply_patch` 走 `$pe` 拆分为 `Create`/`Edit`/`Delete <basename>` |
| `nZ(error)` | `useConversationTaskOpener-Bff7rtj7.js` | 错误块：`div.rounded-medium.px-3.py-2 > div.whitespace-pre-wrap.break-all.text-body-ui.leading-body-ui.text-danger[data-selectable]` |
| `JD` / `qie` / `UD` | 同上 | 元信息 `data-testid="tool-call-meta"`：`Started`、`Duration`、`Output`、`Stored output`、`Sandbox` |

`Conversation-DTjFx5aJ.js` 只负责工具调用行的分发与无障碍播报；`ChatPanel-CQdhw6-p.js` 仅约 1 KB，只导入会话槽位，不含卡片 DOM。
原版 CSS 中 `bg-diffBlob-addLine`、`bg-diffBlob-additionNum`、`text-diffBlob-addSign` 等规则在
`frontend/src/styles/original/app-base.part3.css`（902/906 行）与 `part4.css`（120 行）以及 `part8.css`（5672 行起）中存在；
`group-data-panel-open:rotate-90` / `:opacity-0` / `:opacity-100` 在 `app-base.part5.css`（649 行起）。

## 2. 原版 DOM / class 对照（重建实现）

### 2.1 行头（创建 / 编辑 / 删除共用结构）

```
div[data-testid="edit-tool-call" | "delete-tool-call"]
  button.group.flex.w-full.cursor-pointer.items-center.gap-2.rounded-small.text-left.text-body-ui.leading-body-ui.text-muted.hover:text-default
         [data-disclosure-row-button][aria-expanded][data-panel-open?]
    span.relative.flex.shrink-0.items-center.justify-center.size-3.5
      span[data-disclosure-visual="default"]  失败为 ToolIcon(text-danger)，创建/编辑/删除分别为 CreateFileIcon/FileIcon/DeleteFileIcon
      span[data-disclosure-visual="chevron"]  ChevronRightIcon，hover/焦点/展开时出现并旋转 90°
    span.min-w-0.truncate (title=完整路径)   Create <basename> | Edit <basename> | Delete <basename>
    span.inline-flex.items-center.gap-1.whitespace-nowrap.text-body-ui.leading-body-ui  (text-success +N / text-danger -N)
    span.shrink-0.text-disabled …  (运行中)
```

标题逐字依据：`Create <basename>`（`d5e` 改写）、`Edit <basename>`（`Yme` edit 分支）、补丁单文件 `Create`/`Edit`/`Delete <basename>`、多文件 `Edit N files`。
注意：任务 brief 里写的 “Edited <path>” 在原版工具卡片中并不存在——原版编辑工具卡片标题就是 `Edit <basename>`；
`Edited <displayPath>` 是独立文件变更查看器 `sr`（`Edit` 事件）的标题。重建工具卡片按原版使用 `Edit <basename>`，完整路径放在 `title` 与展开面板中。

### 2.2 展开体

```
div.grid.transition-[grid-template-rows].ease-[cubic-bezier(0.32,0.72,0,1)].duration-200
  div.min-h-0.overflow-hidden.-mx-1.-mb-1.px-1.pb-1.pt-1
    错误块：div.rounded-medium.px-3.py-2 > div.whitespace-pre-wrap.break-all.text-body-ui.leading-body-ui.text-danger[data-selectable][data-testid="tool-call-error"]
    文件面板：div.mb-2.w-full.overflow-hidden.rounded-medium.border.border-muted.bg-default
      头：div.px-3.py-1.5.border-b.border-muted > div.flex.items-center.justify-between.gap-3
          左：span.flex.min-w-0.max-w-full.items-center.gap-1.5.text-muted > 文件图标(12) + span.block.min-w-0.truncate (basename)
          右：复制按钮（CopyIcon，可选）
      体：div[data-testid="tool-call-output"].relative.w-full > div.min-w-0[data-selectable] >
          div.flex.h-full.flex-col.bg-default >
            div.isolate.overflow-x-hidden.overflow-y-auto.max-h-80 > div.font-mono.text-[12px] > 行...
            （超过 200 行时）button 原版 “Show full diff” 样式
    输出：div[data-testid="tool-call-result"]（Output 标签 + pre）
    原始参数：details[data-testid="tool-call-input"] > summary “Show input” + pre（JSON）
    元信息：dl[data-testid="tool-call-meta"]（Started / Duration / Output）
```

diff 行（对齐 DiffViewer + diffRenderShared）：

```
div.relative.bg-diffBlob-addLine | .bg-diffBlob-delLine | .bg-default  style={height:20, contentVisibility:'auto', containIntrinsicSize:'auto 20px'}
  span.pointer-events-none.absolute.inset-y-0.left-0.z-10.w-[3px].bg-diffBlob-additionNum | .bg-diffBlob-deletionNum
  div.flex.h-full.min-w-0.w-full.items-center.font-mono.text-[12px].leading-[20px]
    div.flex.h-full.w-4.shrink-0.items-center.justify-center.text-center.select-none.text-diffBlob-addSign | .text-diffBlob-delSign | .text-muted   (+ / - / 空格)
    div.h-full.min-w-max.flex-1.whitespace-pre.text-default.cursor-text.leading-[20px]
      span.inline-block.w-max.shrink-0[data-selectable][data-select-all-text]
```

## 3. 参数与结果解析

- `arguments`：对象直接使用；字符串先剥离 ``` 围栏再 `JSON.parse`，若解析结果是字符串则递归一次（双重编码）；
  若对象无文件键但含 `arguments`/`args`/`input`（工具调用包装）则解包。`arguments === undefined` 时回退 `message.content`。
- 路径键：`file_path`、`filePath`、`path`、`file`、`filename`、`target`、`name`（按组件取前若干）；空路径显示 `unknown file`。
- 创建内容：`content`、`file_text`、`text`、`contents`、`code`；若值为对象/数组则 `JSON.stringify(…, null, 2)`（覆盖模型把 JSON 对象传给 content 的情况），保证以受限代码预览展示而不是整段原始参数。
- 编辑：旧串 `old_string`/`old_str`/`oldString`/`oldText`/`old_content`，新串 `new_string`/`new_str`/`newString`/`newText`/`new_content`；
  `apply_patch`/`patch` 从 `patch`/`input`/`diff` 字段、原始参数字符串或 `message.content` 读取补丁，按 `*** Add|Update|Delete File:` 拆分并统计 `+`/`-`。
- 删除：被删内容取 `old_content`/`content`/`contents`/`text`。
- 结果：字符串直接作为输出/错误；对象取 `error` 与 `output`/`content`/`text`/`message`，支持嵌套 `result`，否则 `JSON.stringify`。
  失败时无结果则用 `message.content`/`message.error`，缺省 `No error details`。
- 状态：`running`/`streaming` 为运行中；`failed`/`error` 或 `success === false` 或 `isError === true` 为失败（自动展开）。

## 4. 与原版的差异（如实记录）

1. **ToolCardShell 未合并**：并行任务 `w5-tool-card-shell` 负责 `ToolCardShell.tsx`，本分支尚未合并该文件。
   按要求不创建它、也不 import 不存在的模块；本组件使用与原版 `MT`/`sT` 一致的行头与折叠容器结构作为本地等效实现。
   合并后可把行头/折叠容器替换为 `ToolCardShell`。
2. **受限高度与行数截断**：原版工具 diff 视图传 `hideLineNumbers: true`、不传 `maxLines`，在卡片展开时整段渲染。
   本轮按任务要求加 `max-h-80` 滚动容器与默认 200 行上限，超出时以原版 “Show full diff” 按钮展开全部行，避免长内容铺满页面。
3. **复制按钮**：原版 `mn` 在工具卡片中 `showRawButton: false`、无头部动作；本轮可选地加入 Copy 图标按钮（`useClipboard`），不改变布局。
4. **“Show input” details**：原版编辑/创建卡片不展示原始参数；本轮按 brief 在展开体底部以折叠 `<details>` 提供原始参数（JSON），默认收起。
5. **diff 算法**：原版使用共享 worker/虚拟滚动的完整 diff 查看器（含语法高亮、行内字符 diff、折叠上下文 “N unchanged lines omitted”）；
   本轮为轻量行级 LCS（最多 600 行）+ 原版行 class 着色，无行内高亮、虚拟滚动与折叠上下文行。
6. **无行号**：与原版工具卡片一致（`hideLineNumbers: true`），仅显示 `+`/`-` 符号列。
7. **删除卡片**：原版没有独立 `delete`/`delete_file` 工具卡片（仅 `apply_patch` 的 `*** Delete File:`，标题 `Delete <basename>`）；
   本轮保留 `DeleteFileTool` 作为合理扩展，沿用原版行头/折叠/diff 行样式，`data-testid="delete-tool-call"`、播报 `file-delete`；
   标题 `Delete <basename>`，展开面板头在完成态显示 `Deleted <displayPath>`（对应 brief 的 “Deleted <path>”）。
8. **元信息**：`Started`/`Duration`/`Output`（字符数）沿用 R4 的 `dl` 结构；原版 `Output` 为 UTF-8 字节数，并含 `Sandbox`/`Auto-approved` 徽标（依赖协议字段，`ConversationMessage` 暂无）。
9. **a11y 播报类别**：编辑卡片按原版 `u5e` 逻辑，`apply_patch` 单文件 `add` 时为 `file-create`，其余 `file-edit`。

## 5. 验证

- 类型检查：`npx tsc --noEmit -p frontend/tsconfig.json` —— 本次三个组件文件 0 错误；全项目仅剩 `toolRegistry.tsx`
  中既有的 6 处 `McpElicitationDialogProps` 类型错误（R4-31，在本 worktree 分支未合并，不属于本次 files_owned）。
- 单元测试：`npx vitest run tests/conversation-tools.test.ts` —— 18 passed / 15 skipped（与本次改动前一致）。
