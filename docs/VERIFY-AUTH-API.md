# VERIFY-AUTH-API — GitHub 登录 / API Key / PR·Issue 拉取真实链路验证

- 验证成员：clean-03
- 验证时间：2026-12-29 21:24–21:27（本机时间）
- 验证对象：真实后端 `backend/src/index.ts`（tsx 启动，随机端口 `PORT=0`，临时 SQLite `DB_PATH`），通过 WebSocket 平铺协议逐条调用命令。
- 假服务：验证脚本内置的本地 HTTP 假 GitHub（`/user`、`/user/emails`、`/user/repos`、`/repos/...`、`/issues`、`/search/issues`、`/login/device/code`、`/login/oauth/access_token`、`/notifications`）与假 OpenAI 兼容 LLM（`GET /v1/models`、`POST /v1/chat/completions` SSE/JSON，强制 `Authorization: Bearer <apiKey>`，错误 key 返回 401）。
- 后端环境变量：`GITHUB_API_BASE_URL=<假 GitHub>`、`GITHUB_WEB_BASE_URL=<假 GitHub>`、`GITHUB_OAUTH_CLIENT_ID=fake-client-id`（G 组另起一个不配置 client id 的实例）。
- 验证脚本为 `/tmp/verify-auth-api.mjs`（Windows：`C:\Users\31702\AppData\Local\Temp\verify-auth-api.mjs`），**不属于产物**，未提交进仓库。

## 结论

**最终一轮：36 项全部通过，0 失败**（`SUMMARY: 36 passed, 0 failed, 36 total`）。

验证过程中发现并已修复 2 个缺陷（详见「缺陷与修复」），均由对应负责人（feat-02、feat-07，后者经指挥官特批修改 core.ts）修复后复测通过。

## 验证项明细

### A. 首次启动空态（无假数据）
| ID | 检查 | 结果 |
|---|---|---|
| A1 | 空 DB `list_accounts` 返回 `accounts: []`（无 octocat 种子） | PASS |
| A2 | 未登录 `list_repositories` 返回明确 `Sign in to GitHub to continue`（code=github_unauthorized），无假仓库 | PASS |
| A3 | 未登录 `list_pull_requests` 同上报错，无假 PR | PASS |
| A4 | 未登录 `list_issues` 同上报错，无假 Issue | PASS |

### B. PAT 登录 + 真实 GitHub 数据
| ID | 检查 | 结果 |
|---|---|---|
| B1 | `account_sign_in({host:'github.com', token:'<PAT>'})` 经假 GitHub `GET /user` 校验成功，返回 login=testuser 的账户 | PASS |
| B2 | `account_sign_in` 响应不包含 PAT 明文 | PASS |
| B3 | 返回账户 `hasToken:true` 且无 `token` 字段 | PASS |
| B4 | `list_accounts` 列出该账户（1 个） | PASS |
| B5 | `list_accounts` 响应不含 token 明文 | PASS |
| B6 | `list_repositories` 走 `GET /user/repos` 返回假仓库 demo-repo、second-repo（2 个） | PASS |
| B7 | `get_repository({owner,repo})` 返回 testuser/demo-repo | PASS |
| B8 | `list_pull_requests` 返回假 PR「Add widget feature」（repoFullName=testuser/demo-repo，走 `/issues?filter=all&state=open…`） | PASS |
| B9 | `list_issues` 返回假 Issue「Bug: widget crashes」（走 `/search/issues?q=is:issue state:open…`） | PASS |
| B10 | 无效 PAT（假 GitHub 401）返回明确错误：`GitHub rejected the token (401 Unauthorized)…`（code=github_unauthorized） | PASS |
| B11 | 失败登录不新增账户 | PASS |

