# 100 — Provider custom headers（调研）

> 来源：`github-app-no-soure/` 未随仓库提供，本轮无法直接核对 bundle 文案；沿用 [41-llm-providers.md](41-llm-providers.md)
> 中已记录的 `Custom headers (JSON)` 入口作为设计依据，用户需求（图 46）要求可逐行编辑 name/value。

## 原版线索

- `41-llm-providers.md` §1.3 记录每个 provider 表单有 `Custom headers (JSON)` 字段，校验文案
  `Headers must be valid JSON.` / `Every header value must be a string.`，保存在 provider 记录内随每次请求发送。
- 原版为 JSON 文本框；本轮按用户要求改为可增删的 name/value 行编辑器，语义等价（同一 `Record<string,string>`）。

## 实现位置

- `shared/src/domain/llm.ts`：`ProviderHeaders`、`CustomHeaderEntry`、`parseCustomHeadersInput`、`normalizeProviderHeaders`、
  `mergeRequestHeaders`、`customHeaderEntriesOf`，`BLOCKED_CUSTOM_HEADER_NAMES` / `RESERVED_CUSTOM_HEADER_NAMES`。
- `backend/src/llm/storage.ts`：记录读写保留/过滤 `headers`，summary 返回 `headers`。
- `backend/src/commands/providers.ts`：`upsert_model_provider` 接受 `headers` / `customHeaders` / `custom_headers`（对象、数组、JSON 字符串），
  非法输入返回 `bad_request`；`list_provider_models` 合并请求头。
- `backend/src/llm/client.ts`、`backend/src/engine/llmClient.ts`：所有抓取请求（chat、models、Anthropic）合并 provider 头。
- `frontend/src/features/modelProviders/index.tsx`：表单 `Custom headers` 区域。

## 合并与安全规则

- 内置必需头（`content-type`、`authorization`、`x-api-key`、`anthropic-version`、`accept`）永远优先，自定义头不可覆盖同名项。
- 禁止设置传输/报文边界头：`host`、`content-length`、`connection`、`transfer-encoding`、`upgrade`、
  `keep-alive`、`te`、`trailer`、`proxy-authorization`、`proxy-connection`、`expect`。
- 头名需满足 HTTP token 语法，值不得含 CR/LF/NUL，值不能为空；保存路径报错，读取路径静默丢弃非法项。
- 头名大小写不敏感去重，后写入项覆盖先前同项（保留最后写入的大小写）。
