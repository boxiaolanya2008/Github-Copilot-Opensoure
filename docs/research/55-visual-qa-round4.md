# 55 — 第四轮视觉 QA 核对清单与截图（R4-26）

本文件是第四轮（R4-26）对话组件还原的视觉 QA 记录：针对对话区（`/chats/:id` 与 `/new`）的空态轮播、用户/助手消息气泡、
思考过程折叠/展开、工具调用卡片（read / write / edit / bash / search / mcp / diff / plan / approval / question / error）、
附件/资源芯片、markdown 代码复制、模型变更行、状态栏/usage、文件预览与加载行，给出可执行核对清单、基于真实后端 RPC 的
实测截图、逐项还原状态表与仍存差距。截图、采集脚本、种子脚本与原始 DOM 报告位于 `docs/qa/round4/`。

## 1. 采集环境与方法

- 被测代码：分支 `feat/r4-26-conv-qa`，基线 `4f1041f`（`origin/master` 同步于 R3-18 文档提交）。本任务未修改
  `frontend/`、`backend/`、`shared/` 下任何源码。
- 数据注入（不修改主仓库源码）：
  - `docs/qa/round4/seed-round4.mjs` 在临时目录 `C:/Users/31702/AppData/Local/Temp/r4qa` 下创建示例工作区
    （`README.md`、`src/app.ts`、`src/util.ts`）与临时 SQLite 库 `qa.db`，向 `records` 表写入 1 个假 GitHub 账户
    （`acct_r4_qa` / `@qa-viewer`，占位 token）、1 个工作区（`ws_r4_qa`，`path` 指向示例工作区）、3 个会话
    （`sess_r4_demo` 18 条消息、`sess_r4_empty` 无消息、`sess_r4_stream` 4 条消息且 `isRunning: true` /
    `status: 'working'`）以及对应的 22 条 `messages` 记录。
  - 前端通过真实 `get_session_state` / `list_session_messages` / `list_sessions` / `workspaces.*` RPC 读取这些数据，
    对话组件本身没有被 mock 或替换。工具调用、思考、模型变更、错误行都以消息记录（`role`/`kind`/`toolName`/`status`/
    `arguments`/`result`/`success`）进入会话时间线。
  - 未配置 LLM provider，因此对话页固定显示 `No model provider configured. Add an API key in Settings → Model providers.`
    提示条（属真实空配置状态，不是本轮引入的缺陷）；不能通过 `send_message` 触发真实生成，流式状态由种子会话的
    `isRunning` / `status: 'streaming'` 驱动。
- 服务与端口（避开主仓库 5173/7801）：
  - 后端：`PORT=7803 DB_PATH=<tmp>/r4qa/qa.db GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id GITHUB_OAUTH_CLIENT_SECRET=qa-placeholder-secret npx tsx backend/src/index.ts`。
  - 前端：`cd frontend && BACKEND_PORT=7803 npx vite --port 5182 --strictPort`。
- 截图：Edge headless（`--headless=new`）1600×1000，CDP 驱动（`docs/qa/round4/capture-round4.mjs`，Node 24 全局
  `WebSocket`，无新增依赖），记录 `Runtime.exceptionThrown` 与 `console.error`。全部 6 个阶段的控制台错误均为 0 条
  （见 `report.json` 的 `consoleErrors`）。
- 加载行：`capture-round4.mjs` 通过 CDP `Page.addScriptToEvaluateOnNewDocument` 在 URL 带 `?qaDelay` 时把前端发出的
  `list_session_messages` WebSocket 帧延迟 4.5 秒，以观察 `Resuming session` 加载行；该脚本只存在于采集进程，不影响源码。
- 复现命令见 §6。

## 2. 截图清单与实测观察

全部截图位于 `docs/qa/round4/`（1600×1000）；DOM 测量数据见 `report.json`。

