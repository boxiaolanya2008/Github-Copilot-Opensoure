import { createStore, useStore } from '@/lib/store';
import {
  REPOSITORY_COMMANDS,
  type RepositoryCreateInput,
  type RepositoryListResult,
  type RepositorySubscription,
  type RepositorySummary,
  type RepositoryTarget,
} from '@shared/domain/repositories';
import { wsInvoke } from '@/protocol/client';

export interface RepositoryStoreState {
  loaded: boolean;
  loading: boolean;
  error: string | null;
  errorCode: string | null;
  repositories: RepositorySummary[];
}

export const repositoryStore = createStore<RepositoryStoreState>({
  loaded: false,
  loading: false,
  error: null,
  errorCode: null,
  repositories: [],
});

export function isGithubAuthError(message: string | null | undefined, code?: string | null): boolean {
  return code === 'github_unauthorized' || (typeof message === 'string' && /sign in to github/i.test(message));
}

function errorCodeOf(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return null;
}

let inFlightLoad: Promise<RepositorySummary[]> | null = null;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function targetParams(target: RepositoryTarget): Record<string, unknown> {
  if (target.projectId) return { repository_id: target.projectId };
  return {
    github_owner: target.owner,
    github_repo: target.repo,
    github_account_id: target.accountId ?? '',
  };
}

function normalizeList(result: unknown): RepositorySummary[] {
  if (Array.isArray(result)) return result as RepositorySummary[];
  if (result && typeof result === 'object') {
    const record = result as Partial<RepositoryListResult> & { repos?: RepositorySummary[] };
    if (Array.isArray(record.repositories)) return record.repositories;
    if (Array.isArray(record.repos)) return record.repos;
  }
  return [];
}

export function normalizeRepositorySummary(value: unknown): RepositorySummary | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const nested = record.repository;
  if (nested && typeof nested === 'object' && !record.fullName && !record.name) return normalizeRepositorySummary(nested);
  const owner = String(record.owner ?? record.githubOwner ?? record.ownerLogin ?? '');
  const name = String(record.name ?? record.githubRepo ?? record.repo ?? '');
  if (!owner || !name) return null;
  const fullName = typeof record.fullName === 'string' && record.fullName ? record.fullName : `${owner}/${name}`;
  const summary: RepositorySummary = {
    id: typeof record.id === 'string' && record.id ? record.id : fullName,
    name,
    owner,
    fullName,
    description: typeof record.description === 'string' ? record.description : null,
    defaultBranch: typeof record.defaultBranch === 'string' && record.defaultBranch ? record.defaultBranch : 'main',
    isPrivate: record.isPrivate === true || record.private === true,
    isArchived: record.isArchived === true || record.archived === true,
    archivedAt: typeof record.archivedAt === 'string' ? record.archivedAt : null,
    htmlUrl: typeof record.htmlUrl === 'string' && record.htmlUrl ? record.htmlUrl : `https://github.com/${fullName}`,
    githubAccountId: typeof record.githubAccountId === 'string' ? record.githubAccountId : undefined,
    githubHost: typeof record.githubHost === 'string' ? record.githubHost : undefined,
    language: typeof record.language === 'string' ? record.language : null,
    stars: typeof record.stars === 'number' ? record.stars : 0,
    forks: typeof record.forks === 'number' ? record.forks : 0,
    watching: typeof record.watching === 'number' ? record.watching : 0,
    viewerHasStarred: record.viewerHasStarred === true,
    viewerSubscription:
      record.viewerSubscription === 'subscribed' || record.viewerSubscription === 'ignored' ? record.viewerSubscription : 'unsubscribed',
    createdAt: typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString(),
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : new Date().toISOString(),
  };
  return summary;
}

function upsertLocal(summary: RepositorySummary): void {
  repositoryStore.setState((state) => {
    const index = state.repositories.findIndex((item) => item.fullName.toLowerCase() === summary.fullName.toLowerCase());
    const repositories =
      index >= 0
        ? state.repositories.map((item, i) => (i === index ? summary : item))
        : [...state.repositories, summary];
    return { repositories };
  });
}

