# backend/src/github

Local GitHub data layer for the reconstructed Copilot desktop backend. It simulates GitHub REST/GraphQL responses
from the SQLite tables created in `backend/src/db.ts` and falls back to deterministic demo fixtures when the
repositories table is empty. No network requests are made and no RPC commands are registered here.

## Files

- [index.ts](index.ts) — `createGithubClient({ db })` and the `GithubClient` type. Provides repositories, issues,
  pull requests, checks, commits, branches, files, repository search and users.
- [cache.ts](cache.ts) — in-memory TTL cache (`createResourceCache`, `cacheGetOrLoad`) with LRU eviction and
  single-flight loading. Default TTL is 60 seconds, default capacity is 200 entries.
- [dataset.ts](dataset.ts) — deterministic demo repositories (`octocat/hello-world`, `octocat/Spoon-Knife`,
  `1Titan/1t-code`), users, issues, pull requests, checks, branches, commits and file contents.

## Usage

```ts
import { createGithubClient } from '../github';

const github = createGithubClient({ db });
const repos = await github.listRepos('octocat');
const pull = await github.getPull('octocat', 'hello-world', 1);
```

Call `client.clearCache()` after writing repository/issue/pull rows directly to SQLite so cached reads refresh.

## Data source rules

- Repositories are read from `repositories` whenever that table has at least one valid row; otherwise the bundled
  demo repositories are used.
- Issues and pull requests are matched to a repository by `repo_id = repositories.id` (falling back to
  `repo_id = 'owner/repo'`). Checks are read from `pr_checks` by `pr_id`.
- Commits, branches, pull files and file contents come from the demo dataset; a database-only repository gets
  deterministic fallback commits and a single `main`-style branch, while files return `null`.
- Unknown repositories or users return `null` / empty arrays rather than throwing.
