# S56 子系统 — 写文件 / 创建 / 编辑 / 删除工具卡片（R5-04）

实现目录：`frontend/src/features/conversation/`。调研记录：`docs/research/56-write-tools.md`。
原版依据：`assets/useConversationTaskOpener-Bff7rtj7.js`（`g$`/`_$`/`h$`）、`assets/StartupPermissionPrompt-B3VSX06M.js`
（`MT`/`sT`/`xT`/`mn`/`nr`）、`assets/DiffStat-CjerlshW.js`（`TS`）、`assets/DiffViewer-DRsaPty8.js`（`_t`）、
`assets/diffRenderShared-CM_26_rf.js`（行 class）、`assets/useWebSocketTransport-B_zITPWP.js`（`Yme`/`d5e`/`u5e`）。

## 1. 职责

- 按原版 bundle 还原创建/写文件、编辑文件、删除文件工具卡片的行头、折叠展开、diff 行渲染、错误、输出与元信息。
- 内容以受原版样式的 diff 代码块展示（`max-h-80` 滚动、默认最多 200 行、`Show full diff` 展开全部），不再把整段原始 JSON 参数铺开。
- 原始参数放入默认收起的 `details`（摘要 `Show input`）。
- 纯展示组件：仅使用现有 `./icons`、`./format`、`./useClipboard`、`./types`。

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

不修改 `types.ts`、`index.ts`、`toolRegistry.tsx`。行头/折叠容器按原版 `MT`/`sT` 的 class 在各自文件内本地实现；
`ToolCardShell.tsx` 由并行任务 R5-02 负责，尚未合并到本分支，因此未 import。

## 4. 行为

- 行头：`button[data-disclosure-row-button][aria-expanded][data-panel-open?]`，class 对齐原版 `MT`：
  `group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default`。
  图标区 `size-3.5`：默认图标（失败 `ToolIcon` 红色；创建 `CreateFileIcon`、编辑 `FileIcon`、删除 `DeleteFileIcon`）hover/焦点/展开时切换为旋转 chevron。
- 增删统计：`+N`（`text-success`）/`-N`（`text-danger`），内容存在且非失败非运行中时显示；`DiffStat` 同款 `inline-flex items-center gap-1 whitespace-nowrap text-body-ui leading-body-ui`。
- 折叠容器：`grid transition-[grid-template-rows] ease-[cubic-bezier(0.32,0.72,0,1)] duration-200`，内部 `min-h-0 overflow-hidden -mx-1 -mb-1 px-1 pb-1 pt-1`。
- 文件面板：`mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default`；头 `px-3 py-1.5 border-b border-muted` 显示文件图标 + basename（`title` 为完整路径）+ 复制按钮；体 `data-testid="tool-call-output"`。
- diff 行：add `bg-diffBlob-addLine`、del `bg-diffBlob-delLine`、context `bg-default`；符号 `text-diffBlob-addSign`/`text-diffBlob-delSign`/`text-muted`；左侧 3px 强调条 `bg-diffBlob-additionNum`/`bg-diffBlob-deletionNum`；行高 20px、`text-[12px]`、`whitespace-pre`。不显示行号（原版 `hideLineNumbers: true`）。
- 截断：容器 `max-h-80 overflow-y-auto`；默认渲染前 200 行，超出显示原版样式按钮 `Show full diff` 展开。
- 错误：`div[data-testid="tool-call-error"].whitespace-pre-wrap.break-all.text-body-ui.leading-body-ui.text-danger`，失败自动展开。
- 原始参数：`details[data-testid="tool-call-input"]`，摘要 `Show input`，内容为原始 arguments JSON（默认收起）。
- 输出/元信息：`data-testid="tool-call-result"`（Output）与 `dl[data-testid="tool-call-meta"]`（Started / Duration / Output）。
- 解析：`arguments` 支持对象、JSON 字符串、``` 围栏、双重编码字符串、`{arguments|args|input}` 包装；`arguments === undefined` 时回退 `message.content`；
  content 为对象/数组时以 2 空格 JSON 字符串展示；结果支持字符串、对象 `error`/`output`/`content`/`text`/`message`、嵌套 `result`。
- 状态：`running`/`streaming` → 运行中（行尾 `…`、空态 `Loading…`）；`failed`/`error`/`success === false`/`isError === true` → 失败（自动展开）；根节点 `data-status`。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`（三个组件文件 0 错误；仓库既有 `toolRegistry.tsx` R4-31 错误不在本子系统范围）
- `npx vitest run tests/conversation-tools.test.ts`（18 passed / 15 skipped）
- 原版取证与取舍详见 `docs/research/56-write-tools.md`。
