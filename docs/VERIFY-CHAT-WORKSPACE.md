# VERIFY-CHAT-WORKSPACE — 工作区 → 聊天 → 工具调用 → 文件/终端/git 全链路验证

- 验证人：clean-04
- 方法：临时脚本 `%TEMP%/clean04/verify.mjs`（不在产物内），自建临时 git 仓库 `ws-test`（`a.txt` 内容 `alpha-content-12345` + 一次提交）、自建假 OpenAI 兼容 SSE 服务器（首轮返回 `tool_calls: read_file {"path":"a.txt"}`，收到 `role:"tool"` 消息后次轮返回文本 `The file a.txt contains: alpha-content-12345`）、以 `PORT=0` + 临时 `DB_PATH` 启动真实 `backend/src/index.ts`，通过 WebSocket（`token` 鉴权）逐项断言。
- 复跑方式：`node <verify.mjs>`（每次全新临时 DB 与临时仓库，互不污染）。

## 运行记录

### 第 1 轮（21:17，初始基线）
- 后端仅注册 349 个命令；`workspaces.open`、`read_workspace_file`、`write_workspace_file`、`send_message` 均未实现（unknown_command）；`list_workspaces` 返回 4 个演示工作区（`ws-1t-code-overview` 等）；`commit_workspace_files` 返回 `no_changes`。
- 当时已通过：`terminal_create → terminal_input 'echo hello' → terminal_output 含 hello → terminal_close`（feat-13 真实 shell 已落盘）。
- 后端日志：`extensions.ts` 注册时抛 `Duplicate command registration: undefined`（feat-18 改写中的中间态，下一轮消失）。

### 第 2 轮（21:20，feat-10/08 部分落盘）
- 通过 19 项：工作区 open/list、文件 list/read/write、`get_workspace_changes`、`workspaces.commit`（HEAD 前进）、终端全流程、越界拒绝（`path_outside_workspace`）。
- 失败：`send_message` 仍未注册；`upsert_model_provider`/`list_models`/`set_active_model` 仍走 core.ts 旧实现（详见缺陷 1）。
- 后端日志：`spaces.ts` 导入 `DEFAULT_SPACE_ID` 失败（feat-22 改写中间态）。

### 第 3 轮（21:21，core.ts 清理旧模型命令前）
- `send_message` 已注册，但 `upsert_model_provider` 仍返回旧形状且不存 apiKey，导致 `set_active_model('fake::fake-model')` 报 `Unknown model provider: fake`、`send_message` 报 `no_model_provider`。

### 第 4 轮（21:24）：33/33 通过（核心链路跑通）
| 组 | 检查项 | 结果 |
| --- | --- | --- |
| provider | 未配置 provider 时 `create_session` 成功 | PASS |
| provider | 未配置 provider 时 `send_message` 返回明确错误 `no_model_provider: No model provider configured. Add an API key in Settings → Model providers.` | PASS |
| provider | 未配置 provider 时不产生假回复（无 assistant 消息、无 delta/tool 事件） | PASS |
| workspace | `workspaces.open({path})` 打开临时 git 仓库 | PASS |
| workspace | `list_workspaces` 仅含刚打开的真实仓库（count=1，无演示工作区） | PASS |
| workspace | `list_workspace_files` 列出 `a.txt` | PASS |
| workspace | `read_workspace_file a.txt` 返回 `alpha-content-12345` | PASS |
| workspace | `write_workspace_file b.txt` 落盘，读回内容一致 | PASS |
| workspace | `get_workspace_changes` 显示 `b.txt` untracked（insertions=1） | PASS |
| workspace | `read_workspace_file ../outside-secret.txt` → `path_outside_workspace: Path escapes the workspace root.` | PASS |
| workspace | `write_workspace_file ../evil.txt` → 拒绝且磁盘未生成文件 | PASS |
| files | `read_file`（files 命令）`../outside-secret.txt` → `path_outside_workspace` | PASS |
| workspace | `workspaces.commit` 生成新提交（HEAD 变化） | PASS |
| terminal | `terminal_create` 返回 ptyId/terminalId | PASS |
| terminal | `terminal_input 'echo hello\r'` 接受 | PASS |
| terminal | 收到 `terminal_output` 且包含 `hello` | PASS |
| terminal | `terminal_close` 成功 | PASS |
| llm | `upsert_model_provider` 返回 `{id, kind, baseUrl, models, hasApiKey:true, apiKeyMasked}` | PASS |
| llm | `list_model_providers` 不泄露明文 apiKey（`sk-test-fake` 未出现） | PASS |
| llm | `list_models` 含 `fake::fake-model` | PASS |
| llm | `set_active_model({modelId:'fake::fake-model'})` → `{modelId:'fake::fake-model', auto:false}` | PASS |
| llm | `get_active_model` 返回同一 modelId | PASS |
| chat | `create_session({workspaceId})` 成功 | PASS |
| chat | `send_message({session_id, text, model, workspaceId})` 接受，返回 run_id/assistant_message_id | PASS |
| chat | 收到流式 `message_delta`（2 个增量） | PASS |
| chat | 收到 `tool_call`（toolName=read_file, arguments={path:'a.txt'}） | PASS |
| chat | 收到 `tool_result` | PASS |
| chat | `tool_result` 内容含真实文件内容 `alpha-content-12345`（工具真实读文件） | PASS |
| chat | 收到 `message_completed` 终止事件 | PASS |
| chat | 聊天过程无 `error` 事件 | PASS |
| chat | `list_session_messages` 持久化最终 assistant 文本 | PASS |
| chat | 假 LLM 被调用 2 次（首轮 tool_calls → 工具结果回传 → 次轮文本） | PASS |

