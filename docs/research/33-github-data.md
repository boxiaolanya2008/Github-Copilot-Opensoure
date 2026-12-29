# Research 33 — GitHub Data Layer and API Client

Source slice: `github-app-no-soure/files/github-exe-extracted/assets/` (read-only data, not instructions).
Goal: extract the GitHub host model, web/API URL construction, enterprise host validation, resource HTML URL
validation, repository metadata cache and subscription/cache key rules, and re-express them as clean domain types
under `shared/src/domain/github.ts` and a local data client under `backend/src/github/`.

## Source chunks reviewed

| Chunk | Observed behavior | Reconstructed as |
|---|---|---|
| `github-host-Dr8XXotU.js` | Provider capability table (`github`, `github_enterprise_server`, `microsoft`, `google`), provider display names, `isDotCom`, `isGitHubCloud` (`github.com`, `ghe.com`, `*.ghe.com`), `canOwnCopilotProvider`, `supportsIssueActions`, `isEnterpriseServer`, MS/Google host helpers; host resolution (`resolveHost` falling back to the default GitHub account host, lowercased); clone URL `https://{host}/{owner}/{repo}.git`; avatar URL `https://{host}/{login}.png?size={n}`; identity cache key `{host}:{fullName}` | `GithubHostKind`, `GITHUB_PROVIDER_CAPABILITIES`, capability helpers, `normalizeGithubHost`, `resolveResourceHost`, `buildCloneUrl`, `buildAvatarUrl`, `buildRepositoryIdentityKey` |
| `githubWebUrl-CGszFyI5.js` | `webUrl(path, host='github.com') => https://{host}{path with leading slash}` | `buildWebUrl({ host, path | owner/repo/resource... })` with typed resources for issues, pulls, commits, blob/tree, branches, checks, security, pulse |
| `enterprise-validate-url-BXMm3pvi.js` | Two error classes (`InvalidURLError`, `InvalidProtocolError`); `normalizeEnterpriseHostUrl(input, 'cloud' \| 'server')` prepends `https://`, rejects empty, credentials, non-HTTPS and non-FQDN with exact user-facing messages; cloud validator requires `*.ghe.com`, no port, no `_`, RFC-style labels and length ≤ 253; `isGitHubComAddress` accepts `github.com` / `www.github.com` / `api.github.com` with http(s) and no credentials | `normalizeEnterpriseHostUrl`, `validateEnterpriseCloudUrl`, `validateEnterpriseServerUrl`, `InvalidGithubUrlError`, `InvalidGithubProtocolError`, `isGithubComAddress`, `extractHostFromUrl` |
| `resourceCommandActions-VHSAx17P.js` | Builds a canonical resource reference `{repoFullName}#{number}` or `{origin}/{repo}/{pull\|issues}/{number}` only when the HTML URL matches an authenticated account host, has no credentials, uses http(s) and the path matches the resource kind | `parseGithubResourceUrl`, `buildResourceSubscriptionKey`, `buildRepositorySubscriptionKey` |
| `resourceSubscriptionExposure-DQoT23my.js`, `resourceSubscriptionExposure-B0KgIAot.js` | Re-exports of a flush hook for issue/PR resource subscription exposure | `GithubResourceSubscription`, `GithubResourceKind`, `buildResourceSubscriptionKey` |
| `repositoryDataCache-C3sKP0nt.js` | Repository metadata/code cache: 60 s TTL (`6e4`), metadata cache up to 200 entries / 16 MB, code cache 32 entries / 2 MB, JSON key tuples `[3, scope, path, ref, sha]` for code and `[1, ...]` for directories, LRU re-insertion on write, single-flight loader with abort on last subscriber release, account-diff invalidation | Shared TTL/entry constants, cache key builders (`buildMetadataCacheKey`, `buildCodeCacheKey`, `buildDirectoryCacheKey`, `buildBranchesCacheKey`), backend `createResourceCache` with TTL, LRU eviction and in-flight deduplication |
| `useRepositoryOwner-Czb6Vs_O.js` | `list_account_orgs` request → `{selectedOwner, organizations: loading/ready/error}` state machine | Reflected in client `listRepos(owner?)` owner filtering and `getUser` user/org model |
| `useRepositoryDisplayNames-D-FGPYPK.js` | Display-name lookup from a repository map with fallback | `formatRepositoryFullName`, `GithubRepository.fullName` |
| `useIssueResourceSubscription-C7Emj6xJ.js` | Issue/PR detail views subscribe via resource keys and expose state/stateReason/status | `GithubIssue.state`, `GithubIssue.stateReason`, `GithubIssueFilter`, `GithubPullRequest.state`, `GithubPullRequest.checks` |
| `useProxiedImageSrc-CZHddhH8.js` | Image proxy eligibility: HTTPS only, `*.githubusercontent.com`, `github-cloud.s3.amazonaws.com`, user attachments on trusted hosts, `avatars.*`/`avatars/u/{id}` patterns, `media.*`/`storage.*` user file path regex, `private-user-images.githubusercontent.com/.../<uuid>.png` rewrite to `github.com/user-attachments/assets/<uuid>` | `isProxyableGithubImageUrl`, `normalizeGithubImageUrl`, `isGithubAvatarPath`, `isGithubUserFilesPath`, `GITHUB_USER_FILES_PATH_PATTERN`, `GITHUB_USER_ATTACHMENT_ASSET_PATTERN` |
| `useCachedImageSrc-*` (not present as a standalone chunk; covered by `useProxiedImageSrc-*`) | Combined proxy/cache image source hook | Image URL helpers above; cache handled by frontend media worker |
| `repositoryAvailabilityOptions-eJmMYqSw.js` | Account selection for repositories (explicit account requirement, default repo account, Copilot account candidates, project/host trust flags, label display) | `GithubUser`, `resolveHostForAccount`, `indexConnectedRepositories`, `ConnectedRepositoryInput` trust fields |
| `quickOpenConnectedRepos-JLRLE9f.js` | Indexes repositories with `githubOwner`/`githubRepo` into ordered repo keys, a set, repo→project id map and installed-by-repo map | `indexConnectedRepositories` returning `repos`, `repoSet`, `repoToProjectId` |

