# Subsystem 100 — Provider custom headers（R18-02）

模型供应商支持自定义 HTTP 请求头。调研见 [../research/100-provider-headers.md](../research/100-provider-headers.md)，
基础供应商子系统见 [41-llm-providers.md](41-llm-providers.md)。

## Files

| Path | Role |
|---|---|
| `shared/src/domain/llm.ts` | `ProviderHeaders`、`CustomHeaderEntry`、解析/校验/合并 helpers；`ModelProviderRecord`/`Summary`/`UpsertModelProviderInput` 增加 `headers` |
| `backend/src/llm/storage.ts` | 读写时保留过滤 headers；summary 返回 `headers` |
| `backend/src/commands/providers.ts` | upsert 解析并校验 headers；list_provider_models 携带 headers 拉取模型 |
| `backend/src/llm/client.ts` | `buildHeaders` / `buildModelListHeaders` 合并 provider.headers |
| `backend/src/engine/llmClient.ts` | 引擎 OpenAI 兼容与 Anthropic 请求头合并 provider.headers；`LlmProviderRecord.headers` |
| `frontend/src/features/modelProviders/index.tsx` | Add/Edit 表单 `Custom headers` 区域（name/value 行，Add header / Remove，编辑回显） |
| `tests/round18-provider-headers.test.ts` | 解析校验、持久化、请求头合并、源码契约 |

## Contracts

- 输入形状：`headers?: Record<string,string> | Array<{name,value}> | string(JSON)`，命令同时接受 `customHeaders` / `custom_headers` 别名；
  `headers: null` 清空。
- 校验：头名 HTTP token；值非空且不含 CR/LF/NUL；禁止传输头与内置必需头；大小写不敏感去重，后者覆盖前者。
- 合并：内置必需头优先（`content-type`、`authorization`、`x-api-key`、`anthropic-version`、`accept`），自定义头只能追加新名称。
- 生效范围：chat 请求（OpenAI 兼容 / Anthropic，client 与 engine 两套）、模型目录 GET `/models`、连接测试。
- 保存后 provider 事件触发前端刷新，下一次请求与 Refresh catalog 立即带上新头。

## Acceptance

- `npx vitest run tests/round18-provider-headers.test.ts tests/r9a-model-providers.test.ts` 通过。
- `npm run typecheck -w shared && npm run typecheck -w backend`、`npx tsc --noEmit -p frontend/tsconfig.json` 通过。
