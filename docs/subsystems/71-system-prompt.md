# 71 — 系统提示词（System Prompt）

实现文件：`shared/src/domain/prompts.ts`；测试：`backend/test/system-prompt.test.ts`；调研：`docs/research/71-system-prompt.md`。

## 1. 职责

- 保存从原版 bundle (`assets/useWebSocketTransport-B_zITPWP.js`) 逐字提取的 9 个 agent/会话提示词模板与来源元数据。
- 提供 `buildSystemPrompt({ cwd, tools, mode, model, platform, date })`，按模式拼装系统提示词与动态环境块；供 `backend/src/engine/index.ts` 在发起 LLM 请求前构造唯一的 `system` 消息。
- 多轮工具循环与多轮对话复用同一份 `turnMessages`，不重复叠加 system 消息；Anthropic 路径由引擎 `llmClient.toAnthropicMessages` 把 system 消息汇入请求体 `system` 字段，OpenAI 路径保留 `role: 'system'` 首条消息。

## 2. 导出契约

| 导出 | 说明 |
|---|---|
| `ORIGINAL_PROMPT_SOURCES` | 9 条来源记录：`{ id, file, variable, constant, offset, description }` |
| `CONTINUE_FROM_WHERE_YOU_LEFT_OFF` | 逐字常量 |
| `ISSUE_SESSION_PROMPT` | 逐字常量（`# Issue Session`） |
| `WORK_ITEM_SESSION_PROMPT` | 逐字常量（`# Work Item Session`） |
| `PULL_REQUEST_CREATION_PROMPT` | 逐字常量（`# Pull Request Creation`） |
| `ISSUE_FIX_PROMPT` | 逐字常量 |
| `SELF_REVIEW_FIX_FIRST_PROMPT` | 逐字常量 |
| `PR_REVIEW_COMMENT_ONLY_PROMPT` | 逐字常量 |
| `ORCHESTRATE_PROMPT` | 逐字常量（`${Mue}` 展开为 `[ORCHESTRATE REQUEST]`） |
| `RUBBER_DUCK_PROMPT` | 逐字常量 |
| `PromptMode` | `'default' \| 'issue' \| 'work-item' \| 'pr' \| 'issue-fix' \| 'self-review' \| 'review' \| 'continue' \| 'orchestrate' \| 'rubber-duck'` |
| `normalizePromptMode(mode?)` | 规范化模式名与别名，未知返回 `'default'` |
| `promptModeForSessionType(sessionType?)` | 会话类型 → `PromptMode` |
| `getModePrompt(mode?)` | 返回对应原版提示词常量（`default` 返回 `undefined`） |
| `BASE_SYSTEM_PROMPT` | 重建保留的基础身份句（原版服务端基础提示词不在 JS 中） |
| `buildSystemPrompt(options?)` | `BASE_SYSTEM_PROMPT` + 模式原版提示词 + `## Environment` 块，段落以空行连接 |

`BuildSystemPromptOptions`：`{ cwd?: string; tools?: readonly string[]; mode?: string; model?: string; platform?: string; date?: string }`。

## 3. 行为

- `default` 模式只含基础身份句与环境块；无 `cwd` 时环境块写 `No workspace folder is open; file, shell and git tools are unavailable.` 且不输出 `Tools` 行。
- 模式原版提示词整段插入，仅出现一次；构建函数无状态、确定性，可重复调用而不叠加。
- 引擎接入：`backend/src/engine/index.ts` 的 `executeRun` 在 `resolveTooling()` 之后调用
  `buildSystemPrompt({ cwd: workspace.workspacePath, tools: tooling.definitions.map(d => d.name), mode: promptModeForSessionType(workspace.sessionType), model: resolved.model, platform: process.platform })`，
  并交给 `buildTurnMessages(history, systemPrompt)` 作为首条 system 消息；工具循环内 `turnMessages` 只追加 assistant/tool 消息。
- 归属说明：`backend/src/engine/**` 原由 `w7-thinking` 持有文件锁，经 `@指挥官` 批准释放后，本轮在 `feat/r7-07-system-prompt` 完成上述 3 处最小接入（`loadWorkspaceContext` 增加 `sessionType` 透传、删除本地 `buildSystemPrompt`、导入 `shared/src/domain/prompts.ts`）。

## 4. 原版与重建差异

- 原版基础 system prompt 由服务端下发，bundle 内不存在；`BASE_SYSTEM_PROMPT` 为重建保留文本。
- 原版提示词引用的工具（如 `create_pull_request`、`annotate_diff_line`）在重建后端不存在，原文按“逐字保留”要求未修改。
- 未纳入的功能提示词（widget inbox、spar、spawn、research、prCommentRef 等）见 `docs/research/71-system-prompt.md` §4。

## 5. 验证

- `npx tsc --noEmit -p shared/tsconfig.json && npx tsc --noEmit -p backend/tsconfig.json`：通过。
- `npx vitest run backend/test/system-prompt.test.ts tests/llm-stream.test.ts backend/test/llm-client.test.ts`：28 项通过（system-prompt 10 项：来源元数据、原文关键片段、环境变量替换、模式别名、幂等性、OpenAI 唯一 system 消息、Anthropic `system` 字段且 messages 不含 system，以及 mock db 驱动 `createAgentEngine().startRun` 两轮会话确认每轮仅 1 条 system 消息且包含原版 `# Issue Session` 与工作区/模式/工具环境信息）。
