# 33 GitHub 数据层与 API 客户端

负责人：redo-33（R33）/ feat-02（真实 REST 客户端）。共享契约在 `shared/src/domain/github.ts`，后端客户端在 `backend/src/github/**`。本模块不注册 RPC 命令；命令模块（accounts / repositories / pullRequests / workItems 等）直接调用导出。演示数据 `demo-data.ts` 已删除，**不存在任何假数据回退**。

## 1. 共享域 `shared/src/domain/github.ts`

### 主机与 provider

| 导出 | 说明 |
|---|---|
| `AUTH_PROVIDER_CAPABILITIES` / `AUTH_PROVIDER_NAMES` | 原版四种 provider（github / github_enterprise_server / microsoft / google）能力表与显示名 |
| `isGithubAccount`、`isDotComAccount`、`isGithubCloudAccount`、`isEnterpriseCloudAccount`、`isEnterpriseServerAccount` | 账户 provider / 主机分类判断 |
| `canOwnCopilotProvider`、`supportsIssueActions`、`supportsGenericAuthRecovery`、`supportsProviderSignIn` | provider 能力查询 |
| `GithubHost { edition: 'dotcom' \| 'ghec' \| 'ghes'; host: string }` | 主机配置结构 |
| `resolveGithubHost(input)` | 主机名或配置 → 规范化 `GithubHost` |
| `normalizeGithubHost(host)` | 小写、去协议前缀与尾部斜杠，空值回退 `github.com` |
| `isGithubOwnedHostname(hostname)` | `github.com` / `ghe.com` / `*.ghe.com` |
| `DOTCOM_HOST`、`GITHUB_API_ACCEPT`、`GITHUB_API_VERSION`、`GITHUB_SIGN_IN_REQUIRED_MESSAGE` | 常量：`github.com`、`application/vnd.github+json`、`2022-11-28`、`Sign in to GitHub to continue` |

### URL 构造

| 导出 | 示例 |
|---|---|
| `githubApiBaseUrl(host?)` | dotcom `https://api.github.com`；GHEC `https://api.<host>`；GHES `https://<host>/api/v3` |
| `buildApiUrl(path, host?)` | `buildApiUrl('/user')` → `https://api.github.com/user`；GHES → `https://<host>/api/v3/user` |
| `buildGithubApiUrl(path, query?, host?)` | 在 `buildApiUrl` 上追加查询参数（`null`/`undefined` 跳过，数组展开为重复键；`path` 为绝对 URL 时原样保留并追加查询） |
| `buildWebUrl(path, host?)` | `buildWebUrl('/octocat/hello-world')` → `https://github.com/octocat/hello-world` |
| `buildGraphqlUrl(host?)` | dotcom `https://api.github.com/graphql`；GHEC `https://api.<host>/graphql`；GHES `https://<host>/api/graphql` |
| `buildCloneUrl(owner, repo, host?)` | `https://github.com/owner/repo.git` |
| `buildAvatarUrl(login, host?, size?)` | `https://github.com/octocat.png?size=32` |
| `buildRepoWebUrl(owner, repo, host?, suffix?)` | 仓库主页 URL |
| `parseOwnerRepo(input)` | 支持 `owner/repo`、`owner/repo.git`、`https://host/owner/repo`、`git@host:owner/repo.git`，返回 `{ owner, repo, fullName, host? } \| null` |
| `parseRepositoryRef(value)` | 同上，非法时抛错，返回 `{ owner, repo }` |
| `canonicalRepositoryKey(host?, fullName)` | `host:fullname` 小写键 |
| `hostFromUrl(url)` | `new URL(url).host` |
| `isGithubDotComUrl(value)` | 判定 URL 是否指向 github.com（含 www/api） |
| `normalizeUserAttachmentUrl(url)` | 私有附件 URL 重写到 `github.com/user-attachments/assets/<uuid>` |

### 错误码与错误类型

`GithubErrorCode`：

| 错误码 | 触发条件 | 默认文案 |
|---|---|---|
| `github_unauthorized` | 无 active token；HTTP 401 | 无 token：`Sign in to GitHub to continue`；401：GitHub `message` 或同左 |
| `github_forbidden` | HTTP 403 且非限流 | GitHub `message` 或权限不足文案 |
| `github_not_found` | HTTP 404 | GitHub `message` 或资源不存在文案 |
| `github_rate_limited` | HTTP 429，或 403 且 `x-ratelimit-remaining: 0` / 有 `retry-after` / 消息含 `rate limit` | GitHub `message` 或限流文案 |
| `github_validation_failed` | HTTP 422 | GitHub `message`（附 `errors[]` 摘要） |
| `github_error` | 网络错误、超时、其它非 2xx | `GitHub request failed ...` |

