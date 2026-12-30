# S56 子系统 — 写文件 / 创建 / 编辑 / 删除工具卡片（R5-04 / R6-01）

实现目录：`frontend/src/features/conversation/`。调研记录：`docs/research/56-write-tools.md`。
原版依据：`assets/useConversationTaskOpener-Bff7rtj7.js`（`g$`/`_$`/`h$`/`JD`/`nZ`）、
`assets/StartupPermissionPrompt-B3VSX06M.js`（`MT`/`sT`/`xT`/`mn`/`nr`）、`assets/DiffStat-CjerlshW.js`（`TS`）、
`assets/DiffViewer-DRsaPty8.js`（`_t`/`wt`）、`assets/diffRenderShared-CM_26_rf.js`（行 class）、
`assets/useWebSocketTransport-B_zITPWP.js`（`Yme`/`d5e`/`u5e`）、`assets/Conversation-DTjFx5aJ.js`（分发与播报）、
`assets/DiffSurfaceV4-CsyEUOfd.js`（行 class 对照）。

## 1. 职责

- 按原版 bundle 还原创建/写文件、编辑文件、删除文件工具卡片的行头、折叠展开、diff 行渲染与错误。
- 展开体只显示干净的 diff / 文件变更（`+` 行 `bg-diffBlob-addLine` + `text-diffBlob-addSign`，`-` 行
  `bg-diffBlob-delLine` + `text-diffBlob-delSign`，左侧 3px 强调条 `bg-diffBlob-additionNum` / `bg-diffBlob-deletionNum`）。
- **不渲染**原始 arguments JSON、`Show input` details、`tool-call-meta` 键值对列表、`tool-call-result` 输出块与复制按钮
  （原版编辑/创建卡片没有 raw arguments 入口；其余按 R6-01 用户要求隐藏）。
- 纯展示组件：仅使用既有 `./icons` 与 `./types`。

## 2. 文件与导出

| 文件 | 导出 | testid / 播报类别 | 标题 |
|---|---|---|---|
| `WriteFileTool.tsx` | `WriteFileTool`（具名 + 默认）、`WRITE_FILE_TOOLS` | `edit-tool-call` / `file-create` | `Create <basename>` |
| `EditFileTool.tsx` | `EditFileTool`（具名 + 默认）、`EDIT_FILE_TOOLS` | `edit-tool-call` / `file-edit`（补丁单文件 add 为 `file-create`） | `Edit <basename>`；补丁单文件 `Create`/`Edit`/`Delete <basename>`，多文件 `Edit N files` |
| `DeleteFileTool.tsx` | `DeleteFileTool`（具名 + 默认）、`DELETE_FILE_TOOLS` | `delete-tool-call` / `file-delete` | `Delete <basename>`；展开面板完成态 `Deleted <displayPath>` |

`WRITE_FILE_TOOLS`：`write`, `write_file`, `writefile`, `create`, `create_file`, `createfile`, `write_to_file`, `save_file`, `new_file`。
`EDIT_FILE_TOOLS`：`edit`, `edit_file`, `editfile`, `str_replace_editor`, `str_replace`, `replace`, `replace_in_file`, `apply_patch`, `patch`。
`DELETE_FILE_TOOLS`：`delete`, `delete_file`, `deletefile`, `remove`, `remove_file`, `removefile`, `rm`, `unlink`。

## 3. 组件契约

```ts
import type { ToolCardProps } from './types'; // { message: ConversationMessage; className?: string }

export function WriteFileTool({ message, className }: ToolCardProps): JSX.Element;
export function EditFileTool({ message, className }: ToolCardProps): JSX.Element;
export function DeleteFileTool({ message, className }: ToolCardProps): JSX.Element;
```

不修改 `types.ts`、`index.ts`、`toolRegistry.tsx`。行头/折叠容器按原版 `MT`/`sT` 的 class 在各自文件内本地实现。

## 4. 行为

- 行头：`button[data-disclosure-row-button][aria-expanded][data-panel-open?]`，class 对齐原版 `MT`：
  `group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default`。
  图标区 `size-3.5`：默认图标（失败 `ToolIcon` 红色；创建 `CreateFileIcon`、编辑 `FileIcon`、删除 `DeleteFileIcon`）hover/焦点/展开时切换为旋转 chevron。
- 增删统计：`+N`（`text-success`）/`-N`（`text-danger`），`inline-flex items-center gap-1 whitespace-nowrap text-body-ui leading-body-ui`；内容存在且非失败非运行中时显示。
- 折叠容器：`grid transition-[grid-template-rows] ease-[cubic-bezier(0.32,0.72,0,1)] duration-200`，内部 `min-h-0 overflow-hidden -mx-1 -mb-1 px-1 pb-1 pt-1`。
- 文件面板：`mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default`；头 `px-3 py-1.5 border-b border-muted` 显示文件图标 + basename（`title` 为完整路径）；体 `data-testid="tool-call-output"`。
- diff 行：外层 `div.relative`（+/- 行带 `data-diff-change-start/end` 与 `span.diff-change-outline`）；add `bg-diffBlob-addLine`、del `bg-diffBlob-delLine`、context `bg-default`；符号 `text-diffBlob-addSign`/`text-diffBlob-delSign`/`text-muted`；左侧 3px 强调条 `bg-diffBlob-additionNum`/`bg-diffBlob-deletionNum`；行高 20px、`text-[12px]`、`whitespace-pre`；文本列带 `data-diff-scroll-clip` / `data-diff-scroll-content`。不显示行号（原版 `hideLineNumbers: true`）。
- 截断：默认渲染前 200 行，超出时容器 `maxHeight = 200 * 20` 并显示原版样式按钮 `Show full diff`，点击后移除限制。
- 错误：`div[data-testid="tool-call-error"].whitespace-pre-wrap.break-all.text-body-ui.leading-body-ui.text-danger`，失败自动展开；仅 failed 且有错误文本时渲染（无 `No error details` 占位）。
- 输出/元信息/原始参数：均不渲染（无 `tool-call-input`、`tool-call-meta`、`tool-call-result`）。
- 解析：`arguments` 支持对象、JSON 字符串、``` 围栏、双重编码字符串、`{arguments|args|input}` 包装；`arguments === undefined` 时回退 `message.content`；
  content 为对象/数组时以 2 空格 JSON 字符串展示；apply_patch 过滤 `***`/`@@`/`+++`/`---`/`diff --git` 头，仅显示 `+`/`-`/上下文行。
- 状态：`running`/`streaming` → 运行中（行尾 `…`、空态 `Loading…`）；`failed`/`error`/`success === false`/`isError === true` → 失败（自动展开）；根节点 `data-status`。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json` —— 0 错误。
- `npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts` ——
  33 passed / 15 skipped + 17 passed / 2 skipped，全部通过。
- 原版取证与取舍详见 `docs/research/56-write-tools.md`。