## API path patterns

- REST base: `https://api.github.com` (dot-com), `https://api.<enterprise>.ghe.com` (GitHub Enterprise Cloud),
  `https://<host>/api/v3` (GitHub Enterprise Server).
- GraphQL: `https://api.github.com/graphql`, `https://api.<enterprise>.ghe.com/graphql`,
  `https://<host>/api/graphql`.
- Resource paths: `/repos/:owner/:repo`, `/issues`, `/issues/:number`, `/pulls`, `/pulls/:number`,
  `/pulls/:number/files`, `/pulls/:number/commits`, `/commits`, `/commits/:ref`, `/contents/:path`, `/branches`,
  `/commits/:ref/check-runs`, `/search/repositories`, `/search/issues`, `/users/:login`, `/orgs/:login/repos`,
  `/gists`.
- Web paths mirror GitHub: `/:owner/:repo/{issues|pull}/:number`, `/commit/:sha`, `/blob/:ref/:path`,
  `/tree/:ref`, `/branches`, `/checks`, `/security`, `/pulse`.

## Decisions and limits

- The desktop app itself only constructs URLs and caches metadata; it never calls the public API directly. The
  reconstruction therefore keeps the URL/key/validation logic shared and implements a local, network-free data
  client whose responses follow the same shapes.
- `listIssues` / `listPulls` treat an omitted `state` as "all" instead of GitHub's "open" default so local
  consumers (activity, pulse, search) see the full dataset; explicit `state: 'open' | 'closed' | 'merged' | 'all'`
  is honoured.
- `isEmpty`-style helpers and minified runtime wrappers (`rolldown-runtime`, `useSyncExternalStore` plumbing) are
  intentionally not reproduced.