export async function loadRepositories(force = false): Promise<RepositorySummary[]> {
  const state = repositoryStore.getState();
  if (!force && state.loaded && !state.error) return state.repositories;
  if (inFlightLoad) return inFlightLoad;
  repositoryStore.setState({ loading: true, error: null, errorCode: null });
  const request = wsInvoke<unknown>(REPOSITORY_COMMANDS.list)
    .then((result) => {
      const repositories = normalizeList(result)
        .map(normalizeRepositorySummary)
        .filter((item): item is RepositorySummary => item !== null);
      repositoryStore.setState({ repositories, loaded: true, loading: false, error: null, errorCode: null });
      return repositories;
    })
    .catch((error) => {
      repositoryStore.setState({ loading: false, error: errorMessage(error), errorCode: errorCodeOf(error) });
      return repositoryStore.getState().repositories;
    })
    .finally(() => {
      if (inFlightLoad === request) inFlightLoad = null;
    });
  inFlightLoad = request;
  return request;
}

export function findRepositoryBySlug(owner: string, repo: string, repositories = repositoryStore.getState().repositories): RepositorySummary | undefined {
  const ownerLower = owner.toLowerCase();
  const repoLower = repo.toLowerCase();
  return repositories.find((item) => item.owner.toLowerCase() === ownerLower && item.name.toLowerCase() === repoLower);
}

export function findRepositoryByFullName(fullName: string, repositories = repositoryStore.getState().repositories): RepositorySummary | undefined {
  const lower = fullName.toLowerCase();
  return repositories.find((item) => item.fullName.toLowerCase() === lower);
}

export async function createRepository(input: RepositoryCreateInput): Promise<RepositorySummary> {
  const result = await wsInvoke<unknown>(REPOSITORY_COMMANDS.create, {
    name: input.name,
    description: input.description,
    private: input.isPrivate === true,
    is_private: input.isPrivate === true,
    auto_init: input.autoInit !== false,
    owner: input.owner,
    github_account_id: input.githubAccountId,
  });
  const summary = normalizeRepositorySummary(result);
  if (!summary) throw new Error("Couldn't create this repository");
  upsertLocal(summary);
  repositoryStore.setState({ loaded: true });
  return summary;
}

export async function deleteRepository(target: RepositoryTarget): Promise<void> {
  await wsInvoke<unknown>(REPOSITORY_COMMANDS.delete, {
    repository_id: target.owner && target.repo ? `${target.owner}/${target.repo}` : target.projectId,
  });
  repositoryStore.setState((state) => ({
    repositories: state.repositories.filter(
      (item) => item.fullName.toLowerCase() !== `${target.owner}/${target.repo}`.toLowerCase() && item.id !== target.projectId,
    ),
  }));
}

export async function updateRepositoryStarred(repo: RepositorySummary, starred: boolean): Promise<Record<string, unknown>> {
  const result = await wsInvoke<Record<string, unknown>>(REPOSITORY_COMMANDS.setStarred, {
    ...targetParams({ owner: repo.owner, repo: repo.name }),
    starred,
  });
  upsertLocal({
    ...repo,
    viewerHasStarred: typeof result.starred === 'boolean' ? result.starred : starred,
    stars: typeof result.stars === 'number' ? result.stars : Math.max(0, repo.stars + (starred ? 1 : -1)),
  });
  return result;
}

export async function updateRepositorySubscription(repo: RepositorySummary, subscription: RepositorySubscription): Promise<Record<string, unknown>> {
  const result = await wsInvoke<Record<string, unknown>>(REPOSITORY_COMMANDS.setSubscription, {
    ...targetParams({ owner: repo.owner, repo: repo.name }),
    subscription,
  });
  const wasSubscribed = repo.viewerSubscription === 'subscribed';
  const isSubscribed = subscription === 'subscribed';
  upsertLocal({
    ...repo,
    viewerSubscription: subscription,
    watching:
      typeof result.watching === 'number'
        ? result.watching
        : Math.max(0, repo.watching + (wasSubscribed === isSubscribed ? 0 : isSubscribed ? 1 : -1)),
  });
  return result;
}

export function applyRepositoryUpdate(value: unknown): void {
  const summary = normalizeRepositorySummary(value);
  if (summary) upsertLocal(summary);
}

export function removeRepositoryLocal(id: string): void {
  repositoryStore.setState((state) => ({
    repositories: state.repositories.filter((item) => item.id !== id && item.fullName !== id),
  }));
}

export function useRepositoryStore<U>(selector: (state: RepositoryStoreState) => U): U {
  return useStore(repositoryStore, selector);
}

export function useRepositories(): RepositorySummary[] {
  return useRepositoryStore((state) => state.repositories);
}

export function useRepository(owner: string | undefined, repo: string | undefined): RepositorySummary | undefined {
  return useRepositoryStore((state) => {
    if (!owner || !repo) return undefined;
    return findRepositoryBySlug(owner, repo, state.repositories);
  });
}