| 截图 | 路由 / 操作 | 实测观察 | 结论 |
|---|---|---|---|
| `model-change-and-user-bubble.png` | `/chats/sess_r4_demo` 滚到顶部 | 首行系统行 `Model changed from Claude Sonnet 4.5 to Claude Opus 5.5`（`data-testid="model-change-notice"`、`data-a11y-chat-announcement="model-change"`）；用户气泡右对齐（rect 759..1300 × 90..131）、`rounded-large` 灰底、行内代码正常；下方思考行默认折叠 | 通过 |
| `thought-collapsed.png` | 同上，默认折叠态 | `assistant-reasoning-toggle` `aria-expanded="false"`，标签 `Thought for 1s`，无 `assistant-reasoning-body` | 通过 |
| `thought-expanded.png` | 点击思考行 | `aria-expanded="true"`，`assistant-reasoning-body` 出现并带左侧竖线，显示两行推理正文 | 通过 |
| `tool-bash-expanded.png` | 展开 `Run unit tests` | `bash-tool-call`、`data-a11y-chat-announcement="cli-command"`；标题 `Run unit tests` + 等宽命令 `npm test`；展开后 `bash / Completed`、`$ npm test`、`Output` 两行测试结果 | 通过 |
| `tool-read-expanded.png` | 展开 `View index.ts` | `view-tool-call`、`file-read`；标签 `View index.ts`；展开显示参数 JSON `{ "path": "backend/src/index.ts" }` 与 `Output` 代码文本 | 通过（通用输出面板） |
| `tool-generic-mcp-expanded.png` | 展开 MCP 工具 | `generic-tool-call`；标签 `Mcp github search issues`（原始工具名按空格首字母大写）；展开显示参数 JSON 与 `Output: 3 issues found` | 部分（无 MCP 专属卡片） |
| `tool-failed-expanded.png` | 失败 bash 卡片 | `data-tool-status="failed"`，失败自动展开（`aria-expanded="true"`），标题 `Build frontend / Failed`，红色 `error TS2322: Type 'string' is not assignable to type 'number'.` | 通过 |
| `markdown-code-block.png` | 助手 markdown 消息 | `Summary` h2、段落、无序列表 3 项、粗体 2 处、行内代码 2 处、安全链接（`target="_blank"`）、`data-component="code-block"` 代码块；代码块内 `button` 数 = 0 | 通过（代码复制缺失，见 §4） |
| `system-error-row.png` | 系统错误行 | `system-error-row`，红色 `text-danger`，文案 `Rate limit reached for model claude-opus-5-5. Retry in 30s.` | 通过 |
| `attachments-not-rendered.png` | 带 2 个附件的用户消息 | 记录含 `review-notes.pdf` 与 `screenshot.png`；页面仅显示文本 `Thanks. Also check the composer.`，无附件名、无 `[data-attachment]`/`[data-testid*=attachment]` 元素（计数 0） | 未实现（见 §5） |
| `incomplete-response.png` | 中断的助手消息 | 助手文本下方出现 `Incomplete response`（`assistant-message-interrupted`），行 `data-status="interrupted"` | 通过 |
| `status-bar-and-composer.png` | 滚到底部 | 底部 composer（`Steer this session…`）、无 provider 提示条、状态行 `sess_r4_demo/claude-sonnet-4.5 Interactive` 与状态圆点；全文无 `usage` / `tokens used` / `input tokens` 等用法信息 | 部分（状态栏通过，usage 缺失） |
| `empty-state-hint-1.png` | `/chats/sess_r4_empty` | `conversation-empty-state`：Copilot mark（48，灰）与 `session-hint-text` 第一条 `This session is your scratch pad. Try things here.`；无消息行 | 通过 |
| `empty-state-hint-2.png` | 同页 6.5 秒后 | 提示轮播为带行内代码的 `Type / to explore session commands.`（`/` 带 `code` 底色）；采集脚本在截图前一刻记录的 DOM 文本为第二条 `Sessions are a good place to think out loud.`，说明 6 秒间隔的轮播确实在轮换 | 通过 |
| `loading-row.png` | `/chats/sess_r4_empty?qaDelay=1`，等待 1.2 秒 | 居中显示旋转指示器 + `Resuming session`（`conversation-loading-row`），`conversation-empty-state` 尚未出现；4.5 秒后自动落到空态（`settledToEmptyState=true`） | 通过 |
| `streaming-thinking-working.png` | `/chats/sess_r4_stream` | 思考行进行中：`Thinking · Inspecting the failing test output before starting the dev server.`，`assistant-reasoning-progress` 带 `data-streaming`；`Start dev server npm run dev …` 工具行 `Running` 旋转 chip；末尾助手占位 `Working`；`conversation-recent-activity` 带 `data-streaming-recent`；发送按钮变为停止按钮 | 通过 |
| `file-preview-markdown.png` | 会话页点右上角面板开关 → `Files` → `README.md` | 右侧 `right-panel` 打开（默认 `changes` 页签，含 `Files / Changes / Terminal / Context`），`Files` 树加载出 `src` 与 `README.md`，点击后 `File preview` 区域渲染 markdown 标题、段落与列表 | 通过 |
| `file-preview-code.png` | 展开 `src` → 点击 `app.ts` | `code-file-viewer` 渲染带行号的 `src/app.ts` 内容（9 行） | 通过 |
| `right-panel-context.png` | 面板切换到 `Context` | 显示 Session（标题 / ID / 状态 / 模型 / 时间）、Workspace、Model、Environment、Account；`usage` / `tokens` / `context window` / `cost` 匹配 0 条 | 无 usage（见 §5） |
| `new-page.png` | `/new` | 独立 composer 页（`Ask anything or paste a URL. Use / for commands…`），无 `conversation-body`、无 `conversation-empty-state` | 说明性截图（空态轮播不在 `/new`） |

