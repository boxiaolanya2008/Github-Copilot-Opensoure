# 49 — 设置页 GitHub OAuth 登录区域（R3-02）

记录设置 → GitHub 标签页中 OAuth 区域的行为与安全约束，对应截图 #6（输入框直接显示硬编码的 Client ID）的修复。

相关文档：`docs/subsystems/07-auth.md`、`docs/subsystems/06-settings.md`（由对应领域维护）、`docs/research/43-cloud-auth.md` 与 `docs/research/45-auth-pages.md`。

## 1. 问题与根因

- 旧 `GitHubSettingsView.tsx` 把设置项 `github.oauthClientId` 的值直接作为受控输入框内容（`useSetting` → `draft` 初始值），并把 `github.oauthClientSecret` 回填到密码框。
- 一旦默认值/历史保存值里带有应用自己的 Client ID（截图 #6 的硬编码值），设置页就会把该值明文展示给用户，且旧占位符也暗示用户填写。
- 旧实现对 Client secret 调用 `update_setting`，但共享层 `isSensitiveSettingKey` 把含 `secret` 的键一律拒绝，导致自定义 secret 实际无法保存（表单总会报错）。

## 2. 修复后的设置 UI 行为

文件：`frontend/src/features/settings/views/GitHubSettingsView.tsx`、`shared/src/domain/settings.ts`。

### 2.1 只读状态区（`data-subsetting-id="oauth-status"`）

- 进入视图时调用后端命令 `github_oauth_config`（返回 `{ configured, clientIdConfigured, clientSecretConfigured, source }`，不含任何凭据值）。
- 状态文案：
  - `configured === true` 且 `source === 'env'`：`Configured by the app`（OAuth 已由应用配置）。
  - `configured === true` 且 `source === 'settings'`：`Configured in settings`（当前生效的是设备上的自定义覆盖）。
  - 否则：`Not configured`。
  - 命令不可用/失败：`Status unavailable`，并提示无法从后端读取配置。
  - 请求中：`Checking…`。
- 副文案只展示布尔状态：`Client ID: configured / not set · Client secret: configured / not set`。
- 提供 `Refresh` 按钮重新调用 `github_oauth_config`（保存/清除自定义覆盖后也会自动刷新）。
- 视图不读取、不渲染、不回填任何 Client ID 或 Client secret 的实际值。

### 2.2 旧保存值提示

- 当设置中仍存在非空的 `github.oauthClientId`（历史版本保存的值）时：
  - 若当前 `source === 'env'` 且 Client ID 已由环境配置（即应用配置优先于设置值，旧保存值已不生效）：显示提示“该保存值已被应用配置取代且不再使用”，并提供 `Clear saved value` 按钮，通过 `update_setting` 写入空串清除；提示文案不包含该值本身。
  - 其他情况（应用未配置或当前生效的正是该设置值）：仅提示“设置中保存了自定义 Client ID 覆盖”，引导用户展开下方的自定义覆盖区查看或清除，不显示值，也不自动删除。
- 清除成功后刷新 `github_oauth_config` 状态。

### 2.3 可选自定义覆盖区（`data-subsetting-id="oauth-custom-override"`）

- 标题为可折叠按钮 `Use a custom GitHub OAuth App`，默认折叠（`aria-expanded` 反映展开状态）。
- 展开后包含两个**始终从空输入开始**的输入框：
  - `Custom OAuth client ID`：普通文本，占位符 `Your GitHub OAuth App client ID`（不包含任何真实 ID）。
  - `Custom OAuth client secret`：`type="password"`、`autoComplete="off"`、`spellCheck={false}`，占位符 `Enter a client secret`，只在用户主动输入时使用，不回填已保存值。
- `Save override` 仅在至少输入一项后可用，只保存用户本次输入的非空字段到设置（`github.oauthClientId` / `github.oauthClientSecret`），保存后清空输入框并刷新状态。
- 当设置中已有覆盖值（Client ID 或 secret 任一非空）时显示 `Clear override`，把两个设置键都写回空串，恢复使用应用配置，并刷新状态。

## 3. 配置优先级与后端契约

- 后端 `github_oauth_config` 只返回状态位与来源（`env` | `settings` | `null`），从不返回 Client ID / Client secret 字符串。
- 解析顺序（由后端 `oauthConfig.ts` 实现）：环境变量 `GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET` 优先于设置中的自定义覆盖。
- 应用自身的 OAuth Client ID / Client secret 只能通过应用配置/环境变量下发；源码、默认值、占位符、设置元数据与文档中均不写入真实值。

## 4. 安全约束

- 界面不预填、不回显已保存的 Client ID 或 Client secret；旧值提示不暴露值内容。
- Client secret 输入固定为 password 类型，且只在用户主动展开自定义覆盖并输入时才会写入。
- `shared/src/domain/settings.ts` 中 `isSensitiveSettingKey` 对 `github.oauthClientSecret` 做唯一白名单例外（其余含 `secret`/`token`/`password`/`apiKey`/`credential`/`authorization` 的键仍一律拒绝）。这是为满足后端 OAuth 覆盖契约（`backend/src/github/auth.ts` 从 `settings:values` 读取 `github.oauthClientSecret`）所必需；界面从不显示该值，设置快照也不在 UI 中渲染它。
- 没有真实 Client ID/Secret 出现在仓库源码、默认设置、占位符或文档中；测试与验证只使用占位符/fake 值。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`
- `npx tsc --noEmit -p shared/tsconfig.json`
