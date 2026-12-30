# 56 — 写文件 / 创建 / 编辑 / 删除工具卡片还原调研（R5-04 / R6-01）

本文记录对原版 Copilot 桌面端（`github-app-no-soure/files/github-exe-extracted/assets/`）中
写文件 / 创建 / 编辑 / 删除工具卡片的取证结果，以及重建实现
（`frontend/src/features/conversation/{WriteFileTool,EditFileTool,DeleteFileTool}.tsx`）的对照与取舍。
原版文件只读，仅用于行为、DOM、class 与逐字文案取证。R5-04 首次还原卡片；R6-01 按原版移除冗余内容，
卡片展开体只保留干净的 diff / 文件变更与错误。

## 0. 本轮（R6-01）完整读取的原版文件清单

| 文件 | 读取范围 / 符号 | 依据用途 |
|---|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | `m$`、`h$`、`g$`、`_$`、`nZ`、`qD`、`qie`、`JD`、`UD`、`Kie`、`dZ`、`cZ`、`sZ`、`oZ`（offset 约 50165–729600） | 创建/编辑卡片根组件、标题、参数解析、错误块、apply_patch 卡片与 `tool-call-meta` 结构 |
| `StartupPermissionPrompt-B3VSX06M.js` | `rr`（导出 `l` = `xT`）、`ir`、`mn`（导出 `g`）、`nr`（导出 `u`）、`Jt`（导出 `E` = `sT`）、`un`（导出 `y` = `MT`）、`hn`、`pn`（offset 约 8225–29600） | 文件 diff 卡片、面板外壳、文件名头、折叠容器（`sT`）、行头按钮（`MT`） |
| `Conversation-DTjFx5aJ.js` | 工具调用分发 / 播报相关片段（`file-create`/`file-edit` 文案表、行渲染入口；全文检索 `edit-tool-call`/`write_file`/`apply_patch`/`delete_file` 无卡片 DOM） | 确认卡片 DOM 位于 `useConversationTaskOpener`，本文件只做分发与播报 |
| `DiffViewer-DRsaPty8.js` | `wt`（导出 `t`，文件 diff 视图；offset 约 15400–27779）、`Ce`、`it`、`Show full file`/`Show full diff` 分支 | 行结构、`hideLineNumbers`、截断与 `Show full diff` 按钮的触发条件 |
| `DiffSurfaceV4-CsyEUOfd.js` | `diffRenderShared` 导入与 `diff-row-*` 行渲染片段（offset 约 72800） | 确认工作区大 diff 视图复用同一套 `diff-row-add/del/ctx` 行 class，文件卡片不使用该组件 |
| `diffRenderShared-CM_26_rf.js` | 全文（2.3 KB） | 行 class 常量 `r`、`a`、`i`、`o` 与 `s`（`signClass`/`lineClass`/`lineNumberClass`/`accentBarClass`） |
| `useWebSocketTransport-B_zITPWP.js` | `Yme`、`u5e`、`d5e`（offset 约 174500、1093800） | 工具标题与无障碍播报类别：`create`/`write`/`write_file` 为 `Create`/`file-create`，`edit` 为 `Edit`/`file-edit`，`apply_patch` 按单文件 kind |
| `DiffStat-CjerlshW.js` | 全文 | 增删统计结构：`inline-flex items-center gap-1 whitespace-nowrap`，`+N` 为 `text-success`，`-N` 为 `text-danger`，都为 0 返回 `null` |
| `frontend/src/styles/original/diff-viewer.css` | 全文 | `.agent-transcript-text` 相关规则 |
| `frontend/src/styles/original/diff-surface.css` | 全文 | `.diff-row-*`、`.diff-cell-*`、`.diff-row-add/del/ctx`、`:before` 3px 强调条 |
| `frontend/src/styles/original/app-base.part1–8.css` | `bg-diffBlob-addLine`/`delLine`/`additionNum`/`deletionNum`（part3 902–918、part8 5672）、`text-diffBlob-addSign`/`delSign`（part4 120–125）、`text-success`/`text-danger`/`text-muted`（part4 62/240/302）、`group-data-panel-open:*`（part5 649–665） | 复制到重建样式的 class 依据 |

## 1. 原版核心结论

- **原版没有 “Show input” / 原始参数 JSON**：`_$` 的展开体只有 `f`（失败时的 `nZ(error)`）与 `p`（文件 diff 卡片 `xT`），
  从未读取或渲染 `arguments` 原文；“原始参数 details” 是 R5 实现自行添加的，R6-01 已删除。
- **原版文件卡片不渲染工具输出块**：`_$` 只渲染 `nZ(error)` 与 `xT`；`xT` 的 `footer` 是 `JD`（`tool-call-meta`：
  `Started` / `Duration` / `Output`（UTF-8 字节）/ `Sandbox` / `Approved automatically…`）。R6-01 按任务要求
  “不显示多余元数据/键值对列表”移除该列表，且不保留原 R5 的 `tool-call-result` 输出块。
