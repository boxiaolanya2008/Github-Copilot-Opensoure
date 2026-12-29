# 41 — LLM Providers / 模型提供商（调研）

> 来源（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`
> 主要切片：`ModelProvidersSettingsView-DLdCJG2h.js`（126 KB）、`model-provider-icons-BW2Q4Boi.js`、
> `useWebSocketTransport-B_zITPWP.js`（provider/model store 与命令分发）、`newSessionModelDefaultTelemetry-DNJPnsUu.js`、
> `modelCatalogFeatureFlags-Ck1MZblc.js`、`modelStore-BDZAup9Z.js`（re-export）。
> 重建实现：`shared/src/domain/llm.ts`、`backend/src/llm/{client,storage,index}.ts`、
> `backend/src/commands/providers.ts`、`frontend/src/features/modelProviders/index.tsx`。

## 1. 原版模型提供商设置界面

`ModelProvidersSettingsView` 导出于 `ModelProvidersSettingsView-DLdCJG2h.js`（`export{va as ModelProvidersSettingsView}`）。
设置分区元信息来自 `settingsSections-BTvW3YLw.js`：

| section id | 标题 | 描述 |
|---|---|---|
| `model-providers-providers` | `Providers` | `Bring your own API keys to use model providers beyond Copilot.` |
| `model-providers-models` | `Models` | （无） |

原版界面由以下块组成：

### 1.1 Configured providers 列表（`ga` / `ba`）

- 头部：`Configured providers`，描述 `Access models from other providers with your own API keys. Keys stay private and go straight to the provider.`。
- 列表为 `ul.flex.flex-col.gap-2`，每个 provider 渲染为 `hn` 卡片：`group overflow-hidden rounded-medium border border-muted bg-default`，
  卡片内头部由 provider 名称 / kind 图标（`model-provider-icons-BW2Q4Boi.js`）/ 描述 / actions 组成，底部为模型子区（`gn`）。
- 模型子区：`header.flex.items-center.justify-between.gap-2`，标题 `Models (${count})`，count 为 0 时显示 `No models configured`；
  操作区含 `Refresh catalog` / `Refreshing…`、`Browse catalog`、`Add model by ID` 等。
- 添加 provider 主按钮：`Add provider`（`data-testid="model-provider-add-provider-picker"`，带图标），点击弹出 provider kind 选择器：
  popup 宽 `w-80`、对齐 `end`、`ariaLabel="Add model provider"`，输入占位 `Search providers…`，空态 `No matching providers`；
  绑定项标题由 kind 图标 + `kind.label` + `kind.description` 组成。
- 无任何 provider 且非加载时显示空态：`Bring your own model providers` /
  `Your API keys stay private and go straight to your provider.`，以及可添加的 kind 卡片（`Ia`：`group flex w-full items-center gap-3 rounded-medium border border-muted p-3 text-left ...`，
  aria-label `${kind.label}, add provider`，含 `mt-0.5 shrink-0 text-default` 图标、`text-body-ui font-semibold text-default` 标题、`line-clamp-2 text-caption text-muted` 描述）。
- 加载态：居中 spinner，`srText` 为 `Loading model providers`（`py-8`）。
- 添加/保存成功 toast：`Model provider added.`；连接测试结果 aria 文本
  `Model provider status checked: ${connected} connected, ${failed} failed.`（无失败时省略后半）。

### 1.2 Provider kinds（原版 `ua` 列表 + 文案逐字）

| kind | 标签 | 描述 |
|---|---|---|
| `github_copilot` | `GitHub Copilot` | `Provided by your signed-in GitHub account.` / `From your GitHub Copilot subscription.` |
| `openai` | `OpenAI` | `Hosted models over the Chat Completions API.` |
| `anthropic` | `Anthropic` | `Hosted Claude models over the Messages API.` |
| `azure` | `Azure OpenAI` | `Service deployments via your resource host, API version, and per-model deployment names.` |
| `azure_foundry` | `Microsoft Foundry` | `OpenAI-compatible endpoints. Defaults to the Responses API for GPT-5.` |
| `ollama` | `Ollama (local)` | `Local runtime with no API key, over the OpenAI-compatible /v1 endpoint.` / `Local runtime endpoint with no API key required.` |
| `foundry_local` | `Foundry Local` | `Local runtime with no API key, over an OpenAI-compatible endpoint.` |
| `winml` | `Windows ML` | `Run a model from the Azure ML registry on your own hardware with full acceleration.` |
| `custom` | `Custom endpoint` | `Any OpenAI-compatible HTTP endpoint (vLLM, OpenRouter, fine-tune, etc.).` |

图标映射在 `model-provider-icons-BW2Q4Boi.js`：`openai`/`anthropic`/`xai`/`googleaistudio`/`azure*`/`msfoundry`/`ollama`/
`foundry_local`/`winml`/`github_copilot`/`custom` 使用 `/model-icons/*-{light,dark}.svg`（部分走 CSS mask，主题切换时按 `data-theme-tone` 显示）。

### 1.3 Provider 表单字段与校验文案（逐字）

- `Display name`，校验 `Enter a display name.`。
- `Base URL`，校验 `Enter a base URL.` / `Enter a valid URL starting with http:// or https://.`；
  - OpenAI：`Include the OpenAI-compatible root, e.g. "https://api.openai.com/v1" or "https://api.together.xyz/v1".`
  - Anthropic：`Anthropic API root, e.g. "https://api.anthropic.com".`
  - Azure OpenAI：`Your Azure OpenAI resource endpoint, e.g. "https://my-resource.openai.azure.com".`、`API version`、
    `Azure REST API version, e.g. "2024-10-21". Leave as the default unless your deployment needs a specific version.`
- `API key`（edit 模式占位 `Replace key`，add 模式 `sk-…` / `sk-ant-…`）：
  - 已保存：`Leave blank to keep the existing key.`
  - 不需要鉴权：`Leave blank if your endpoint doesn't require auth. Stored in your OS keychain.`
  - 默认：`Stored in your OS keychain — never written to the database.`
  - Azure CLI：`Use an API key, the account signed in to Azure CLI, or no authentication.`，`Azure API key`，`Bearer token`，`None`。
- `Wire API`：`Chat Completions` / `Responses`；`Azure GPT-5 deployments use Responses; older ones use Chat Completions.`；
  `Most OpenAI-compatible gateways are Chat Completions; OpenAI's own GPT-5 series uses Responses.`。
- `Custom headers (JSON)`：`Headers must be valid JSON.` / `Every header value must be a string.`。
- 模型输入占位：`e.g. claude-sonnet-4-6`、`e.g. gpt-4o-mini`、`e.g. llama-3.1-70b-instruct`、`e.g. llama3.1:8b`、`e.g. phi-3.5-mini`、`e.g. gpt-4o-deployment`；
  提示 `Sync from the endpoint or add one by ID.`、`Add model by ID`、`Add model by tag`、`Add deployment`、`Add one by its Azure deployment name.`、
  `Use the deployment name from your Azure OpenAI resource.`。
- 模型编辑器（`Add model` / `Edit model`）：`Model ID`（`Model ID is required.`）、`Display name`、`Shown in picker`
  （`Shown next to models in the picker`）、`Wire model (optional)`（`Override the model ID sent to the provider.`）、
  `Max prompt tokens`、`Max output tokens`、`Reasoning effort (optional)`
  （`Select the effort levels this model accepts. Leave all unselected if it isn't a reasoning model.`）、
  `Supports image input`（`Send images that tools return, such as screenshots, to this model. Leave unselected if it only accepts text.`）、
  数值校验 `Enter a whole number greater than 0.`，`Save` / `Cancel` / `Remove`。
- 模型目录/过滤：`Browse catalog`、`Search models…`、`No models match the filter.`、`Couldn't load models.`、
  `Couldn't refresh the catalog. Showing the models loaded earlier.`、`Refresh catalog` / `Refreshing…`、`Added`、`Add model`。
- 提交态：`Saving provider. Please wait.`、`Couldn't save provider.`、`Save changes`、`Add provider`、`Cancel`；
  失败提示 `The connection was interrupted before the save was confirmed. Reconnect and check the provider list before trying again.`、
  `The save wasn't confirmed. Check the provider list before trying again.`、`Couldn't send the save request. Reconnect and try again.`、
  `Your entries are kept. Review the details and try again.`。
- 连接测试：`Test connection` / `Testing…`，状态标签 `Connected` / `Failed`，错误可 `Copy error`（失败时 `Could not copy error to clipboard.`），
  `Invalid API key for this provider`。
- Azure ML / Windows ML：`Browse Azure ML registry`、`Loading Azure ML models…`、`Couldn't reach the Azure ML registry.`、
  `No Azure ML models available for your system.`、`Downloading a model…`、`Loading…`、`Refresh`、`Filter Azure ML models…`、
  `Downloading…`、`Refresh model status`、`Restart models on app restart`、`Brings back the model(s) you were running before you quit.`、
  `No models yet. Use the Azure ML registry button above to download a model.`、
  `Models are added from the Azure ML registry browser on this provider's card after you save. To use your own OpenAI-compatible server, add a Custom provider instead.`、
  本地模型运行参数 `Parallel slots`、`Context size`、`Maximum % system memory to use`、`Tokens of prompt and reply held in memory. 0 uses the model's full trained window.`、
  `Local file`、`Running.`、`Stop`、`Start`、`Wait for the current action to finish`、`Not enough memory to start this model`、`· over memory limit`、
  `Stop the model before deleting it`、`Stop the model to edit these settings.`、`Copy base URL`、`Base URL copied`、`Settings`、`Error`。

### 1.4 原版协议命令（`useWebSocketTransport-B_zITPWP.js`）

| 命令 | 请求参数 | 响应/服务端事件 |
|---|---|---|
| `list_model_providers` | `{ type, request_id }` | 事件 `model_providers_list { providers }` |
| `upsert_model_provider` | `{ type, provider, secret, request_id }` | 事件 `model_provider_upserted { provider }` |
| `delete_model_provider` | `{ type, provider_id }` | 事件 `model_provider_deleted { provider_id }` |
| `test_model_provider` | `{ type, provider_id, request_id }` | 事件 `provider_test_result { request_id, provider_id, ok, status_code, error }` |
| `list_provider_models` | `{ type, provider_id }` | 事件 `provider_models_list { models }` |
| `list_provider_catalog` | `{ type, provider_id, strategy, request_id }` | 事件 `provider_catalog_result { request_id, provider_id, ok, models, error }` |
| `upsert_provider_model` | `{ type, model, request_id }` | 事件 `provider_model_upserted { model, request_id }` |
| `delete_provider_model` | `{ type, model_id }` | 事件 `provider_model_deleted { model_id }` |
| 本地模型（`browse_local_model_catalog`、`download_local_model`、`cancel_local_model_download`、`llama_runner_status` 等） | Windows ML / 本地运行时专用 | `llama_runner_status_result`、`local_model_download_progress` |
| 会话级选模 `set_session_model` | `{ session_id, model, provider_id, reasoning_effort, context_tier, auto_tier, ... }` | 会话事件（R08/R09 领域） |

可见原版**没有** `set_active_model` / `get_active_model` / `list_models` / `list_session_models` 这些命令：
chat 模型选择通过会话级 `set_session_model` + composer 模型选择器完成，`list_models` 类命令是本重建项目的简化接口。

`newSessionModelDefaultTelemetry-DNJPnsUu.js`：`settings.changed`
`{ setting_key: 'new_session_model_default.mode', value_state, source: 'sessions_settings' }` 与
`session.preferred_model_resolved { outcome }`；对应设置分区 `sessions-default-model`（`Default model for new sessions`）。
`modelCatalogFeatureFlags-Ck1MZblc.js`：监听 `featureFlagStore`，仅当 `winml_local_models` 实验状态变化时刷新模型目录。

## 2. 当前重建实现

- `shared/src/domain/llm.ts`：
  - `LLM_PROVIDER_KINDS = ['openai', 'anthropic']`；`LLM_PROVIDER_LABELS = { openai: 'OpenAI', anthropic: 'Anthropic' }`
    （T27 由 `OpenAI compatible` 改为 bundle 原文 `OpenAI`）；新增 `LLM_PROVIDER_DESCRIPTIONS`
    （`Hosted models over the Chat Completions API.` / `Hosted Claude models over the Messages API.`）。
  - `MODEL_PROVIDER_COMMANDS`：`list_model_providers`、`upsert_model_provider`、`delete_model_provider`、`test_model_provider`、
    `list_provider_models`、`list_models`、`list_session_models`、`list_provider_catalog`、`set_active_model`、`get_active_model`。
  - `MODEL_PROVIDER_EVENTS` 含 `model_provider_upserted`、`model_provider_deleted`、`model_providers_list`、`models_list`、
    `session_models_list`、`provider_models_list`、`provider_test_result`、`provider_catalog_result`、`active_model_changed`。
  - `MODEL_ID_SEPARATOR = '::'`、`encodeModelId` / `parseModelId`、`DEFAULT_PROVIDER_BASE_URLS`、`maskApiKey`、`parseModelListInput`、
    `NO_MODEL_PROVIDER_MESSAGE`、`LlmRequestError` 与 chat/tool/stream 消息类型。
- `backend/src/commands/providers.ts`：按 `MODEL_PROVIDER_COMMANDS` 注册，均带 `registry.has` 防重复；
  兼容原版请求形状：`upsert_model_provider` 接受嵌套 `provider` 对象与独立 `secret`（也接受扁平 `id/name/kind/baseUrl/apiKey/models/enabled`），
  `delete_model_provider` / `test_model_provider` / `list_provider_models` 接受 `provider_id` 或 `id`；
  带 `request_id` 时回发对应事件。
  - `list_model_providers` → `{ providers: ModelProviderSummary[] }`（`apiKey` 只返回 `hasApiKey` / `apiKeyMasked`）。
  - `upsert_model_provider` → `{ provider }`；省略 `apiKey` 保留旧 key，`clearApiKey: true` 清空。
  - `delete_model_provider` → `{ deleted: true, provider_id }`；若当前 active model 指向该 provider 则清为 Auto 并广播 `active_model_changed`。
  - `test_model_provider` → `{ provider_id, ok, status: 'ok'|'error', message, latency_ms, models? }`（真实 `GET /models`）。
  - `list_provider_models` → `{ provider_id, models, source: 'remote'|'saved', error? }`，可用 `kind`/`baseUrl`/`apiKey` 覆盖未保存表单。
  - `list_models` / `list_session_models` / `list_provider_catalog`：仅启用 provider 的 `providerId::model` 列表。
  - `set_active_model` / `get_active_model`：`kv['active_model']` 存 `providerId::model` 或空（Auto）。
- `backend/src/llm/client.ts`：OpenAI 兼容（`POST {baseUrl}/chat/completions`、`GET {baseUrl}/models`）与 Anthropic
  （`POST {baseUrl}/v1/messages`、`GET {baseUrl}/v1/models`，`x-api-key` + `anthropic-version: 2023-06-01`）的真实流式客户端，
  SSE 解析 + JSON 回退、tool calls、usage、abort、`LlmRequestError`。
- `backend/src/llm/storage.ts`：`records(collection='model_providers')` JSON 文档，`kv['active_model']`；
  `resolveProviderForModel` / `resolveActiveModelTarget`（空 id 解析 active/Auto，Auto 取首个启用 provider 的首个模型）。
- `frontend/src/features/modelProviders/index.tsx`：`ModelProvidersSettings` / `ModelProvidersSettingsPanel`，
  两个 `SettingsSection`（`model-providers-providers` / `model-providers-models`）：
  列表、增改（`Display name`、kind `OpenAI`/`Anthropic` + 描述、`Base URL`、密码 `API key`、`Models` 文本域）、
  `Refresh catalog`、`Add provider` / `Save changes` / `Cancel`、`Test connection`（`Testing…` / `Connected` / `Failed`）、
  enable 开关、`Delete` → 行内 `Cancel` / `Remove` 二次确认、Active model 选择（`Auto` 或 `providerId::model`）。
  原版字符串已逐字对齐（见 §3），并在 `frontend/src/i18n/catalog.ts` 的 `modelProviders` 分组同步（36 条，
  除 `NO_MODEL_PROVIDER_MESSAGE` 外全部命中 bundle）。

## 3. T27 修正记录

| 文件 | 修改 |
|---|---|
| `shared/src/domain/llm.ts` | `LLM_PROVIDER_LABELS.openai`: `OpenAI compatible` → `OpenAI`；新增 `LLM_PROVIDER_DESCRIPTIONS`（bundle 原文） |
| `frontend/src/features/modelProviders/index.tsx` | 文案逐字对齐：`Loading model providers`、`Access models from other providers…`、`Display name`、Base URL 两条 hint、`Refresh catalog`/`Refreshing…`、`Sync from the endpoint or add one by ID.`、`Saving provider. Please wait.`、`Save changes`、`Add provider`、`Model provider added.`、`Testing…`、`Connected`/`Failed`、`No models configured`、`None`、`e.g. claude-sonnet-4-6`/`e.g. gpt-4o-mini`、`Enter a display name.`/`Enter a base URL.`/`Enter a valid URL starting with http:// or https://.`；删除 `window.confirm` 改用行内 `Cancel`/`Remove` 确认；表单选择器 aria-label 改为 `Add model provider`；`Auto` 选项不再带自创 `(first available model)`；加载态改为居中 spinner + `role="status"` |
| `frontend/src/i18n/catalog.ts` | `modelProviders` 31 → 36 条，值同步为 bundle 原文（新增 `connected`、`failed`、`remove`、`openaiDescription`、`anthropicDescription`） |
| `frontend/src/features/modelProviders/README.md`、`docs/subsystems/41-llm-providers.md`、`docs/research/41-llm-providers.md` | 同步能力、文案与差异记录 |

## 4. 与原版的差距（未重建项）

1. **Provider kinds**：仅 `openai` / `anthropic`（后端 `client.ts` 也只实现这两种协议）。原版 9 种（含 Azure OpenAI、
   Microsoft Foundry、Ollama、Foundry Local、Windows ML、GitHub Copilot、Custom endpoint）及各自表单字段
   （`apiVersion`、`wireApi`、`authKind`、`headersJson`、Azure CLI 鉴权、deployment 名等）未实现。
   为此 `LLM_PROVIDER_KINDS` 保持 2 种，避免前端展示无法保存/调用的 kind。
2. **Provider/model 数据模型**：原版每个 model 是独立记录（`upsert_provider_model` / `delete_provider_model`），
   带 `displayName`、`wireModel`、`maxPromptTokens`、`maxOutputTokens`、`reasoningEffort`、`supportsImageInput`、
   `shownInPicker` 等元数据与模型编辑对话框；本重建将模型简化为 provider 记录中的 `models: string[]`。
3. **Key 存储**：原版文案声明 OS keychain；本重建存 `records(collection='model_providers')` 的 JSON（SQLite），
   因此 API key 提示保留真实的本地 SQLite 说明，没有照抄 keychain 文案（避免界面撒谎）。
4. **命令面**：`list_models`、`list_session_models`、`set_active_model`、`get_active_model` 是重建项目为 chat/composer
   提供的简化命令；原版用会话级 `set_session_model` + `list_provider_catalog`。`resolve_provider` 等本地模型命令未实现。
5. **界面**：原版 provider 卡片（`hn`）的完整结构、模型子区（`gn`）、目录浏览/过滤（`Browse catalog`、`Search models…`）、
   连接测试状态汇总 aria 文本、Windows ML/Azure ML 下载与运行控制、`model-provider-icons` 资源图标组件未重建；
   当前 UI 保留简洁卡片布局，Active model 选择放在 Models 分区（原版在 composer 模型选择器）。
6. **测试事件**：`test_model_provider` 响应新增了 `status`/`message`/`latency_ms` 字段，原版事件形状是 `status_code`/`error`；
   `request_id` 回发事件时保留本实现字段（向后兼容的扩展）。

## 5. 验证

- `npx tsc --noEmit -p shared/tsconfig.json && npx tsc --noEmit -p backend/tsconfig.json && npx tsc --noEmit -p frontend/tsconfig.json`：通过（T27 运行结果见交付说明）。
- `npx vitest run backend/test/llm-client.test.ts tests/llm-stream.test.ts`：通过（OpenAI/Anthropic SSE/JSON、工具调用、
  abort、错误消息、`/v1` base URL、模型列表、fake server 集成）。
- `npx tsx backend/test/providers-smoke.ts`：5/5 组通过（provider 存储、mask、active model、远端模型列表、连接测试）。