### D. Device flow
| ID | 检查 | 结果 |
|---|---|---|
| D1 | `account_start_login({host:'github.com'})` 调假 GitHub `POST /login/device/code`，返回 deviceCode/userCode/verificationUri | PASS |
| D2 | `account_poll_login` 首次轮询返回 `pending`（`authorization_pending`） | PASS |
| D3 | 间隔轮询后返回 `authorized` + account（后端按 interval 限频，测试按 1.1s 轮询，最多 10 次） | PASS |
| D4 | authorized 响应不泄露 device access token 明文 | PASS |
| D5 | 设备流账户出现在 `list_accounts`（hasToken=true） | PASS |

### E. LLM Provider / API Key
| ID | 检查 | 结果 |
|---|---|---|
| E1 | 新库 `list_model_providers` 返回 `providers: []`（无假 copilot provider） | PASS |
| E2 | `upsert_model_provider({name, kind:'openai', baseUrl:'<假 LLM>/v1', apiKey})` 保存成功并返回 id | PASS |
| E3 | upsert 响应把 apiKey 打码（`apiKeyMasked: "sk-••••rify"`），无明文 | PASS |
| E4 | `list_model_providers` 显示 `hasApiKey:true`，无明文 key | PASS |
| E5 | `list_provider_models({id})` 调假 LLM `GET /v1/models` 返回 `['gpt-fake-1','gpt-fake-2']`（source=remote） | PASS |
| E6 | `test_model_provider({id})` 返回 `ok:true, status:'ok', message:'Connection succeeded. 2 models available.'` | PASS |
| E7 | 未保存 models 时 `list_models` 返回空数组（不再返回假内置模型目录） | PASS |
| E7b | 以同一 id 再次 `upsert_model_provider` 带 `models` 时合并 models 且保留原 apiKey（hasApiKey:true） | PASS |
| E8a | `list_models` 返回 `{ id: '<providerId>::gpt-fake-1', model, providerId, providerName, displayName }` | PASS |
| E8 | `list_session_models` 同样汇总 provider 模型 | PASS |
| E9 | 错误 apiKey 的 provider 调 `test_model_provider` 返回 `ok:false, status:'error'`，不误报成功 | PASS |

说明：`list_models` / `list_session_models` 只汇总 provider 记录里已保存的 `models`（按 RUNTIME-SPEC §3 的 `{ id: 'providerId::model', … }` 契约）。`list_provider_models` 只返回远端列表不自动落库，前端需在保存 provider 时把选中的模型写入 `models`（feat-07 的 `ModelProvidersSettings` 已按此实现，见下）。

### F. 未配置 provider 发消息
| ID | 检查 | 结果 |
|---|---|---|
| F1 | 删除全部 provider 后在会话 `send_message` 返回明确错误 `No model provider configured. Add an API key in Settings → Model providers.`（code=no_model_provider），无假回复 | PASS |

（配置 key 后的流式聊天/工具调用完整链路由 clean-04 的 `docs/VERIFY-CHAT-WORKSPACE.md` 覆盖。）

### G. Device flow 未配置 client id / 设置项
（第二个后端实例，`GITHUB_OAUTH_CLIENT_ID=''` 且设置里未填 client id）
| ID | 检查 | 结果 |
|---|---|---|
| G1 | `account_start_login` 返回可读错误 `GitHub OAuth device flow is not configured. Set the github.oauthClientId setting or GITHUB_OAUTH_CLIENT_ID, or sign in with a personal access token instead.`（code=github_oauth_not_configured） | PASS |
| G2 | `update_setting({key:'github.oauthClientId', value:'fake-client-id'})` 持久化成功（revision=1） | PASS |
| G3 | 设置 client id 后 `account_start_login` 正常返回假设备码 | PASS |
| G4 | `update_setting({key:'general.apiKey', …})` 被拒绝（code=sensitive_setting_key），密钥不进 settings | PASS |

