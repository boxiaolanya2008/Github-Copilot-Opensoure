export interface ConnectedRepositoryIdentity {
  githubOwner: string;
  githubRepo: string;
  githubAccountId?: string | null;
  githubHost?: string | null;
}

export interface ConnectedRepositorySource {
  id: string;
  githubOwner?: string | null;
  githubRepo?: string | null;
  githubAccountId?: string | null;
  githubHost?: string | null;
}

export interface ConnectedReposSummary {
  repos: string[];
  repoSet: Set<string>;
  repoToProjectId: Map<string, string>;
  installedByRepoKey: Map<string, string>;
}

const LEGACY_KEY_PREFIX = 'legacy:';

function normalizedHost(host?: string | null): string {
  return host || 'github.com';
}

export function buildRepositoryKey(owner: string, repo: string, host?: string | null): string {
  const resolvedHost = normalizedHost(host);
  const prefix = resolvedHost === 'github.com' ? '' : `${resolvedHost}:`;
  return `${prefix}${owner}/${repo}`.toLowerCase();
}

function buildHostedKey(owner: string, repo: string, host?: string | null): string {
  const resolvedHost = normalizedHost(host);
  return `${resolvedHost}:${owner}/${repo}`.toLowerCase();
}

export function registerInstalledRepository(
  installedByRepoKey: Map<string, string>,
  identity: ConnectedRepositoryIdentity,
  projectId: string,
): void {
  const plainKey = buildRepositoryKey(identity.githubOwner, identity.githubRepo);
  const hostedKey = buildHostedKey(identity.githubOwner, identity.githubRepo, identity.githubHost);
  if (identity.githubAccountId) {
    installedByRepoKey.set(`${identity.githubAccountId}:${plainKey}`, projectId);
  } else if (!installedByRepoKey.has(`${LEGACY_KEY_PREFIX}${hostedKey}`)) {
    installedByRepoKey.set(`${LEGACY_KEY_PREFIX}${hostedKey}`, projectId);
  }
  if (!installedByRepoKey.has(hostedKey)) installedByRepoKey.set(hostedKey, projectId);
}

export function summarizeConnectedRepos(repositories: Iterable<ConnectedRepositorySource>): ConnectedReposSummary {
  const repos: string[] = [];
  const repoSet = new Set<string>();
  const repoToProjectId = new Map<string, string>();
  const installedByRepoKey = new Map<string, string>();
  for (const repository of repositories) {
    if (!repository.githubOwner || !repository.githubRepo) continue;
    const key = `${repository.githubOwner}/${repository.githubRepo}`;
    repos.push(key);
    repoSet.add(key);
    repoToProjectId.set(key, repository.id);
    registerInstalledRepository(
      installedByRepoKey,
      {
        githubOwner: repository.githubOwner,
        githubRepo: repository.githubRepo,
        githubAccountId: repository.githubAccountId ?? undefined,
        githubHost: repository.githubHost,
      },
      repository.id,
    );
  }
  return { repos, repoSet, repoToProjectId, installedByRepoKey };
}