## 3. 可执行 QA 核对清单

每项含：路由 / 操作步骤 / 期望 / 实测 / 截图路径（相对 `docs/qa/round4/`）。`[x]` 本轮实测通过；`[ ]` 未实现、存在差距或未覆盖。

### 3.1 对话区空态轮播
- [x] 路由 `/chats/:id`（该会话无消息）；步骤：打开会话等待动画结束；期望：居中 Copilot mark + `session-hint-text` 显示池畔提示文案；实测 `This session is your scratch pad. Try things here.`；截图 `empty-state-hint-1.png`。
- [x] 同上；步骤：保持页面 ≥6 秒；期望：提示文案轮播到下一条；实测 `Type / to explore session commands.`（`/` 为行内代码样式），脚本同时记录到第二条文案；截图 `empty-state-hint-2.png`。
- [ ] 路由 `/new`；期望：若“对话区空态”包含新建页，也应显示空态轮播；实测 `/new` 是独立 composer 页，无 `conversation-body` / `conversation-empty-state`；截图 `new-page.png`。空态轮播仅在 `/chats/:id`（会话详情）生效。

### 3.2 用户 / 助手消息气泡
- [x] `/chats/sess_r4_demo`；步骤：观察用户消息；期望：右对齐灰底圆角气泡、行内代码渲染；实测 rect (759,90)–(1300,131)，`data-user-message-bubble` 存在；截图 `model-change-and-user-bubble.png`。
- [x] 同上；步骤：观察助手 markdown 消息；期望：标题、列表、粗体、行内代码、安全外链、围栏代码块渲染；实测各元素计数见 `report.json`（h2 ×1、li ×3、strong ×2、code ×2、a ×1、code-block ×1）；截图 `markdown-code-block.png`。
- [x] 同上；步骤：观察中断的助手消息（`status: interrupted`）；期望：显示 `Incomplete response`；实测通过；截图 `incomplete-response.png`。
- [x] `/chats/sess_r4_stream`；步骤：观察流式中空的助手消息；期望：显示 `Working`（流式）而非空白；实测 `assistant-message-pending` 文本为 `Working`；截图 `streaming-thinking-working.png`。真实 LLM 生成下的 `message_delta` 片段累积未在本轮覆盖（无 provider）。
- [ ] 悬停消息行显示时间戳与复制按钮（`Copy user message` / `Copy assistant message`）；按钮仅在 `group-hover` / `focus-within` 时可见，本轮 headless 未 hover，未截图；实现存在于 `MessageBubble.tsx`。

