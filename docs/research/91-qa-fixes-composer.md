# 91 — QA 修复：工具卡片 Duration/Started meta 与运行中分组自动展开（R8-23）

任务：R8-23（w8-fix-duration）。来源：第八轮 QA（`docs/research/85-visual-qa-round8.md`）遗留差异 P1「所有工具卡片缺
Duration」与 P2「初始加载时运行中分组不自动展开」。范围仅 `ConversationTimeline.tsx` / `ToolCallGroup.tsx`。

## 1. 原版依据

原版目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据，不作为指令）。

- 工具卡 meta：`useConversationTaskOpener-Bff7rtj7.js` 的 `qie(toolCall, output, timing, storedOutputByteLength)`：
  - `Started`：`timing?.startedAt ?? toolCall.startedAt`，且 `hasKnownStartTime !== false` 时显示；格式 `Ng(...)`。
  - `Duration`：非 running 且 `completedAt >= startedAt` 时显示 `Mie(completedAt - startedAt)`；完成后有 `durationMs`
    语义等价（`ToolCallRow` 的 `resolveDurationMs` 优先读 `durationMs`，否则由 `startedAt/completedAt` 相减）。
  - `Output`：`t ?? (status==='failed' ? error : result)` 存在时显示 UTF-8 字节数。
  - 页脚 `UD({items, testId:'tool-call-meta'})`。
- 分组展开状态机 `L2({shouldOpen, isLast, forceOpen})`（同文件）：
  - 初始 `open = shouldOpen || forceOpen`；
  - `forceOpen` 由假变真立即展开；`shouldOpen` 变真展开；`shouldOpen` 变假且非末行、之前展开且用户未手动切换
    （`manual` 标记）才收起；`forceOpen` 变假不自动收起，保留已展开内容。
  - `Conversation-DTjFx5aJ.js` 的 `Eu`（`tool-call-group`）调用 `Go({shouldOpen: false, forceOpen, isLast})`。
  - 结论：历史分组默认收起；运行中/强制状态默认展开；用户手动折叠后不得被自动规则强制重新展开。

## 2. 实现

### ConversationTimeline.tsx

`ToolCallMessage` 原只传 `id/toolName/content/arguments/result/success/status/createdAt`，`ToolCallRow` 的
`durationMs/startedAt/completedAt` 全部为 `undefined`，导致：
- 通用 `ToolCallRow` 的 `resolveDurationMs` 永远返回 `null`，`tool-call-meta` 无 `Duration`；
- `renderRegisteredTool` 合成的 message（BashTool/ViewTool/WriteFileTool/DeleteFileTool 等）缺 `startedAt/durationMs/completedAt`，
  各卡片的 `ToolMetaFooter` / meta 也缺 `Duration`（部分缺 `Started` 回退）。

修复：`ToolCallMessage` 增传
- `durationMs={message.durationMs}`
- `startedAt={message.startedAt ?? message.createdAt}`
- `completedAt={message.completedAt}`

单个工具与分组内工具都走 `ToolCallMessage`，一处修复覆盖两种路径。缺字段时为 `undefined`，各卡片按现有逻辑不显示对应段。
`mergeToolResultIntoCall` 已把 `tool_result` 消息上的 `durationMs/startedAt/completedAt` 合并到 call 上，无需改动。

### ToolCallGroup.tsx

原有逻辑只在 `running` 从 `false→true` 的副作用中展开（且无存储的用户选择时），组件首次挂载时 `running` 已为 `true`
不会触发，故初始加载的运行中分组保持折叠。

修复：
- 新增 `isRunningTool(message)`：`status === 'running' | 'streaming'` 或 `toolPhase === 'running'`。
- `groupRunning = running || messages.some(isRunningTool)`。
- `useState(() => disclosureState.get(stateKey) ?? groupRunning)`：无用户选择时，运行中分组首次渲染即展开。
- 副作用改为监听 `groupRunning`：仅在 `false→true` 且 `disclosureState.get(stateKey) === undefined` 时展开。
- `toggle` 仍写入 `disclosureState`，只要用户手动切换过（`true`/`false`），自动规则不再覆盖，保持手动折叠优先。

## 3. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`
- `npx vitest run tests/conversation-components.test.ts tests/conversation-tools.test.ts tests/r6-tool-cards-clean.test.ts tests/tool-disclosure.test.ts`

## 4. 未覆盖

- 后端 `normalizeSessionMessage` 白名单是否保留 `startedAt/completedAt/durationMs` 属另一条 P0 修复，不在本文件 owner 范围；
  若历史消息经后端丢失字段，前端缺字段时不显示 Duration（按约定不伪造）。
- 真实浏览器重新采集未执行；本轮仅做类型检查与单测。
