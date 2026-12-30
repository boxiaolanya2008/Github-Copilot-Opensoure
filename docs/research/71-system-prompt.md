# 71 — 原版系统提示词挖掘（System Prompt Extraction）

调研目标：从 `github-app-no-soure/files/github-exe-extracted/assets/*.js`（1567 个 chunk）中找出原版系统提示词（system prompt）原文与动态拼接变量，接入重建后端 agent 引擎。

## 1. 搜索方法与范围

- 用 `rg` 在 `assets/*.js` 中搜索：`You are `、`You are an`、`system prompt`、`systemPrompt`、`system_prompt`、`system-prompt`、`instructions`、`Copilot`、`toolUse`、`working directory`、`codebase`、`helpful assistant`、`coding assistant`、`AI assistant`、`agent_type` 等关键词。
- 额外用 Node 扫描器把全部 1567 个 `.js` 中的反引号模板字符串与单/双引号长字符串抽出，按散文占比、长度与提示词关键词打分，人工复核所有长度 ≥ 180 的英文指令块。
- 重点 chunk：`useWebSocketTransport-B_zITPWP.js`（3.99 MB）、`App-CadoFbyw.js`、`launch-CI2b2JVZ.js`、`composer-DIv7Hazy.js`、`Conversation-DTjFx5aJ.js`、`run-DkIZtJt9.js`、`useConversationTaskOpener-Bff7rtj7.js`、`prCommentRef-D2MRrWHs.js`、`useResizableSidebarWidth-DgjugLnt.js`、`WorkspaceView-Chy-k-E3.js`、`PROJECT-*.js` 以及 `dist-BJX5pXYM.js` 等。

## 2. 结论：原版基础 system prompt 不在 JS bundle 中

- **未找到**基础身份/总系统提示词（没有 `You are GitHub Copilot, ...`、`You are an AI ...`、`helpful assistant`、`<instructions>`、`<tools>` 之类字符串）。
- 原版前端只是展示与透传系统提示词：
  - `developerSettingsStore-BMahbADq.js` 有 `showSystemPrompt` 调试开关，`Conversation-DTjFx5aJ.js` 用 `isSystemPromptMessage` 渲染 `system-prompt` 行；
  - `useWebSocketTransport-B_zITPWP.js` 创建会话时把用户草稿的 `systemPrompt` 作为 `system_prompt` 发给服务端（`CW({... systemPrompt: l ...})`）；
  - 真正的 agent 基础系统提示词由原版 Copilot 服务端下发，不在桌面端 bundle 内。
- **找到**的是前端内嵌的 9 个 agent/会话提示词模板，全部集中在 `assets/useWebSocketTransport-B_zITPWP.js`，逐字提取到 `shared/src/domain/prompts.ts`。

## 3. 提取的原版提示词（逐字，未翻译/未改写）

来源文件统一为 `assets/useWebSocketTransport-B_zITPWP.js`；offset 为文件字符偏移（字符串字面量起始反引号位置）：

| 常量 | 原变量 | offset | 用途 |
|---|---|---|---|
| `CONTINUE_FROM_WHERE_YOU_LEFT_OFF` | `Loe` | 16053 | 恢复中断轮次时的提示（`Continue from where you left off.`） |
| `ISSUE_SESSION_PROMPT` | `hr` | 16092 | Issue 会话开场指令（`# Issue Session`） |
| `WORK_ITEM_SESSION_PROMPT` | `Roe` | 16396 | Work item 会话开场指令（`# Work Item Session`） |
| `PULL_REQUEST_CREATION_PROMPT` | `zoe` | 16877 | 创建 PR 工作流 + PR 描述写作规范（`# Pull Request Creation`，8330 字符） |
| `ISSUE_FIX_PROMPT` | `Vce` | 50759 | 修复会话关联 issue 的指令 |
| `SELF_REVIEW_FIX_FIRST_PROMPT` | `ple` | 58303 | fix-first 模式自审 |
| `PR_REVIEW_COMMENT_ONLY_PROMPT` | `mle` | 58737 | comment-only 模式 PR review（`You are reviewing someone else's pull request...`） |
| `ORCHESTRATE_PROMPT` | `Nue` | 98920 | `/orchestrate` 指令；原值 `${Mue}\n...`，其中立即量 `Mue = "[ORCHESTRATE REQUEST]"`，导出常量已按运行时拼接结果展开为 `[ORCHESTRATE REQUEST]\n...` |
| `RUBBER_DUCK_PROMPT` | `Gue` | 103759 | `/rubber-duck` 审查请求 |

