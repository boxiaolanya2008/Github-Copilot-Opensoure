# Subsystem 33 — GitHub Data Layer and API Client

Status: implemented. Owner: worker-33 (task T33).

## Modules

| Path | Responsibility |
|---|---|
| `shared/src/domain/github.ts` | GitHub host model, provider capabilities, web/API/GraphQL URL builders, enterprise host validation, owner/repo and resource URL parsing, resource types, cache constants/key builders, image proxy helpers, connected-repository index |
| `backend/src/github/index.ts` | `createGithubClient({ db, host?, cacheTtlMs?, maxCacheEntries? })` returning the local `GithubClient`; no RPC registration |
| `backend/src/github/cache.ts` | `createResourceCache(options)` (TTL + LRU + single-flight) and the module-level `cacheGetOrLoad(key, loader, ttlMs)`, `cacheGet`, `cacheSet`, `cacheDelete`, `cacheClear` |
| `backend/src/github/dataset.ts` | Deterministic demo fixtures used when the SQLite tables are empty: 3 repositories, 5 users, issues, pull requests with checks, branches, commits, file contents, pull files |
| `backend/src/github/README.md` | Module usage and data-source rules |

## Shared contracts

### Hosts

- `GithubHostKind = 'github' | 'github_enterprise_server' | 'microsoft' | 'google'`.
- `GithubHost { kind, host, displayName?, isDefault? }`, `DEFAULT_GITHUB_HOST`.
- `GITHUB_PROVIDER_CAPABILITIES` / `getGithubProviderCapabilities(kind)` expose `isGitHub`, `isMicrosoft`,
  `isGoogle`, `isEnterpriseServer`, `copilotProvider`, `issueActions`, `genericAuthRecovery`, `providerSignIn`.
- Predicates: `isGitHubDotComHost`, `isGithubCloudHost`, `isEnterpriseCloudHost`, `isEnterpriseServerHost`,
  `isGithubAccountKind`, `isMicrosoftHost`, `isGoogleHost`, `canOwnCopilotProvider`, `supportsIssueActions`,
  `supportsGenericAuthRecovery`, `supportsProviderSignIn`.
- Normalization/resolution: `normalizeGithubHost`, `extractHostFromUrl`, `resolveHostForAccount`,
  `resolveResourceHost`, `buildRepositoryIdentityKey`.

### URL builders

- `buildWebUrl({ host?, path? | owner, repo, resource?, number?, ref?, filePath?, query? })` —
  resources: `root | repository | issues | issue | pulls | pull | commits | commit | blob | tree | branches | branch | checks | security | pulse`.
- `buildApiUrl({ host?, kind?, path? | owner, repo, resource?, number?, ref?, filePath?, login?, query? })` —
  API base resolution: dot-com → `https://api.github.com`, `*.ghe.com` → `https://api.<host>`,
  Enterprise Server → `https://<host>/api/v3`.
- `buildGraphqlUrl({ host?, kind? })`, `resolveGithubApiBase`, `resolveGithubApiBaseForHost`, `resolveGithubGraphqlUrl`.
- Path helpers: `resolveGithubApiPath`, `repoApiPath`, `issueApiPath`, `pullApiPath`, `repositoryWebPath`,
  `issueWebPath`, `pullWebPath`, `buildCloneUrl`, `buildAvatarUrl`, `buildRawFileUrl`.
- Validation: `normalizeEnterpriseHostUrl`, `validateEnterpriseCloudUrl`, `validateEnterpriseServerUrl`,
  `isGithubComAddress`, `InvalidGithubUrlError`, `InvalidGithubProtocolError`.

### Parsing

- `parseOwnerRepo(input)` accepts `owner/repo`, full web URLs (with or without `.git`), SSH URLs
  (`git@github.com:owner/repo.git`), `github.com/owner/repo` and host-prefixed paths; returns
  `{ owner, repo, host? }` or `null`.
- `parseGithubResourceUrl(url)` validates `https?://host/owner/repo/(issues|pull)/number` with no credentials.
- `formatRepositoryFullName(owner, repo)`.

### Resource types

`GithubUser`, `GithubAuthor`, `GithubRepository`, `GithubLabel`, `GithubIssue`, `GithubIssueComment`,
`GithubPullRequest`, `GithubPullFile`, `GithubCheckRun`, `GithubBranch`, `GithubCommit`, `GithubCommitAuthor`,
`GithubFileContent`, `GithubSearchResult<T>`, filters `GithubIssueFilter` / `GithubPullFilter`.
Base64 helpers: `encodeBase64Utf8`, `decodeBase64Utf8` (platform-neutral, no Node `Buffer`).

### Cache keys, subscriptions, images