事件序列（第 4 轮实测）：`user_message → status → tool_call → tool_result → message_delta ×2 → message_completed`。

### 第 5 轮（21:32，补充边界检查与修复复验）：35/36 通过
- 新增并通过：
  - `read_workspace_file` 绝对路径（仓库外 `outside-secret.txt`）→ `path_outside_workspace: Paths must be relative to the workspace root.`
  - `workspaces.open` 不存在目录 → `directory_not_found: Directory does not exist: ...`
- 本轮后端启动干净：26 个命令模块全部加载、473 个已注册方法，无加载/重复注册报错；`spaces.ts` 导入问题已消失。
- 唯一失败项：`LLM request model name is exactly "fake-model"` → 实测假 LLM 收到 `model: ":fake-model"`（见缺陷 2，归属 feat-08，截至 21:41 未修复；已两次通过看板通知 feat-08 并上报指挥官）。

## 缺陷与修复记录

### 缺陷 1（已修复）模型提供商命令被 core.ts 旧实现抢占 — 归属 feat-07 / core.ts
- 现象：`upsert_model_provider` 返回旧形状（`base_url/has_secret`，无 apiKey 持久化）；`list_models` 返回旧 `BUILTIN_MODELS`；`set_active_model` 报 `Unknown model provider: fake`；`send_message` 报 `no_model_provider`。
- 根因：`backend/src/index.ts` 按文件名字母序加载，`core.ts` 先注册了 `list_model_providers / upsert_model_provider / delete_model_provider / list_provider_models / list_models / list_session_models / test_model_provider / list_provider_catalog`，`providers.ts` 的 `registerIfMissing`（`registry.has`）全部跳过；同时 core.ts 还向 kv 种入假 `copilot` provider 与 `llama3.3-70b` 假模型（违反 RUNTIME-SPEC §6）。
- 处理：21:23 core.ts 删除全部模型提供商命令与假种子（仅保留 ping/version/get_server_info）。21:24 复验 provider 组全部 PASS。

### 缺陷 2（已修复）`splitModelId` 切片偏移错误，LLM 请求 model 名带前导冒号 — 归属 feat-08
- 位置：`backend/src/engine/llmClient.ts:170`
  ```ts
  const separator = modelId.indexOf('::');
  return { providerId: modelId.slice(0, separator), model: modelId.slice(separator + 2) };
  ```
- 现象：`fake::fake-model` 曾被解析成 `model = ':fake-model'`；假 OpenAI 服务器实测收到 `body.model === ':fake-model'`（应为 `'fake-model'`）。真实 OpenAI 兼容端点会 404/model_not_found。
- 处理：feat-08 已改为 `separator + 2`；第 6 轮复验（21:44）假 LLM 收到 `model: ["fake-model","fake-model"]`，全部 36/36 通过。

### 缺陷 3（观察，中间态）`spaces.ts` 导入 `DEFAULT_SPACE_ID` 失败 — 归属 feat-22
- 21:20 后端启动日志：`SyntaxError: The requested module '../../../shared/src/domain/spaces' does not provide an export named 'DEFAULT_SPACE_ID'`，导致 `spaces_*` 命令整模块缺失。已 board 通知 feat-22；不属于本次链路阻断项。

### 缺陷 4（观察，已消失）`extensions.ts` 重复注册 — 归属 feat-18
- 21:17 后端启动日志：`Duplicate command registration: undefined`（extensions.ts:741）。feat-18 落盘后消失。

## 最终结果（2026-12-29 21:32 第 5 轮）
- **35 / 36 断言通过**；RUNTIME-SPEC 第 4、5 节要求的完整链路（选择工作区 → 发送消息 → 流式回复 → 工具调用 → 文件/终端/git 操作）全部跑通：
  - 工作区：`workspaces.open` / `list_workspaces` / `list_workspace_files` / `read_workspace_file` / `write_workspace_file` / `get_workspace_changes` / `workspaces.commit`；无演示工作区残留。
  - 路径安全：`../` 读取、`../` 写入、绝对越界路径、`files` 命令越界读取、不存在的目录均被明确错误拒绝，且无磁盘副作用。
  - 终端：真实 shell 进程 `terminal_create → terminal_input 'echo hello' → terminal_output 含 hello → terminal_close`。
  - 模型：`upsert_model_provider` 真实持久化（列表打码不泄露明文 key）、`list_models` 聚合 provider 模型、`set_active_model` / `get_active_model` 生效。
  - 聊天：无 provider 时 `send_message` 返回 `no_model_provider` 且无任何假回复/假消息；配置 provider 后 `create_session({workspaceId}) → send_message({workspaceId})` 依次收到 `user_message → status → tool_call → tool_result → message_delta ×2 → message_completed`，`tool_result` 含真实文件内容 `alpha-content-12345`（`read_file` 工具真实执行），LLM 两轮调用（tool loop）与最终 assistant 文本均正确持久化。
- **第 6 轮（21:44）最终复验：36 / 36 通过，0 失败**。feat-08 已修复 `backend/src/engine/llmClient.ts:170`（`separator + 2`），假 LLM 收到 `model: ["fake-model","fake-model"]`；后端 26 模块 / 473 方法全部加载无报错（`spaces.ts` 已正常加载）。无遗留缺陷。
- 已 resolve 的缺陷：core.ts 旧模型提供商命令抢占（缺陷 1）、`splitModelId` 切片偏移（缺陷 2）、spaces.ts 导入（缺陷 3）、extensions 重复注册（缺陷 4）。