每个常量的来源元数据记录在 `ORIGINAL_PROMPT_SOURCES`（id / file / variable / constant / offset / description）。

## 4. 发现的其他 prompt 片段（未纳入首批常量）

这些也是原版 JS 中的真实提示词，但属于更窄的功能或依赖重建后端尚未提供的工具，本轮未接入：

- `useWebSocketTransport-B_zITPWP.js`：`[WIDGET INBOX REQUEST]`（@110583）、`/spar`（@104375）、`/spawn`（@106230）、`/research`（@102918）、PR 描述评估/合并就绪（`Boe`）、PR 创建前 sandbox preflight 说明（`fle(...).instructions`）。
- `prCommentRef-D2MRrWHs.js`（@3654 / @5553 / @10688）：PR 评论修复的子代理提示词。
- `useResizableSidebarWidth-DgjugLnt.js`（@1326 / @2560 / @2714 / @5821 / @5956）：PR review 线程回复与 ACTION-FIRST WORKFLOW。
- `WorkspaceView-Chy-k-E3.js`（@97604 / @99480）：PR 评审评论汇总。
- `targetHighlight-BDFaQGEm.js`（@2590）：语音控制意图识别。
- `dist-BJX5pXYM.js`（@293877 / @295489 / @301099 / @304883）：React Scan 性能分析提示词。
- `PROJECT-*.js`（11 个）：Project 模板（Chief of staff / Inbox / Q&A / Bug reporter / CI fixer 等），是项目级 `prompt` 模板而非系统提示词。

## 5. 动态变量与差异说明

- 原版 JS 未出现 `buildSystemPrompt({cwd, tools, mode, model})` 这样的模板函数；会话创建参数中只有 `cwd`、`workspaceId`、`model`、`agent`、`systemPrompt`（用户草稿）等字段。
- 重建后端保留此前的基础身份句作为 `BASE_SYSTEM_PROMPT`（原版基础提示词不在 JS 中，无法逐字照搬），并在其后追加：
  - 按模式选中的原版提示词（`issue` / `work-item` / `pr` / `issue-fix` / `self-review` / `review` / `continue` / `orchestrate` / `rubber-duck`）；
  - 动态 `## Environment` 块：`Workspace root`（缺省时说明工具不可用）、`Mode`、`Model`、`Platform`、`Date`、`Tools`。
- 原版提示词中引用的工具名（`create_pull_request`、`annotate_diff_line`、`list_repositories`、`create_session` 等）与重建后端现有 7 个工具（`read_file`、`write_file`、`list_dir`、`search_files`、`run_command`、`git_status`、`git_diff`）不同；按要求原文逐字保留，未改写工具名。
- 模式映射：`promptModeForSessionType` 将 `general_chat`/`chat`/`side_chat`/`agent`/`project` 映射为 `default`，`issue*` → `issue`，`work_item*` → `work-item`，`pull_request*`/`pr` → `pr`，`review`/`code_review` → `review`。
- 接入方式：`backend/src/engine/index.ts` 在 `executeRun` 构造 `turnMessages` 前调用 `buildSystemPrompt`，并把 `workspace.sessionType` 经 `promptModeForSessionType` 映射为模式；每轮 `streamChat` 请求都复用同一份 `turnMessages`（1 条 system + 历史消息），后续工具调用只追加 assistant/tool 消息，不会重复叠加 system 消息。