### 3.3 思考过程折叠 / 展开
- [x] `/chats/sess_r4_demo`；步骤：观察默认思考行；期望：折叠，无正文，`aria-expanded=false`；实测 `Thought for 1s`；截图 `thought-collapsed.png`。
- [x] 同上；步骤：点击思考行；期望：展开显示推理正文并带左侧竖线；实测 `aria-expanded=true`、`assistant-reasoning-body` 正文两行、`border-l` 存在；截图 `thought-expanded.png`。
- [x] `/chats/sess_r4_stream`；步骤：观察进行中思考；期望：`Thinking` + `·` + 首行摘要，`data-streaming`；实测 `Thinking · Inspecting the failing test output before starting the dev server.`；截图 `streaming-thinking-working.png`。
- [ ] 思考时长：种子消息带 `durationMs: 4200` / 时间戳区间，但页面显示 `Thought for 1s`。原因：后端 `normalizeSessionMessage`（`backend/src/commands/sessions.ts`）只保留 `id/sessionId/role/content/kind/createdAt/toolName/toolCallId/arguments/result/success/status/modelId/attachments`，丢弃 `durationMs`/`thoughtMs`/`startedAt`/`completedAt`，前端只能回退为 1s。

### 3.4 工具调用卡片
- [x] read：`View index.ts`，`view-tool-call` / `file-read`；展开显示参数 JSON 与 Output；截图 `tool-read-expanded.png`。
- [x] write：`Create NOTES.md`，`edit-tool-call` / `file-create`；标签正确，但仅显示参数 JSON 与 Output；截图 `thought-expanded.png`（列表中可见）。
- [x] edit：`Edit App.tsx`，`edit-tool-call` / `file-edit`；标签正确，仅参数 JSON + Output，无内联 diff 视图；截图 `thought-expanded.png`。
- [x] bash：`Run unit tests` + 命令预览 `npm test`，展开后有 `$ npm test` 与 Output；截图 `tool-bash-expanded.png`。
- [x] search：`Searched createAgentEngine`，`search-tool-call` / `code-search`；截图 `thought-expanded.png`。
- [x] mcp：渲染为通用卡片 `Mcp github search issues`（`generic-tool-call`），展开有参数与 Output；无 MCP 专属图标/标题/服务器分组；截图 `tool-generic-mcp-expanded.png`。
- [x] diff：渲染为通用卡片 `Diff`（`generic-tool-call`），仅 JSON 参数与纯文本输出，无差异视图；截图 `thought-expanded.png`。
- [x] plan：渲染为通用卡片 `Plan`，仅 JSON 参数与文本输出，无步骤/计划 UI；截图 `thought-expanded.png`。
- [x] approval：渲染为通用卡片 `Request approval`，无批准/拒绝交互；截图 `thought-expanded.png`。
- [x] question：渲染为通用卡片 `Ask user`，无问答交互；截图 `thought-expanded.png`。
- [x] error：失败的 bash 卡片 `Build frontend / Failed` 自动展开并红字显示错误；`system-error-row` 显示系统错误；截图 `tool-failed-expanded.png`、`system-error-row.png`。
- [x] running：`Start dev server` 工具行显示 `Running` 旋转 chip 与 `…`；截图 `streaming-thinking-working.png`。
- [ ] 工具调用分组（`tool-call-group`、`view-group` 等）与 `Show N earlier tool calls`（>50 条）未在本轮造数截图；实现存在于 `ConversationTimeline.tsx`（默认最多 50 条）。

