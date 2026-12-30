# S90 子系统 — 第八轮 QA 遗留项修复（R8-22，历史消息元数据归一化）

实现文件：`backend/src/commands/sessions.ts`（`normalizeSessionMessage`）。调研记录：`docs/research/90-qa-fixes.md`。

## 1. 职责

- 在 `list_session_messages` / `get_session_messages` / `sessions_list_messages` / `get_session_history` 返回历史消息时，
  保留并按 camelCase 归一化消息元数据：耗时（`durationMs`/`thoughtMs`/`startedAt`/`completedAt`）、
  工具元信息（`toolPhase`/`progress`/`exitCode`/`error`/`output`/`outputDelta`/`isError`）、
  流式与思考标记（`streaming`/`partialArguments`/`isThought`/`isReasoning`）。
- 使前端 `ThoughtRow` 在历史重新加载后能显示真实 `Thought for Ns`，工具卡片能拿到 `Duration` 等 footer meta。

仅后端；不改动 `shared/`、`frontend/`、`backend/src/engine/`。

## 2. 契约

`normalizeSessionMessage(raw, sessionId, index): SessionMessageRecord | null`

- 扩展字段类型：`NormalizedSessionMessage extends SessionMessageRecord`（模块内，不导出）。
- 读取来源（camelCase / snake_case 兼容）：
  - `startedAt` ← `startedAt | started_at`
  - `completedAt` ← `completedAt | completed_at`
  - `durationMs` ← `durationMs | duration_ms | duration`，缺失时由 `startedAt`/`completedAt` 差值推导
  - `thoughtMs` ← `thoughtMs | thought_ms`
  - `partialArguments` ← `partialArguments | partial_arguments`
  - `streaming` ← `streaming`
  - `outputDelta` ← `outputDelta | output_delta`
  - `output` ← `output | stdout`（字符串原样，含空串；非字符串序列化）
  - `toolPhase` ← `toolPhase | tool_phase | phase`
  - `progress` ← `progress | progressMessage | progress_message`
  - `exitCode` ← `exitCode | exit_code`
  - `error` ← `error | errorMessage | error_message`
  - `isError` ← `isError | is_error`
  - `isThought`/`isReasoning` ← `isThought | is_thought | isReasoning | is_reasoning`
  - `createdAt` ← `createdAt | created_at | timestamp`，缺失时回退 `startedAt`
- 数值：耗时字段仅接受有限且 ≥ 0 的数；`exitCode` 仅接受有限数。
- 缺失字段不写入结果；既有字段行为不变；会话不匹配的消息仍被过滤。
- `fork_session` 的 `copySessionMessages` 复用 `loadSessionMessages`，扩展字段随消息克隆保留。

## 3. 残留与边界

- 引擎写入的 `StoredMessage`（`backend/src/engine/index.ts`）目前未持久化 `startedAt/completedAt/durationMs/exitCode`，
  本修复只保证已有存储字段在历史读取时不再被白名单丢弃；引擎侧持久化属于其他 owner。
- `docs/research/85-visual-qa-round8.md` QA-3/QA-4 的遗留项以本归一化修复为准；其他视觉差异不在本子系统范围。

## 4. 验证

- `npx tsc --noEmit -p backend/tsconfig.json`
- `npx vitest run backend/test/sessions-history-meta.test.ts backend/test/protocol.test.ts`

测试文件：`backend/test/sessions-history-meta.test.ts`

| 用例 | 覆盖 |
|---|---|
| thought timing | `startedAt/completedAt/durationMs/thoughtMs` 保留 |
| tool card metadata | `output/toolPhase/progress/exitCode/error/partialArguments/streaming` 保留 |
| snake_case aliases | snake_case 归一化 + 由时间戳推导 `durationMs` |
| legacy stored messages | 缺字段时不产生额外键，既有结构不变 |
| createdAt fallback | `createdAt` 回退 `startedAt`；`NaN`/负数耗时不写入 |