## 前端 UI 接线核查（静态）
- `frontend/src/features/modelProviders/index.tsx` 导出 `ModelProvidersSettings` / `ModelProvidersSettingsPanel`；调用 `list_model_providers`、`list_models`、`get_active_model`、`list_provider_models`、`upsert_model_provider`、`test_model_provider`、`delete_model_provider`、`set_active_model`；API key 输入框 `type="password"`（第 395 行）。
- `frontend/src/pages/SettingsPage.tsx` → `ModelProvidersSettingsView`（`features/settings/views/OtherSettingsViews.tsx`）直接渲染 `<ModelProvidersSettings />`，已静态 import（非动态失败路径）。
- GitHub 登录 UI：`features/auth/SignIn.tsx`（Personal access token / browser sign-in）、`AccountSettingsSection.tsx`、`features/settings/views/GitHubSettingsView.tsx`（`account_sign_in`、PAT 输入、保存 `github.oauthClientId`）。
- 浏览器端交互（设置弹窗、填 key、登录流程）由 clean-05 的 `docs/VERIFY-UI.md` 做无头 Edge 实测覆盖；本验证未重复启动浏览器。

## 缺陷与修复

| # | 现象 | 根因 | 负责人 | 状态 |
|---|---|---|---|---|
| 1 | 假 GitHub 端到端测试中 `list_repositories`/`list_pull_requests`/`list_issues` 绕过假服务打到真实 `api.github.com`（401 Bad credentials） | `backend/src/github/client.ts` 的 `getGithubClient().request()` 固定用 `buildGithubApiUrl`（dotcom → https://api.github.com），不读 `GITHUB_API_BASE_URL`（仅 `auth.ts` 自己实现了覆盖） | feat-02 | **已修复**：client.ts 增加 `resolveApiBaseOverride`/`buildRequestUrl`，dotcom 主机且 `GITHUB_API_BASE_URL` 非空时替换基址（GHEC/GHES 不变）；复测 B6/B7/B8/B9 通过（看板 #705/#706） |
| 2 | `list_model_providers` 返回假 `copilot` provider；`upsert_model_provider` 报 `id must be a non-empty string`；`list_models`/`list_provider_models` 返回假模型目录（gpt-5.6-sol / llama3.3-70b）；新 provider 命令完全不生效 | `backend/src/commands/core.ts`（redo-30 遗留，无 feat 归属）仍 `registry.register` 了 10 个旧 provider/模型命令并内置假目录；core.ts 字母序早于 providers.ts，`registry.has` 守卫使 providers.ts 全部跳过 | feat-07（指挥官特批修改 core.ts） | **已修复**：core.ts 删除旧 provider/模型命令与假目录（21:23 落盘）；复测 E1–E9 全部通过（看板 #709/#710/#712） |

验证过程中的中间观察（非缺陷，已确认）：
- 旧 `pulls_list` 在 feat-04 落盘前曾返回内联假 PR 列表；feat-04 新实现落盘后 B8 通过且未登录时为 `github_unauthorized`。
- `account_poll_login` 按 device flow interval 限频（两次立即调用第二次可能仍为 `pending`），属预期行为。
- 验证初期 `backend/src/commands/spaces.ts` 曾因中间态缺 `DEFAULT_SPACE_ID` 导出加载失败（clean-04 已报 feat-22），不影响本组命令。

## 复现方式
1. 临时脚本路径：`C:\Users\31702\AppData\Local\Temp\verify-auth-api.mjs`（可用 `node <path> --json out.json` 输出结果 JSON）。脚本自起假 GitHub/假 LLM、临时 DB 与真实后端（tsx），运行后自动清理进程。
2. 也可对照 feat-30 的 `scripts/dev-fakes.mjs`（假 GitHub/假 LLM 服务）与 `scripts/verify-backend.mjs`（及 feat-30 的 `docs/VERIFICATION.md`，如已生成）。
3. 关键环境变量：`GITHUB_API_BASE_URL`（client.ts，dotcom override）、`GITHUB_WEB_BASE_URL`（auth.ts，device flow web 端）、`GITHUB_OAUTH_CLIENT_ID`（或用 `github.oauthClientId` 设置项）、`WS_TOKEN`、`DB_PATH`、`PORT`。