### 3.5 附件 / 资源芯片
- [ ] `/chats/sess_r4_demo`；步骤：用户消息记录带 `attachments: [review-notes.pdf, screenshot.png]`；期望：气泡内或下方显示附件/资源芯片（文件名、类型或缩略图）；实测仅渲染文本，`attachmentNamesRendered=[]`、`attachmentElements=0`；截图 `attachments-not-rendered.png`。前端 `ConversationMessage` 类型与 `MessageBubble` 均无附件字段/渲染（后端 `normalizeSessionMessage` 保留了 `attachments`，但 `normalizeConversationMessage` 未读取）。

### 3.6 Markdown 代码复制
- [ ] `/chats/sess_r4_demo`；步骤：观察助手消息中的围栏代码块；期望：代码块带复制按钮（可复制代码文本）；实测 `data-component="code-block"` 内 `button` 数 = 0，无复制控件；截图 `markdown-code-block.png`。注：`frontend/src/features/markdown/CodeBlock.tsx` 用于文件预览的 MarkdownView，对话时间线使用的是 `MarkdownLite.tsx`，不含复制按钮。

### 3.7 模型变更行
- [x] `/chats/sess_r4_demo`；步骤：观察顶部系统行；期望：`model-change-notice`、`data-a11y-chat-announcement="model-change"`、图标 + 文案 + 时间；实测 `Model changed from Claude Sonnet 4.5 to Claude Opus 5.5`，17:00 时间戳；截图 `model-change-and-user-bubble.png`。
- [ ] `Auto switched` / `Limit reached.` / `Content policy refusal.` / `Queued:` / `Changing model` 等分支由 `conversationApi.ts` 的 `applySessionEvent` 处理；本轮种子为历史消息直出，未逐一造事件截图（只有普通 `Model changed from … to …`）。

### 3.8 状态栏 / usage
- [x] `/chats/sess_r4_demo`；步骤：滚到底部观察状态行；期望：会话 id/模型、模式、运行状态圆点；实测 `sess_r4_demo/claude-sonnet-4.5 Interactive` + 空心圆点（非运行态）；`/chats/sess_r4_stream` 中圆点为绿色；截图 `status-bar-and-composer.png`、`streaming-thinking-working.png`。
- [ ] usage（token 用量 / 费用 / 上下文窗口）：对话页与 `Context` 页签均无相关元素（`usageMatches=[]`）；截图 `right-panel-context.png`。

### 3.9 文件预览
- [x] `/chats/sess_r4_demo`；步骤：点击右上角面板开关 `conversation-panel-toggle` → 点击 `Files` 页签；期望：列出工作区文件；实测 `Files` 树含 `src`、`README.md`，无空态/错误；截图 `file-preview-markdown.png`。
- [x] 点击 `README.md`；期望：`File preview` 区域渲染 markdown；实测标题 `r4qa sample workspace`、段落、列表；截图 `file-preview-markdown.png`。
- [x] 展开 `src` 点击 `app.ts`；期望：代码查看器带行号；实测 `code-file-viewer` 显示 `src/app.ts` 9 行；截图 `file-preview-code.png`。
- [ ] 从工具调用（如 `View index.ts`）直接打开文件预览或 diff 查看器：未实现，工具卡片只显示文本 Output；文件预览仅位于右侧面板 `Files` 页签。

### 3.10 加载行与流式状态
- [x] `/chats/sess_r4_empty?qaDelay=1`；步骤：在 `list_session_messages` 未返回时观察；期望：居中加载行 `Resuming session` + 旋转指示器；实测存在且 4.5 秒后自动消失进入空态；截图 `loading-row.png`。
- [x] `/chats/sess_r4_stream`；步骤：打开运行中的会话；期望：进行中思考 `Thinking`、运行中工具 `Running`、末尾助手占位 `Working`、停止按钮；实测全部出现；截图 `streaming-thinking-working.png`。
- [ ] 真实后端引擎流式生成（`assistant.message_delta` / `tool.execution_start` / `tool.execution_complete` 等实时事件）未在本轮触发：环境未配置 LLM provider，`send_message` 返回 `No model provider configured`；流式态由种子会话的 `isRunning`/`status` 驱动，仅验证了渲染路径。