- **原版没有 Copy 按钮**：`rr` 调用 `mn` 时传 `showRawButton: false`、`renderContentActionsInHeader: true` 但 `rawTitle`
  未传（`L` 为 `null`），头部只有文件名，不渲染复制按钮。
- **原版没有 `Show full diff` 截断**：`rr` 调用 DiffViewer `_t` 时只传 `filePath`、`originalContent`、`newContent`、
  `sections`、`contextLines`、`hideLineNumbers: true`，**未传 `maxLines`**；`DiffViewer` 中
  `N = d !== void 0 && ze > d && !ye`，因此 `N` 恒为 `false`，不截断、也不渲染 `Show full diff` 按钮。
  `Show full diff` 只在使用方显式传入 `maxLines` 且 `truncationStyle === 'link'` 时出现。重建实现保留 200 行上限
  与同款按钮作为大 diff 保护（见 §4）。
- **原版删除卡片**：bundle 中没有独立 `delete`/`delete_file` 工具卡片；只有 `apply_patch` 的 `*** Delete File:`
  经 `xT` 渲染，行头标题为 `Delete <basename>`。`DeleteFileTool` 是重建扩展，沿用同一套 DOM/class。

## 2. 原版符号索引

| 符号（原版混淆名） | 文件 | 作用 |
|---|---|---|
| `g$` | `useConversationTaskOpener-Bff7rtj7.js` | `edit-tool-call` 卡片根（创建/编辑共用；`data-a11y-chat-announcement` 为 `file-create` 或 `file-edit`） |
| `_$` | 同上 | 展开体：失败且有 error 时 `nZ(error)`；`hasContent && !failed` 时渲染 `xT`；`qD` 自动审批提示 |
| `h$(toolCall, sessionId)` | 同上 | 数据解析：`m$(name)` 判断 create（`create`/`write`/`write_file`）；路径取 `file_path`/`path`，缺失为 `unknown file`；创建取 `content`/`file_text`，编辑取 `old_string`/`old_str` 与 `new_string`/`new_str` |
| `MT`（`un`） | `StartupPermissionPrompt-B3VSX06M.js` | 折叠行头：`button[data-disclosure-row-button][aria-expanded][data-panel-open]`，`group flex w-full cursor-pointer items-center gap-2 …` |
| `sT`（`Jt`） | 同上 | 折叠容器：`grid transition-[grid-template-rows] ease-[cubic-bezier(0.32,0.72,0,1)]` 200ms，内层 `min-h-0 overflow-hidden`，展开态外加 `-mx-1 -mb-1 px-1 pb-1 pt-1` |
| `xT`（`rr`） | 同上 | diff 卡片：`mn`（面板）+ `nr`（文件名头）+ DiffViewer `_t`（`hideLineNumbers: true`）+ `footer` |
| `mn` | 同上 | 面板：`mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default`；inline 头 `px-3 py-1.5 border-b border-muted`；内容 `data-testid="tool-call-output"`；空态 `No diff` |
| `nr` | 同上 | 文件名头：`flex min-w-0 max-w-full items-center gap-1.5 text-muted` + 12px 文件图标 + `block min-w-0 truncate` |
| `TS` | `DiffStat-CjerlshW.js` | 增删统计；`+N`（`text-success`）与 `-N`（`text-danger`），都为 0 不渲染 |
| `_t`（`wt`） | `DiffViewer-DRsaPty8.js` | diff 行视图；`hideLineNumbers: true`，无 `maxLines` 时整段渲染 |
| `d(ae)`（`s` 导出） | `diffRenderShared-CM_26_rf.js` | 行 class：add → `bg-diffBlob-addLine`，del → `bg-diffBlob-delLine`，context → `bg-default`；符号 `text-diffBlob-addSign`/`text-diffBlob-delSign`/`text-muted`；强调条 `bg-diffBlob-additionNum`/`bg-diffBlob-deletionNum` |
| `nZ` | `useConversationTaskOpener-Bff7rtj7.js` | 错误块：`div.rounded-medium.px-3.py-2 > div.whitespace-pre-wrap.break-all.text-body-ui.leading-body-ui.text-danger[data-selectable]` |
| `JD` / `UD` / `qie` | 同上 | `data-testid="tool-call-meta"`：`Started`、`Duration`、`Output`、`Stored output`、`Sandbox`（R6-01 按需求不渲染） |
| `Yme` / `u5e` / `d5e` | `useWebSocketTransport-B_zITPWP.js` | 标题与播报类别：`edit`/`create`/`write` 基础 `Edit <basename>`，`file-create` 改 `Create <basename>`；`apply_patch` 拆为 `Create`/`Edit`/`Delete <basename>` |

## 3. 原版 DOM / class 对照（重建实现）

### 3.1 行头（创建 / 编辑 / 删除共用结构）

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

### 3.2 展开体（R6-01 清理后）

