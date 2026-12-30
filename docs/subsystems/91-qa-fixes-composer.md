# S91 子系统 — QA 修复：工具卡片 meta 时长与运行中分组展开（R8-23）

实现目录：`frontend/src/features/conversation/`。调研记录：`docs/research/91-qa-fixes-composer.md`。
（文档编号与 slug 由本轮编排任务指定为 `91-qa-fixes-composer`。）

## 1. 职责

- 时间线向每个工具卡片传递计时字段，使通用与专用工具卡片在数据存在时显示 `Started` / `Duration` / `Output` meta。
- 运行中的工具分组首次渲染即自动展开；用户手动折叠优先于自动展开规则。

## 2. 文件与导出

| 文件 | 导出 | 说明 |
|---|---|---|
| `ConversationTimeline.tsx` | `ConversationTimeline`, `ConversationTimelineProps`, `DEFAULT_EMPTY_HINTS` | `ToolCallMessage` 增传 `durationMs`、`startedAt ?? createdAt`、`completedAt` 给 `ToolCallRow` |
| `ToolCallGroup.tsx` | `ToolCallGroup`, `ToolCallGroupProps`, `summarizeToolGroup`, `summarizeToolGroupDiff`, `toolCallDiffStats` | 新增内部 `isRunningTool` 与 `groupRunning`，初始 `open` 在无用户选择时为 `groupRunning` |

未改动 `ToolCallRow.tsx` / `ToolCardShell.tsx` / `WriteFileTool.tsx` 等非本任务 owner 文件。

## 3. 行为约定

- `ToolCallMessage` 始终透传字段；字段缺失时为 `undefined`，卡片不显示对应的 `Duration`/`Started` 段。
- `ToolCallGroup` 的展开优先级：`disclosureState[stateKey]`（用户手动）> 运行中自动展开 > 默认收起。
- 运行状态判定：`running` prop 为真，或任一成员 `status` 为 `running`/`streaming`，或 `toolPhase === 'running'`。
- 自动展开只在 `groupRunning` 由 `false` 变 `true` 且用户未手动切换过时触发；变回 `false` 不自动收起。

## 4. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`
- `npx vitest run tests/conversation-components.test.ts tests/conversation-tools.test.ts tests/r6-tool-cards-clean.test.ts tests/tool-disclosure.test.ts`

## 5. 已知限制

- 后端历史消息字段白名单丢字段时，前端无计时数据显示；需配合后端修复才能让旧会话显示 `Duration`。
- 专用卡片（Bash/View/Create 等）的 `Started` 时间格式差异与复制按钮缺失不在本任务范围。