## 4. 逐项还原状态表（对照用户要求）

| 要求 / 组件 | 实测表现 | 结论 | 证据 |
|---|---|---|---|
| 对话区空态轮播 | `/chats/:id` 空会话显示 Copilot mark + 10 条提示文案，6 秒轮播，含行内代码提示 | 通过 | `empty-state-hint-1.png`、`empty-state-hint-2.png` |
| 用户消息气泡 | 右对齐 `rounded-large bg-muted` 灰底气泡，markdown/行内代码渲染 | 通过 | `model-change-and-user-bubble.png` |
| 助手消息气泡 | 助手 markdown（标题/列表/粗体/行内代码/链接/代码块）；中断时 `Incomplete response`；流式空内容 `Working` | 通过 | `markdown-code-block.png`、`incomplete-response.png`、`streaming-thinking-working.png` |
| 思考过程折叠 / 展开 | 默认折叠 `Thought for Ns`；点击展开正文（左侧竖线）；进行中 `Thinking · 摘要` + `data-streaming` | 通过（历史数据）/部分 | `thought-collapsed.png`、`thought-expanded.png`、`streaming-thinking-working.png` |
| 思考时长与实时推理 | 种子 `durationMs` 被后端丢弃导致恒为 `Thought for 1s`；实时引擎未产生、前端未消费 reasoning 事件（无 thought/reasoning 事件分支） | 差距 | `report.json` `checks.conversation.top.thoughtToggleText` |
| 工具卡片：读文件（read） | `View <file>` + 参数 JSON + Output，`file-read` 公告 | 通过（通用输出面板，无语法高亮/行号） | `tool-read-expanded.png` |
| 工具卡片：写文件（write） | `Create <file>`，`file-create` 公告；仅参数 JSON + Output，无 diff/内容预览 | 基本通过 | `thought-expanded.png` |
| 工具卡片：编辑（edit） | `Edit <file>`，`file-edit` 公告；仅参数 JSON + Output，无内联 diff | 基本通过 | `thought-expanded.png` |
| 工具卡片：bash | 描述标题 + 等宽命令预览；展开 `$ 命令` + Output | 通过 | `tool-bash-expanded.png` |
| 工具卡片：search | `Searched <pattern>` | 通过 | `thought-expanded.png` |
| 工具卡片：mcp | 退化为通用卡片，标题为原始工具名首字母大写（`Mcp github search issues`） | 部分 | `tool-generic-mcp-expanded.png` |
| 工具卡片：diff | 通用卡片 `Diff`，纯文本输出，无差异视图 | 差距 | `thought-expanded.png` |
| 工具卡片：plan | 通用卡片 `Plan`，无步骤清单/进度 UI | 差距 | `thought-expanded.png` |
| 工具卡片：approval | 通用卡片 `Request approval`，无可点击的批准/拒绝 | 差距 | `thought-expanded.png` |
| 工具卡片：question | 通用卡片 `Ask user`，无问答输入 | 差距 | `thought-expanded.png` |
| 工具卡片：error | 失败工具自动展开、`Failed` + 红字错误；系统错误行红字 `system-error-row` | 通过 | `tool-failed-expanded.png`、`system-error-row.png` |
| 工具卡片：running | `Running` 旋转 chip + 尾部 `…` | 通过 | `streaming-thinking-working.png` |
| 附件 / 资源芯片 | 消息附件完全不渲染 | 未实现 | `attachments-not-rendered.png` |
| markdown 代码复制 | 代码块无复制按钮（0 个 button） | 未实现 | `markdown-code-block.png` |
| 模型变更行 | `model-change-notice` + `data-a11y-chat-announcement="model-change"` | 通过 | `model-change-and-user-bubble.png` |
| 状态栏 | 会话 id/模型、模式、运行状态圆点 | 通过 | `status-bar-and-composer.png` |
| usage（token/费用/上下文） | 对话页与 Context 页签均无 usage 信息 | 未实现 | `right-panel-context.png` |
| 文件预览 | 右侧面板 `Files` 页签：markdown 预览 + 代码查看器（行号） | 通过（独立于工具卡片） | `file-preview-markdown.png`、`file-preview-code.png` |
| 加载行 | `Resuming session` 旋转行；流式下 `Thinking` / `Working` / `Running` | 通过 | `loading-row.png`、`streaming-thinking-working.png` |