```
div.grid.transition-[grid-template-rows].ease-[cubic-bezier(0.32,0.72,0,1)].duration-200
  div.min-h-0.overflow-hidden.-mx-1.-mb-1.px-1.pb-1.pt-1
    错误块（仅 failed 且有 error）：
      div.rounded-medium.px-3.py-2 > div.whitespace-pre-wrap.break-all.text-body-ui.leading-body-ui.text-danger[data-selectable][data-testid="tool-call-error"]
    文件面板（仅 hasContent && !failed）：
      div.mb-2.w-full.overflow-hidden.rounded-medium.border.border-muted.bg-default
        头：div.px-3.py-1.5.border-b.border-muted > div.flex.items-center.justify-between.gap-3
            左：span.flex.min-w-0.max-w-full.items-center.gap-1.5.text-muted > 文件图标(12) + span.block.min-w-0.truncate (basename，title=完整路径)
        体：div[data-testid="tool-call-output"].relative.w-full > div.min-w-0[data-selectable] >
            div.flex.h-full.flex-col.bg-default >
              div.isolate.overflow-x-hidden.overflow-y-auto[style=maxHeight] >
                div.font-mono.text-[12px] > 行...
              （超过 200 行时）button 原版 “Show full diff” class
```

diff 行（对齐 DiffViewer + diffRenderShared）：

```
div.relative.bg-diffBlob-addLine | .bg-diffBlob-delLine | .bg-default
    [data-diff-change-start?][data-diff-change-end?]  style={height:20, contentVisibility:'auto', containIntrinsicSize:'auto 20px'}
  span.diff-change-outline (仅 + / - 行)
  span.pointer-events-none.absolute.inset-y-0.left-0.z-10.w-[3px].bg-diffBlob-additionNum | .bg-diffBlob-deletionNum
  div.flex.h-full.min-w-0.w-full.items-center.font-mono.text-[12px].leading-[20px]
    div.flex.h-full.w-4.shrink-0.items-center.justify-center.text-center.select-none.text-diffBlob-addSign | .text-diffBlob-delSign | .text-muted   (+ / - / 空格)
    div.h-full.min-w-0.flex-1.overflow-x-clip.overflow-y-hidden[data-diff-scroll-clip]
      div[data-diff-scroll-content]
        div.h-full.min-w-max.flex-1.whitespace-pre.text-default.cursor-text.leading-[20px][data-selectable][data-select-all-text]
          span.inline-block.w-max.shrink-0
```

## 4. R6-01 改动与取舍

1. **移除 “Show input” / 原始 arguments JSON**：`rawInputText` 与 `details[data-testid="tool-call-input"]` 全部删除；
   `WriteFileTool` / `DeleteFileTool` 不再读取原始参数，`EditFileTool` 仅保留 apply_patch 读取补丁文本。
2. **移除元信息 `dl[data-testid="tool-call-meta"]` 与 `tool-call-result` 输出块**：原版 `_$` 的 `JD` footer 会显示
   `Started`/`Duration`/`Output`/`Sandbox`，且卡片主体不渲染工具输出；按 R6-01 “不显示多余元数据/键值对列表”，
   三个组件均不渲染这两块。失败时仅显示 `nZ` 同款错误块。
3. **移除 Copy 按钮**：原版 `rr` 不渲染头部动作；删除 `useClipboard`、`CopyIcon` 依赖。
4. **行结构对齐原版**：行内层补 `min-w-0 w-full`，符号列使用 `flex h-full w-4 shrink-0 items-center justify-center text-center select-none`，
   文本列补 `data-diff-scroll-clip` / `data-diff-scroll-content` 包装与 `overflow-x-clip overflow-y-hidden`，+/- 行补
   `diff-change-outline` 与 `data-diff-change-start/end`。
5. **apply_patch**：继续由 `EditFileTool` 处理，`patchDiffLines` 过滤 `***` 指令、`@@` hunk 头、`+++`/`---` 文件头与 `diff --git` 行，
   只保留 `+`/`-`/上下文行，且去掉行首符号避免符号列重复显示。
6. **大文件截断**：原版 `xT` 不传 `maxLines`，理论上整段渲染；重建保留 `MAX_VISIBLE_ROWS = 200` 与 DiffViewer 同款
   `Show full diff` 按钮（`link` 截断样式），截断时容器 `maxHeight = 200 * 20`，展开后移除限制。该上限是性能保护，
   行为与 `DiffViewer` 传入 `maxLines: 200` 时一致。
7. **删除卡片**：原版无独立 delete 工具卡；`DeleteFileTool` 作为扩展保留 `data-testid="delete-tool-call"` / `file-delete`，
   展开只显示 `Deleted/Deleting <displayPath>` 头与被删行的 `-` diff，不再显示原始参数或元信息。
8. **解析与状态**：保留对对象/字符串/```围栏/双重编码/`{arguments|args|input}` 包装的解析，以及 `content` 为对象时
   的 2 空格 JSON 字符串化；`running`/`streaming` 为运行中，`failed`/`error`/`success === false`/`isError === true` 为失败并自动展开。

## 5. 验证

- 类型检查：`npx tsc --noEmit -p frontend/tsconfig.json` —— 0 错误。
- 单元测试：`npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts` ——
  `conversation-tools.test.ts` 33 passed / 15 skipped，`conversation-components.test.ts` 17 passed / 2 skipped，全部通过。
