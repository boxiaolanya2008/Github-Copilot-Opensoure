export interface GithubCacheEntry {
  etag: string;
  status: number;
  data: unknown;
  headers: Record<string, string>;
  storedAt: number;
}

export interface GithubCacheOptions {
  maxEntries?: number;
  ttlMs?: number;
}

const DEFAULT_MAX_ENTRIES = 500;
const DEFAULT_TTL_MS = 5 * 60_000;

export function githubCacheKey(token: string, url: string): string {
  return `${token}\u0000${url}`;
}

export class GithubCache {
  private readonly entries = new Map<string, GithubCacheEntry>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(options: GithubCacheOptions = {}) {
    this.maxEntries = Math.max(1, Math.floor(options.maxEntries ?? DEFAULT_MAX_ENTRIES));
    this.ttlMs = Math.max(0, options.ttlMs ?? DEFAULT_TTL_MS);
  }

  get size(): number {
    return this.entries.size;
  }

  get(token: string, url: string): GithubCacheEntry | undefined {
    const key = githubCacheKey(token, url);
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (this.ttlMs > 0 && Date.now() - entry.storedAt > this.ttlMs) {
      this.entries.delete(key);
      return undefined;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry;
  }

  set(token: string, url: string, entry: GithubCacheEntry): void {
    const key = githubCacheKey(token, url);
    if (this.entries.has(key)) this.entries.delete(key);
    this.entries.set(key, entry);
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  deleteForToken(token: string): void {
    const prefix = `${token}\u0000`;
    for (const key of [...this.entries.keys()]) {
      if (key.startsWith(prefix)) this.entries.delete(key);
    }
  }

  clear(): void {
    this.entries.clear();
  }
}

export function createGithubCache(options?: GithubCacheOptions): GithubCache {
  return new GithubCache(options);
}