## 5. 仍存差距与未覆盖项

1. **附件/资源芯片未渲染**：后端消息记录保留 `attachments`，但前端 `normalizeConversationMessage` 不读取、`MessageBubble` 不渲染；种子消息带两个附件时页面只有正文。
2. **markdown 代码块无复制按钮**：对话时间线使用 `MarkdownLite.tsx`，代码块只有 `pre > code`，没有任何复制控件；文件预览用的 `features/markdown/CodeBlock.tsx` 未接入时间线。
3. **usage 缺失**：状态栏只有 `会话id/模型 + 模式 + 圆点`；对话页与右侧 `Context` 页签都没有 token 用量、费用或上下文窗口信息。
4. **mcp / diff / plan / approval / question 均为通用工具卡片**：能显示标题、参数 JSON、输出文本与状态，但没有各自专用的交互或视图（无 MCP 服务分组，无 diff 高亮，无计划步骤 UI，无批准/拒绝按钮，无问答控件）。
5. **read / write / edit 无专用结果查看器**：展开后统一为参数 JSON + `Output` 文本；`View index.ts` 不显示带行号或语法高亮的文件内容，`Edit`/`Create` 不显示 diff。
6. **思考时长丢失**：后端 `normalizeSessionMessage` 不保留 `durationMs`/`thoughtMs`/`startedAt`/`completedAt`，历史消息的思考行恒显示 `Thought for 1s`；同一条路径也让 `Thought for Ns` 的真实秒数无法从持久化消息还原。
7. **实时推理事件未闭环**：前端 `applySessionEvent` 与 `sessionStore` 均无 `thought`/`reasoning` 事件分支，后端引擎也未产出相关事件；本轮流式思考仅通过种子消息的 `status: 'streaming'` 字段验证渲染。
8. **未触发真实 LLM 生成**：未配置 provider，无法验证 `send_message` 后的真实流式 `message_delta`、工具执行事件与完成后状态收敛；本轮以数据库种子消息 + `isRunning` 驱动。
9. **/new 无对话空态轮播**：`/new` 是独立 composer 页，空态轮播只在 `/chats/:id` 的空会话出现；若需求要求新建页也显示轮播，需另行接线。
10. **未覆盖的交互**：消息行悬停操作条（时间戳 / 复制按钮）、工具调用 >50 条时的 `Show N earlier tool calls`、`Auto switched` / `Queued:` 等模型变更分支、`file-preview` 的 `Changes` / `Terminal` 页签、滚动到底部按钮点击均未在 headless 中截图验证。
11. **无 provider 提示条**：所有对话截图中出现的 `No model provider configured…` 为当前空配置的真实状态，不代表第四轮缺陷，但会压缩时间线可视高度。

## 6. 复现命令

```bash
# 1) 种子数据（仅写入临时目录）
node docs/qa/round4/seed-round4.mjs "C:/Users/31702/AppData/Local/Temp/r4qa"

# 2) 临时后端（占位 OAuth 环境变量，不触碰主仓库 .env / app.db）
PORT=7803 DB_PATH="C:/Users/31702/AppData/Local/Temp/r4qa/qa.db" \
  GITHUB_OAUTH_CLIENT_ID=qa-placeholder-client-id GITHUB_OAUTH_CLIENT_SECRET=qa-placeholder-secret \
  npx tsx backend/src/index.ts

# 3) 前端 dev server
cd frontend && BACKEND_PORT=7803 npx vite --port 5182 --strictPort

# 4) 采集
node docs/qa/round4/capture-round4.mjs http://localhost:5182 docs/qa/round4
```