`class GithubApiError extends Error`：`{ code: GithubErrorCode, status: number, data: unknown, headers: Record<string,string>, retryAfterSeconds?: number, resetAt?: string }`。`name = 'GithubApiError'`。限流错误带 `retryAfterSeconds`（来自 `retry-after` 秒数/HTTP 日期或 `x-ratelimit-reset`）与 `resetAt`（ISO 时间）。

### 企业主机校验

- `validateEnterpriseUrl(input, mode: 'cloud' | 'server' = 'cloud')`：去空白、补 `https://`，逐项校验并抛出 `InvalidEnterpriseUrlError`（`name = 'InvalidURLError'`）或 `UnsupportedProtocolError`（`name = 'InvalidProtocolError'`）。
- `validateEnterpriseCloudUrl(input)`：追加 `.ghe.com` 后缀、无端口、无 `_`、DNS label 校验。
- 错误文案逐字来自原版 `enterprise-validate-url-BXMm3pvi.js`。

### 领域类型

`Repository`、`RepositoryOwner`、`RepositoryVisibility`、`GithubUser`、`GithubActor`、`IssueLabel`、`Issue`、`PullRequest`、`PullRequestChecksSummary`、`Commit`、`CommitAuthor`、`RepositoryFile`、`RepositorySearchResult`、`ParsedOwnerRepo`、`RepositoryRef`、`GithubHost`、`AuthProviderKind`、`AuthProviderCapabilities`、`GithubQueryValue`、`GithubQuery`。

辅助：`repositoryDisplayName(summaries, id, fallback?)`、`repositoryFullNameFromRecord(record)`。

## 2. 后端 REST 客户端 `backend/src/github/client.ts`

```ts
import { getGithubClient } from '../github';

const github = getGithubClient({ db }); // db: node:sqlite DatabaseSync
const { status, data, headers } = await github.request({
  method: 'GET',
  path: '/repos/octocat/hello-world/pulls',
  query: { state: 'open', per_page: 30 },
});
```

`getGithubClient(deps)`：`deps = { db, fetch?, cache?, userAgent? }`。同一 `db` 未显式传 `cache` 时共享默认 `GithubCache` 实例（`WeakMap<db, cache>`）。

### `request<T>(options)`

选项 `{ method?, path, query?, body?, host?, token?, etag?, headers?, signal?, timeoutMs?, cache? }`：

- `method` 默认 `GET`；`body` 仅非 GET/HEAD 发送，对象自动 `JSON.stringify` 并补 `Content-Type: application/json`。
- `path` 为相对 API 路径（`/user/repos`）时按主机拼接：dotcom → `https://api.github.com`，GHEC → `https://api.<host>`，GHES → `https://<host>/api/v3`；`path` 为绝对 URL（如分页 `Link` 头给出的地址）时原样使用并追加 `query`。
- 本地/离线验证覆盖：dotcom 主机且环境变量 `GITHUB_API_BASE_URL` 非空时，以该值（去尾部 `/`）替换 `https://api.github.com` 作为 API 基址（与 `backend/src/github/auth.ts` 的 `githubApiBase()` 一致；GHEC/GHES 不受影响；共享域 `githubApiBaseUrl()` 保持纯函数不读 env）。OAuth device flow 的 web 基址覆盖 `GITHUB_WEB_BASE_URL` 由 `auth.ts` 处理。
- 主机优先级：`options.host` → active account `host` → `github.com`。
- token 优先级：`options.token` → active account token；均缺失时抛 `GithubApiError('github_unauthorized', 'Sign in to GitHub to continue', { status: 401 })`，不发起网络请求。
- 请求头：`Accept: application/vnd.github+json`、`X-GitHub-Api-Version: 2022-11-28`、`User-Agent: copilot-desktop-rebuild/0.2`、`Authorization: Bearer <token>`；`options.headers` 可覆盖；GET 命中 ETag 缓存时附 `If-None-Match`。
- 超时默认 `30000`ms，可被 `options.signal` 中断；网络错误/超时抛 `github_error`。
- 返回 `{ status, data, headers, etag?, notModified?, url }`：`headers` 为小写键；`data` 为 JSON 解析结果，非 JSON 为文本，空体为 `null`。
- 错误映射见上表；401 时清除该 token 的 ETag 缓存；403/429 判定限流后抛 `github_rate_limited`。

