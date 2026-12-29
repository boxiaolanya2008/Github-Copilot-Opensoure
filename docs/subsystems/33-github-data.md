# 33 GitHub 数据层与 API 客户端

负责人：redo-33（R33）。共享契约在 `shared/src/domain/github.ts`，后端数据访问层在 `backend/src/github/**`。不注册 RPC 命令；命令模块（R14/R15/R16 等）直接调用导出。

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

### URL 构造

| 导出 | 示例 |
|---|---|
| `buildWebUrl(path, host?)` | `buildWebUrl('/octocat/hello-world')` → `https://github.com/octocat/hello-world` |
| `buildApiUrl(path, host?)` | dotcom `https://api.github.com/...`；GHEC `https://api.<host>/...`；GHES `https://<host>/api/v3/...` |
| `buildGraphqlUrl(host?)` | dotcom `https://api.github.com/graphql`；GHEC `https://api.<host>/graphql`；GHES `https://<host>/api/graphql` |
| `buildCloneUrl(owner, repo, host?)` | `https://github.com/owner/repo.git` |
| `buildAvatarUrl(login, host?, size?)` | `https://github.com/octocat.png?size=32` |
| `buildRepoWebUrl(owner, repo, host?, suffix?)` | 仓库主页 URL |
| `parseOwnerRepo(input)` | 支持 `owner/repo`、`owner/repo.git`、`https://host/owner/repo`、`git@host:owner/repo.git`，返回 `{ owner, repo, fullName, host? } \| null` |
| `parseRepositoryRef(value)` | 同上，非法时抛错，返回 `{ owner, repo }` |
| `canonicalRepositoryKey(host?, fullName)` | `host:fullname` 小写键（原版 `B`） |
| `hostFromUrl(url)` | `new URL(url).host` |
| `isGithubDotComUrl(value)` | 判定 URL 是否指向 github.com（含 www/api） |
| `normalizeUserAttachmentUrl(url)` | 私有附件 URL 重写到 `github.com/user-attachments/assets/<uuid>` |

### 企业主机校验

- `validateEnterpriseUrl(input, mode: 'cloud' | 'server' = 'cloud')`：去空白、补 `https://`，逐项校验并抛出：
  - `InvalidEnterpriseUrlError`（`name = 'InvalidURLError'`）
  - `UnsupportedProtocolError`（`name = 'InvalidProtocolError'`）
- `validateEnterpriseCloudUrl(input)`：在通用校验上追加 `.ghe.com` 后缀、无端口、无 `_`、DNS label 校验。
- 错误文案逐字来自原版 `enterprise-validate-url-BXMm3pvi.js`。

### 领域类型

`Repository`、`RepositoryOwner`、`RepositoryVisibility`、`GithubUser`、`GithubActor`、`IssueLabel`、`Issue`、`PullRequest`、`PullRequestChecksSummary`、`Commit`、`CommitAuthor`、`RepositoryFile`、`RepositorySearchResult`、`ParsedOwnerRepo`、`RepositoryRef`、`GithubHost`、`AuthProviderKind`、`AuthProviderCapabilities`。

辅助：`repositoryDisplayName(summaries, id, fallback?)`、`repositoryFullNameFromRecord(record)`。

## 2. 后端客户端 `backend/src/github/index.ts`

```ts
import { createGithubClient } from '../github';

const github = createGithubClient({ db }); // db: node:sqlite DatabaseSync
```

选项：`{ db, cacheTtlMs? }`，TTL 默认 `60000`ms。

| 方法 | 参数 | 返回 | 数据来源 |
|---|---|---|---|
| `listRepos` | `{ owner?, limit? }` | `Repository[]` | `repositories` |
| `getRepo` | `ref: string \| { owner, repo }` | `Repository \| null` | `repositories` |
| `listIssues` | `(ref, { state?: 'open'\|'closed'\|'all', assignee?, limit? })` | `Issue[]`（按 number 降序） | `issues` |
| `listPulls` | `(ref, { state?: 'open'\|'closed'\|'merged'\|'all', limit? })` | `PullRequest[]`（按 number 降序） | `pull_requests` |
| `listCommits` | `(ref, { limit? })` | `Commit[]`（按提交时间降序） | 仓库记录内嵌 `commits` → `commits` 集合 → 演示数据 |
| `getFile` | `(ref, path, gitRef?)` | `RepositoryFile \| null` | 仓库记录 `files`（数组或映射）或 `repos/<fullName>/<path>` 键 → 演示文件 |
| `searchRepos` | `(query, { owner?, limit? })` | `RepositorySearchResult[]` | `listRepos` 结果按词元打分（name/owner/description/topic/language） |
| `getUser` | `login` | `GithubUser \| null` | `users` 集合 → 演示用户 → 按 login 合成 |
| `clearCache` | — | `void` | 清空 TTL 缓存 |

### 记录访问规则

- 使用 `records(collection, id, data, updated_at)`；读取 `SELECT id, data FROM records WHERE collection = ? ORDER BY id`，坏 JSON 行跳过，`data.id` 缺失时用行 `id`。
- 仓库/Issue/PR/用户集合为空时回退到 `backend/src/github/demo-data.ts` 的确定性演示数据。
- 字段归一化（`normalize.ts`）同时接受 camelCase 与 snake_case，如 `full_name`、`default_branch`、`html_url`、`avatar_url`、`head_ref`、`state_reason`、`stargazers_count`。
- Issue/PR 记录需含 `title` 与仓库字段（`repoFullName`/`repo_full_name`/`repository`/`repo`）；仓库需含 owner 与 name（或 `fullName`）。
- 缓存键：`repositories`、`issues`、`pulls`、`users`、`files:<fullName>`、`commits:<fullName>`。外部写入 records 后调用 `clearCache()` 或等待 TTL 过期。

### 演示数据（空集合回退）

- 仓库 3 个：`octocat/hello-world`、`octocat/Spoon-Knife`、`1Titan/1t-code`，各含文件与提交历史，`openIssuesCount` 由演示 Issue 计算。
- Issue 9 条（open 6 / closed 3），PR 6 条（open 3 / merged 2 / closed 1，含 checks 摘要）。
- 用户 4 个：`octocat`、`mona`、`1Titan`、`dependabot`；未知 login 返回按 login 确定性合成的用户对象。
- 提交 SHA 由 FNV-1a 派生 40 位十六进制，完全确定。

## 3. 验证

```
npx tsc --noEmit -p shared
npx tsc --noEmit -p backend
```

冒烟脚本（内存 SQLite）已覆盖：演示仓库/Issue/PR/提交/文件/搜索/用户、records 覆盖演示数据、URL 构造与主机校验。
