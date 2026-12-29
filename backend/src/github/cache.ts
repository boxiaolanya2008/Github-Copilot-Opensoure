import { GITHUB_CACHE_TTL_MS, GITHUB_REPOSITORY_CACHE_MAX_ENTRIES } from '@copilot-rebuild/shared';

export interface ResourceCacheOptions {
  ttlMs?: number;
  maxEntries?: number;
}

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

export interface ResourceCache {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T, ttlMs?: number): void;
  delete(key: string): void;
  clear(): void;
  size(): number;
  getOrLoad<T>(key: string, loader: () => Promise<T> | T, ttlMs?: number): Promise<T>;
}

export function createResourceCache(options: ResourceCacheOptions = {}): ResourceCache {
  const defaultTtlMs = options.ttlMs ?? GITHUB_CACHE_TTL_MS;
  const maxEntries = Math.max(1, options.maxEntries ?? GITHUB_REPOSITORY_CACHE_MAX_ENTRIES);
  const entries = new Map<string, CacheEntry>();
  const inflight = new Map<string, Promise<unknown>>();

  function touch(key: string, entry: CacheEntry): void {
    entries.delete(key);
    entries.set(key, entry);
    while (entries.size > maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      entries.delete(oldest);
    }
  }

  function get<T>(key: string): T | undefined {
    const entry = entries.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) {
      entries.delete(key);
      return undefined;
    }
    touch(key, entry);
    return entry.value as T;
  }

  function set<T>(key: string, value: T, ttlMs = defaultTtlMs): void {
    touch(key, { value, expiresAt: Date.now() + ttlMs });
  }

  function remove(key: string): void {
    entries.delete(key);
  }

  function clear(): void {
    entries.clear();
    inflight.clear();
  }

  function getOrLoad<T>(key: string, loader: () => Promise<T> | T, ttlMs = defaultTtlMs): Promise<T> {
    const cached = get<T>(key);
    if (cached !== undefined) return Promise.resolve(cached);
    const pending = inflight.get(key) as Promise<T> | undefined;
    if (pending) return pending;
    let load: Promise<T>;
    try {
      load = Promise.resolve(loader());
    } catch (error) {
      return Promise.reject(error);
    }
    const shared = load
      .then((value) => {
        if (inflight.get(key) === shared) inflight.delete(key);
        set(key, value, ttlMs);
        return value;
      })
      .catch((error) => {
        if (inflight.get(key) === shared) inflight.delete(key);
        throw error;
      });
    inflight.set(key, shared);
    return shared;
  }

  return {
    get,
    set,
    delete: remove,
    clear,
    size: () => entries.size,
    getOrLoad,
  };
}

const defaultCache = createResourceCache();

export function cacheGetOrLoad<T>(
  key: string,
  loader: () => Promise<T> | T,
  ttlMs: number = GITHUB_CACHE_TTL_MS,
): Promise<T> {
  return defaultCache.getOrLoad(key, loader, ttlMs);
}

export function cacheGet<T>(key: string): T | undefined {
  return defaultCache.get<T>(key);
}

export function cacheSet<T>(key: string, value: T, ttlMs: number = GITHUB_CACHE_TTL_MS): void {
  defaultCache.set(key, value, ttlMs);
}

export function cacheDelete(key: string): void {
  defaultCache.delete(key);
}

export function cacheClear(): void {
  defaultCache.clear();
}