### ETag 条件请求缓存（`cache.ts`）

`GithubCache`（`createGithubCache({ maxEntries?, ttlMs? })`）：按 **token + url** 作键（`githubCacheKey(token, url)`），仅缓存 `GET` 且 `200` 且响应带 `etag` 的条目；默认 TTL 5 分钟、最多 500 条（LRU 淘汰）。下次相同请求带 `If-None-Match`，服务端返回 `304` 时复用缓存数据并返回 `{ status: <原状态 200>, data: <缓存数据>, notModified: true, etag }`。`etag: false` 或 `cache: false` 可禁用；`etag: '<值>'` 可显式指定 `If-None-Match`。`deleteForToken(token)` / `clear()` 由客户端与 `clearCache()` 调用。

### 账户解析

- `listGithubAccounts(db)`：优先读取 `records` 集合 `accounts`（`data` 含 `id/login/name/avatarUrl/host/kind/token/isDefault`，兼容 snake_case 与行 `id` 回填），仅保留 `kind` 为 `github` / `github_enterprise_server` 的记录；集合为空时回退 kv `accounts`（兼容旧存储；旧记录无 `token`）。
- `readActiveAccountId(db)`：依次读取 kv `accounts.activeAccountId`、kv `activeAccountId`、kv `settings:values` 中的 `accounts.activeAccountId` / `github.activeAccountId` / `activeAccountId`（支持字符串或 `{ accountId | id }` 对象）。
- `getActiveAccount(db)` / `getActiveAccountToken(db)`：在有 token 的账户中优先 `isDefault`，其次匹配 `activeAccountId`，否则第一个；所有账户都无 token 时仍返回默认/首个账户（`token` 为空，请求时抛 `github_unauthorized`）；无 GitHub 账户返回 `null`。

### 其它导出

- `getGithubFetch(db, { token?, fetch?, userAgent? }?)`：返回 `(input, init?) => Promise<Response>` 的原始 fetch 包装，每次调用动态解析 active token 并补 `Accept` / `X-GitHub-Api-Version` / `User-Agent` / `Authorization`，无 token 抛 `github_unauthorized`。
- `github.request` 返回的客户端同时暴露 `getActiveAccount()`、`clearCache()`、`cache`。

## 3. 记录归一化 `backend/src/github/normalize.ts`

保留的纯函数助手（供读取 records 或遗留数据的命令使用）：`isRecord`、`asActor`、`coerceRepository`、`coerceIssue`、`coercePullRequest`、`coerceCommit`、`coerceUser`、`coerceRepositoryFile`、`extractRepositoryFiles`、`extractRepositoryCommits`、`type RawRecord`。同时接受 camelCase 与 snake_case（`full_name`、`default_branch`、`html_url`、`avatar_url`、`head_ref`、`state_reason`、`stargazers_count` 等）。

## 4. 入口 `backend/src/github/index.ts`

统一重导出：`shared/src/domain/github`（URL 构建、类型、错误码、`parseOwnerRepo` 等）、`./cache`、`./client`、`./normalize`。`demo-data.ts` 已删除，不再有任何演示数据导出。

## 5. 验证

```
npx tsc --noEmit -p shared
npx tsc --noEmit -p backend
```

冒烟（tsx + 内存 SQLite + 本地 HTTP 假服务）已覆盖：`GITHUB_API_BASE_URL` 覆盖 dotcom 基址（`/user/repos?per_page=2` 打本地假服务、GHES 不受影响）；无账户/无 token → `github_unauthorized`；records 与 kv 账户解析、`isDefault` 与 `activeAccountId` 优先级；dotcom/GHES/GHEC URL；`Bearer` 头与显式 token 覆盖；200 + ETag 缓存 → 304 复用；401/403 限流/429/403/404/422/500 错误码映射与 `retryAfterSeconds`；`getGithubFetch` 附带鉴权；真实 `api.github.com` 无效 token 返回 `github_unauthorized`。
