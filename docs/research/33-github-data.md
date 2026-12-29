# R33 调研：GitHub 数据层与 API 客户端

来源：`github-app-no-soure/files/github-exe-extracted/assets/` 下以下 chunk（只读，作为数据）。

| 源 chunk | 原符号（压缩名） | 行为 | 还原位置 |
|---|---|---|---|
| `github-host-Dr8XXotU.js` | `t`（provider 能力表）、`n`（provider 名）、`i`（isDotCom/isKind/isGitHubCloud/isGitHub/isEnterpriseCloud/isEnterpriseServer/isMicrosoft/isGoogle/canOwnCopilotProvider/supportsIssueActions/supportsGenericAuthRecovery/supportsProviderSignIn）、`R`（github.com/ghe.com 判断）、`W`（clone URL）、`K`（头像 URL）、`G`（从 URL 取 host） | 账户 provider 能力、GitHub 主机判定与 URL 拼装 | `shared/src/domain/github.ts`：`AUTH_PROVIDER_CAPABILITIES`、`AUTH_PROVIDER_NAMES`、`isDotComAccount`、`isGithubCloudAccount`、`isEnterpriseCloudAccount`、`isEnterpriseServerAccount`、`isGithubOwnedHostname`、`buildCloneUrl`、`buildAvatarUrl`、`hostFromUrl` |
| `githubWebUrl-CGszFyI5.js` | `t(path, host='github.com')` → ``https://${host}${path}``（补前导 `/`） | Web URL 拼装 | `buildWebUrl` |
| `enterprise-validate-url-BXMm3pvi.js` | `InvalidURLError` / `InvalidProtocolError`、`n`（通用校验，cloud/server 两套逐字错误文案）、`i`（GHEC 校验：`.ghe.com`、无端口、无 `_`、DNS label）、`s`（isDotComUrl） | 企业主机地址校验，错误文案逐字保留 | `InvalidEnterpriseUrlError`、`UnsupportedProtocolError`、`validateEnterpriseUrl`、`validateEnterpriseCloudUrl`、`isGithubDotComUrl` |
| `useRepositoryOwner-Czb6Vs_O.js` | 组件状态：按 `accountId` 请求 `list_account_orgs`，维护 `selectedOwner` | 仓库 owner 候选（org 列表）拉取；仅前端 hook，本域不重复实现 | 记录于子系统文档的调用约定 |
| `useRepositoryDisplayNames-D-FGPYPK.js` | `i()` 读取 `repositories` 映射、`o(id, fallback)` 取显示名 | 仓库显示名 = `repositories.get(id) ?? fallback ?? ''` | `repositoryDisplayName`、`repositoryFullNameFromRecord` |
| `useProxiedImageSrc-CZHddhH8.js` | 私有附件域名 `private-user-images.githubusercontent.com` 重写为 `https://github.com/user-attachments/assets/<uuid>`；图片代理判定（`avatars.*`、`.githubusercontent.com`、`/user-attachments/`、`/storage/` + media 域名等） | 附件/头像 URL 规范化与代理判定；代理属前端/媒体域（R25），本域只收敛纯 URL 规则 | `normalizeUserAttachmentUrl` |
| `repositoryDataCache-C3sKP0nt.js` | 持久化仓库代码缓存：60s TTL（`6e4`）、32 条上限、2MB 容量按最近使用淘汰；`kind` 为 `code/directory/metadata/branches` | TTL 缓存与仓库数据形态（目录条目、文件预览、仓库元数据、分支列表） | 后端 `createGithubClient` 的 60s TTL 缓存；`Repository`/`RepositoryFile`/`Commit` 类型 |
| `repositoryAvailabilityOptions-eJmMYqSw.js` | 账号显示行（`name||login` + 次要标签 `host/login`）、仓库可用执行环境选项（`This device` / `Clone locally.`）、`requiresExplicitAccount` / `showRepositoryAccountSection` 等派生 | 账号/主机的展示与选择派生；属账号与工作区域，本域仅提供 `isGithubOwnedHostname` 等基础判定 | 不直接迁移（R07/R11 使用本域工具） |
| `resourceCommandActions-VHSAx17P.js` | 资源菜单（`session` / `quickChat` / `openInMyWork` / `openOnGitHub` / `copyLink`）、issue/PR 链接校验：`https://<host>/<owner>/<repo>/(pull|issues)/<n>`，host 必须匹配已登录 GitHub 账户 | 资源链接校验与 `owner/repo` 解析规则；UI 菜单属 R14/R15 | `parseOwnerRepo`、`buildWebUrl` |
| `resourceSubscriptionExposure-{B0KgIAot,DQoT23my}.js` | 5 分钟窗口聚合订阅曝光计数并发送 `resource.subscription_exposure` 遥测 | 遥测，属 R28 | 不迁移 |

## 关键事实

- 主机分类：`github.com`（含 `www.github.com`、`api.github.com`）为 dotcom；`ghe.com` 或以 `.ghe.com` 结尾为 GitHub Enterprise Cloud（GHEC，数据驻留）；其余为 GitHub Enterprise Server（GHES）。
- API 端点约定（由主机分类推导，非 bundle 内显式字符串）：
  - REST：dotcom → `https://api.github.com`；GHEC → `https://api.<host>`；GHES → `https://<host>/api/v3`
  - GraphQL：dotcom → `https://api.github.com/graphql`；GHEC → `https://api.<host>/graphql`；GHES → `https://<host>/api/graphql`
- 原始 `validateEnterpriseUrl` 会先去掉首尾空白，缺协议时补 `https://`，随后依次校验：空地址、URL 合法性、禁止 userinfo、仅 HTTPS、hostname 必须含 `.` 或 `:`；GHEC 额外要求 `.ghe.com` 后缀、无端口、无 `_`、每段为合法 DNS label。错误类型名保留原版 `InvalidURLError` / `InvalidProtocolError`。
- 附件重写规则来自 `useProxiedImageSrc` 的 `A` 函数：仅处理 `https:` 且 host 为 `private-user-images.githubusercontent.com`，从文件名中取 UUID 重写到 `github.com/user-attachments/assets/<uuid>`。
- 仓库缓存 TTL 为 60 秒（`repositoryDataCache` 中的 `y = 6e4`），本域后端客户端沿用该默认值。

## 与其它领域的约定

- 记录集合：`repositories`、`issues`、`pull_requests`（与 R16 / R15 / R14 约定一致），另可读取 `commits`、`users`。
- 字段兼容 camelCase 与 snake_case（`full_name`、`default_branch`、`html_url` 等），仓库记录内可内嵌 `files`（数组或 path→内容映射）与 `commits`。
- 仓库记录读取为空时回退到确定性演示数据：`octocat/hello-world`、`octocat/Spoon-Knife`、`1Titan/1t-code`（与 R16 种子一致），9 条 Issue、6 条 PR、4 个用户。
