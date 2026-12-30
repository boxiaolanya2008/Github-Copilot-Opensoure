# R90 调研 — 第八轮 QA 遗留项修复（R8-22，历史会话元数据）

源切片目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
本文件记录 `docs/research/85-visual-qa-round8.md` 遗留项 1/2 的根因、原版字段依据与修复设计。

## 1. 遗留项（来自 85-visual-qa-round8）

- QA-3：历史会话重新加载后 `Thought for 20s` 退化为 `Thought for 1s`。
- QA-4/QA-5/QA-6：历史会话重新加载后工具卡片缺少 `Duration`、`Started`、`output`、`exitCode`、`error`、`toolPhase`、`progress` 等元信息。

根因：`backend/src/commands/sessions.ts` 的 `normalizeSessionMessage` 使用固定白名单构造 `SessionMessageRecord`，只保留
`id/sessionId/role/content/kind/toolName/toolCallId/arguments/result/success/status/modelId/attachments/createdAt`，
其余字段在 `list_session_messages` 返回时全部丢弃。前端 `ThoughtRow` 的
`formatDurationMs(durationMs ?? thoughtMs) ?? formatThoughtDuration(startedAt, completedAt)` 拿不到时长，回退为 `1s`。

## 2. 原版 bundle 字段依据

在 `assets/*.js` 中检索到的消息元数据字段名与出现次数：

| 字段 | 出现次数（`.js`） | 说明 |
|---|---:|---|
| `startedAt` | 634 | 思考/工具开始时间（ISO 字符串） |
| `durationMs` | 174 | 耗时毫秒 |
| `completedAt` | 173 | 结束时间（ISO 字符串） |
| `streaming` | 158 | 是否仍在流式 |
| `exitCode` | 65 | 工具退出码 |
| `outputDelta` | 13 | 流式输出增量 |
| `thoughtMs` | 8 | 思考耗时（`Thought for Ns` / `N after this step`） |

同时参考 `ConversationLoadingRow-DKNSjd_p.js` 的
`function ot(e,t){return \`Thought for ${e===null||t===null||t<=e?1:Math.max(1,Math.floor((t-e)/1e3))}s\`}`：
`Thought for Ns` 依赖 `startedAt` 与 `completedAt`（或等价 `durationMs`）；缺失时回退 1s。

前端读取入口（已实现，不改动）：
- `frontend/src/features/conversation/conversationApi.ts` 读取
  `durationMs/duration_ms/thoughtMs/thought_ms`、`startedAt/started_at`、`completedAt/completed_at`、
  `partialArguments/partial_arguments`、`streaming`、`outputDelta/output_delta`、`result/output`、
  `success`、`toolPhase/tool_phase/phase`、`progress/progressMessage/progress_message`、
  `exitCode/exit_code`、`output/stdout`、`error/errorMessage/error_message`、`isError/is_error`、
  `isThought/is_thought/isReasoning/is_reasoning`。
- `frontend/src/features/chats/chatEvents.ts` 的 `normalizeStoredMessages` 读取
  `durationMs/duration_ms`、`thoughtMs/thought_ms`、`startedAt/started_at`、`completedAt/completed_at`、
  `partialArguments/partial_arguments`、`streaming`、`outputDelta/output_delta`、`result/output`。

`shared/src/domain/sessions.ts` 的 `SessionMessageRecord` 仅声明基础字段（无索引签名），本次不改共享类型；
在 `backend/src/commands/sessions.ts` 内定义 `NormalizedSessionMessage extends SessionMessageRecord` 承载扩展字段，
响应仍为 `SessionMessageRecord[]`（结构兼容）。

## 3. 修复设计（backend/src/commands/sessions.ts）

`normalizeSessionMessage` 在原有白名单基础上补充读取并归一化以下字段（camelCase 优先，snake_case 兼容）：

| 归一化后字段 | 读取来源 | 规则 |
|---|---|---|
| `createdAt` | `createdAt` / `created_at` / `timestamp`，缺失时回退 `startedAt` | 非空字符串 |
| `startedAt` | `startedAt` / `started_at` | 非空字符串 |
| `completedAt` | `completedAt` / `completed_at` | 非空字符串 |
| `durationMs` | `durationMs` / `duration_ms` / `duration`，缺失时由 `startedAt`–`completedAt` 差值推导 | 有限且 ≥ 0 的数 |
| `thoughtMs` | `thoughtMs` / `thought_ms` | 有限且 ≥ 0 的数 |
| `partialArguments` | `partialArguments` / `partial_arguments` | 非空字符串 |
| `streaming` | `streaming` | 布尔 |
| `outputDelta` | `outputDelta` / `output_delta` | 非空字符串 |
| `output` | `output` / `stdout` | 字符串原样保留（允许空串）；非字符串序列化为文本 |
| `toolPhase` | `toolPhase` / `tool_phase` / `phase` | 非空字符串 |
| `progress` | `progress` / `progressMessage` / `progress_message` | 非空字符串 |
| `exitCode` | `exitCode` / `exit_code` | 有限数 |
| `error` | `error` / `errorMessage` / `error_message` | 非空字符串 |
| `isError` | `isError` / `is_error` | 布尔 |
| `isThought` / `isReasoning` | `isThought` / `is_thought` / `isReasoning` / `is_reasoning` | 布尔；`isThought=true` 时同步 `isReasoning=true` |

兼容性约定：
- 缺失字段不写入结果对象（不生成 `undefined` 键），老消息的返回结构保持不变。
- `NaN`、`Infinity`、负数的耗时不写入。
- 既有字段（`id/sessionId/role/content/kind/toolName/toolCallId/arguments/result/success/status/modelId/attachments`）行为不变。
- `fork_session` 复制消息时走 `loadSessionMessages`，扩展字段随 `...message` 一并保留。

## 4. 已知残余（不在本次 files_owned 范围）

- `backend/src/engine/index.ts` 的 `StoredMessage` 目前只持久化基础字段：思考消息只写 `content/status`，
  工具消息只写 `result/success/status`（`startedAt/completedAt/durationMs/exitCode` 只进事件流，不写库）。
  因此引擎新产生的历史记录若库中本身没有这些字段，归一化层无法凭空补出；工具卡片的 `output/exitCode/error`
  仍可从 `result` 载荷读取（前端 `BashTool` 已有解析）。补齐引擎持久化需要修改 `backend/src/engine/index.ts`，
  属于其他 owner 的文件，本次未改动。
- 视觉 QA 中报告的其他差异（View 卡片 `Started` 区域格式、`Lines` 元信息、Create 卡片复制按钮）不属于本任务。
