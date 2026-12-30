import { createStore, useStore } from '@/lib/store';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import { REPOSITORY_COMMANDS, type RepositoryTokenUsageResponse } from '@shared/domain/repositories';
import { SESSION_EVENTS } from '@shared/domain/sessions';

export interface RepositoryTokenUsageState {
  usageByRepository: Record<string, RepositoryTokenUsageResponse>;
}

export const EMPTY_REPOSITORY_TOKEN_USAGE: RepositoryTokenUsageResponse = {
  inputTokens: 0,
  outputTokens: 0,
  cachedTokens: 0,
  reasoningTokens: 0,
  sessionCount: 0,
};

export const repositoryTokenStore = createStore<RepositoryTokenUsageState>({ usageByRepository: {} });

function repositoryKey(repositoryFullName: string): string {
  return repositoryFullName.trim().toLowerCase();
}

function readCount(record: Record<string, unknown>, keys: readonly string[]): number {
  for (const key of keys) {
    const raw = record[key];
    const numeric = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : Number.NaN;
    if (Number.isFinite(numeric) && numeric > 0) return Math.floor(numeric);
  }
  return 0;
}

export function normalizeRepositoryTokenUsage(value: unknown): RepositoryTokenUsageResponse {
  const record = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return {
    inputTokens: readCount(record, ['inputTokens', 'uploadedTokens']),
    outputTokens: readCount(record, ['outputTokens', 'downloadedTokens']),
    cachedTokens: readCount(record, ['cachedTokens']),
    reasoningTokens: readCount(record, ['reasoningTokens']),
    sessionCount: readCount(record, ['sessionCount']),
  };
}

export function getRepositoryTokenUsage(repositoryFullName: string): RepositoryTokenUsageResponse {
  return repositoryTokenStore.getState().usageByRepository[repositoryKey(repositoryFullName)] ?? EMPTY_REPOSITORY_TOKEN_USAGE;
}

export function useRepositoryTokenUsage(repositoryFullName: string): RepositoryTokenUsageResponse {
  const key = repositoryKey(repositoryFullName);
  return useStore(repositoryTokenStore, (state) => state.usageByRepository[key] ?? EMPTY_REPOSITORY_TOKEN_USAGE);
}

const inFlight = new Map<string, Promise<RepositoryTokenUsageResponse>>();

export async function loadRepositoryTokenUsage(repositoryFullName: string, force = false): Promise<RepositoryTokenUsageResponse> {
  const key = repositoryKey(repositoryFullName);
  if (!key) return EMPTY_REPOSITORY_TOKEN_USAGE;
  if (!force && repositoryTokenStore.getState().usageByRepository[key]) {
    return repositoryTokenStore.getState().usageByRepository[key];
  }
  const running = inFlight.get(key);
  if (running && !force) return running;
  const slash = key.indexOf('/');
  const owner = slash > 0 ? key.slice(0, slash) : '';
  const repo = slash > 0 ? key.slice(slash + 1) : key;
  const request = wsInvoke<unknown>(REPOSITORY_COMMANDS.tokenUsage, { owner, repo }, { timeoutMs: 15000 })
    .then((result) => {
      const usage = normalizeRepositoryTokenUsage(result);
      repositoryTokenStore.setState((state) => ({
        usageByRepository: { ...state.usageByRepository, [key]: usage },
      }));
      return usage;
    })
    .catch(() => getRepositoryTokenUsage(repositoryFullName))
    .finally(() => {
      if (inFlight.get(key) === request) inFlight.delete(key);
    });
  inFlight.set(key, request);
  return request;
}

const TOKEN_REFRESH_EVENTS = new Set<string>([
  SESSION_EVENTS.updated,
  SESSION_EVENTS.deleted,
  SESSION_EVENTS.deletionSucceeded,
  SESSION_EVENTS.created,
]);

function isUsageSessionEvent(event: { type: string; event?: unknown }): boolean {
  if (event.type !== SESSION_EVENTS.event) return false;
  const inner = event.event;
  return typeof inner === 'object' && inner !== null && (inner as { type?: unknown }).type === 'usage';
}

export function watchRepositoryTokenUsage(repositoryFullName: string): () => void {
  void loadRepositoryTokenUsage(repositoryFullName);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const unsubscribe = onServerEvent((event) => {
    if (!TOKEN_REFRESH_EVENTS.has(event.type) && !isUsageSessionEvent(event)) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void loadRepositoryTokenUsage(repositoryFullName, true);
    }, 150);
  });
  return () => {
    if (timer) clearTimeout(timer);
    unsubscribe();
  };
}