- Constants: `GITHUB_CACHE_TTL_MS = 60_000`, `GITHUB_CODE_CACHE_MAX_ENTRIES = 32`,
  `GITHUB_CODE_CACHE_MAX_BYTES = 2 MB`, `GITHUB_REPOSITORY_CACHE_MAX_ENTRIES = 200`,
  `GITHUB_REPOSITORY_CACHE_MAX_BYTES = 16 MB`.
- Key builders: `buildMetadataCacheKey`, `buildCodeCacheKey`, `buildDirectoryCacheKey`, `buildBranchesCacheKey`.
- Subscriptions: `GithubResourceSubscription`, `GithubResourceSubscriptionStatus`, `buildResourceSubscriptionKey`,
  `buildRepositorySubscriptionKey`, `isGithubResourceKind`.
- Images: `isProxyableGithubImageUrl(url, trustedHosts)`, `normalizeGithubImageUrl(url)`, `isGithubAvatarPath`,
  `isGithubUserFilesPath`, `isGithubAttachmentStorageHost`.
- Connected repositories: `indexConnectedRepositories(repositories)` → `{ repos, repoSet, repoToProjectId }`.

## Backend client

`createGithubClient(deps: { db: DatabaseSync; host?; cacheTtlMs?; maxCacheEntries? })` returns:

| Method | Behavior |
|---|---|
| `listRepos(owner?)` | All repositories from `repositories`, or demo repos when the table is empty; optional owner filter (case-insensitive); sorted by `updatedAt` desc |
| `getRepo(owner, name)` | Single `GithubRepository` or `null` |
| `listIssues(owner, repo, filter?)` | Filters: `state` (`open \| closed \| all`, default all), `labels` (all required), `author`, `assignee`, `search`; sorted by `updatedAt` desc |
| `getIssue(owner, repo, number)` | Single issue or `null` |
| `listPulls(owner, repo, filter?)` | Filters: `state` (`open \| closed \| merged \| all`), `author`, `head`, `base`, `search`; each PR includes `checks` from `pr_checks` |
| `getPull(owner, repo, number)` | Single PR with checks or `null` |
| `listPullFiles(owner, repo, number)` | Changed files/patch summary (demo data) |
| `listCommits(owner, repo, limit = 30)` | Demo commit history or deterministic fallback commits for DB-only repos |
| `listBranches(owner, repo)` | Demo branches or a single protected default branch |
| `getFile(owner, repo, path, ref?)` | Base64 `GithubFileContent` from demo files with blob/raw URLs, or `null` |
| `searchRepos(query, limit = 30)` | Token AND match over full name, description, language, topics; ranked by match score then stars |
| `getUser(login)` | Matches `accounts.login` first, then demo users; `GithubUser` or `null` |
| `clearCache()` | Clears the client's TTL cache |

### Data mapping

- Repository rows: `id, owner, name, description, private, default_branch, language, stars, forks, topics, created_at, updated_at`; derived `fullName`, `visibility`, `htmlUrl`, `apiUrl`, `cloneUrl` (host `github.com`).
- Issue rows: matched by `repo_id` (repository id, then full name fallback); `labels` / `assignees` accept JSON arrays of strings or objects; `state_reason`, `comment_count`, `closed_at` are optional columns.
- Pull request rows: matched like issues; `state` may be `merged` (or a truthy `merged` flag); `pr_checks.status` values `success/failure/neutral/cancelled/skipped/timed_out/action_required` map to completed conclusion, `pending/queued` map to queued, other values map to in-progress; `pr_checks.conclusion` is used when present.
- All client methods are async and cached per client through `createResourceCache` (60 s default TTL, 200 entries default, LRU eviction, in-flight request de-duplication). Cached `null` and empty arrays are returned as-is until expiry.
- No outbound network calls; no RPC commands are registered here.

### Integration

Other command modules can import the client directly:

```ts
import { createGithubClient } from '../github';

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as { db: DatabaseSync };
  const github = createGithubClient({ db });
  registry.register('repos.list', () => github.listRepos());
}
```

The standalone `cacheGetOrLoad(key, loader, ttlMs)` from `backend/src/github/cache.ts` is also exported through
`backend/src/github/index.ts` for other modules that need a simple shared TTL cache.

## Verification

- `tsc --noEmit -p shared` — no errors in `shared/src/domain/github.ts`.
- `tsc --noEmit -p backend` — no errors in `backend/src/github/**` (unrelated errors in other workers' files were ignored).
- A temporary runtime script against `openDatabase(':memory:')` verified demo listing/filtering, PR checks, commit
  and file decoding, repo search, user lookup, URL builders for dot-com/GHEC/GHES/GraphQL, enterprise validation,
  image proxy helpers, TTL expiry and DB-backed repositories, issues, PRs and checks. The script was removed after
  passing.
