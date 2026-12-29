import type { DatabaseSync } from 'node:sqlite';
import { CommandError, type CommandRegistry } from '../registry';
import { getGithubClient } from '../github/client';

const GISTS_LIST_DEFAULT = 30;
const GISTS_LIST_MAX = 100;

interface RawGistFile {
  filename?: string;
  content?: string;
  truncated?: boolean;
}

interface RawGist {
  id?: string;
  description?: string | null;
  public?: boolean;
  html_url?: string;
  owner?: { login?: string } | null;
  created_at?: string;
  updated_at?: string;
  files?: Record<string, RawGistFile>;
}

interface GistFilePayload {
  filename: string;
  content: string;
  truncated?: boolean;
}

interface GistPayload {
  id: string;
  description: string | null;
  public: boolean;
  owner?: string;
  htmlUrl?: string;
  createdAt: string;
  updatedAt: string;
  files: GistFilePayload[];
}

interface GistUpdateFile {
  content?: string;
  filename?: string;
}

function requireGistId(params: Record<string, unknown>): string {
  const id = params.id ?? params.gistId ?? params.gist_id;
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new CommandError('id must be a non-empty string', { code: 'invalid_params' });
  }
  return id.trim();
}

function normalizeGist(raw: RawGist): GistPayload {
  const id = typeof raw.id === 'string' ? raw.id : '';
  if (!id) throw new CommandError('GitHub returned a gist without an id', { code: 'github_error' });
  const files: GistFilePayload[] = Object.values(raw.files ?? {})
    .filter((file): file is RawGistFile => Boolean(file) && typeof file.filename === 'string')
    .map((file) => ({
      filename: file.filename as string,
      content: typeof file.content === 'string' ? file.content : '',
      ...(file.truncated ? { truncated: true } : {}),
    }));
  const owner = raw.owner && typeof raw.owner.login === 'string' ? raw.owner.login : undefined;
  return {
    id,
    description: typeof raw.description === 'string' && raw.description.length > 0 ? raw.description : null,
    public: raw.public === true,
    ...(owner ? { owner } : {}),
    ...(typeof raw.html_url === 'string' ? { htmlUrl: raw.html_url } : {}),
    createdAt: typeof raw.created_at === 'string' ? raw.created_at : new Date().toISOString(),
    updatedAt: typeof raw.updated_at === 'string' ? raw.updated_at : new Date().toISOString(),
    files,
  };
}

function parseCreateFiles(params: Record<string, unknown>): Record<string, { content: string }> {
  const files: Record<string, { content: string }> = {};
  const input = params.files;
  if (Array.isArray(input)) {
    for (const entry of input) {
      if (!entry || typeof entry !== 'object') continue;
      const file = entry as Record<string, unknown>;
      const filename = typeof file.filename === 'string' ? file.filename.trim() : '';
      if (!filename) continue;
      files[filename] = { content: typeof file.content === 'string' ? file.content : '' };
    }
  } else if (input && typeof input === 'object') {
    for (const [filename, value] of Object.entries(input as Record<string, unknown>)) {
      const name = filename.trim();
      if (!name || !value || typeof value !== 'object') continue;
      const content = (value as Record<string, unknown>).content;
      files[name] = { content: typeof content === 'string' ? content : '' };
    }
  }
  if (Object.keys(files).length === 0) {
    throw new CommandError('A gist needs at least one file.', { code: 'invalid_params' });
  }
  return files;
}

function parseUpdateFiles(value: unknown): Record<string, GistUpdateFile | null> | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new CommandError('files must be an object', { code: 'invalid_params' });
  }
  const files: Record<string, GistUpdateFile | null> = {};
  for (const [filename, entry] of Object.entries(value as Record<string, unknown>)) {
    const name = filename.trim();
    if (!name) continue;
    if (entry === null) {
      files[name] = null;
      continue;
    }
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const next: GistUpdateFile = {};
    if (typeof record.content === 'string') next.content = record.content;
    if (typeof record.filename === 'string' && record.filename.trim()) next.filename = record.filename.trim();
    if (Object.keys(next).length > 0) files[name] = next;
  }
  return files;
}

export function registerCommands(registry: CommandRegistry, deps: { db: DatabaseSync; broadcast: (payload: unknown) => void }): void {
  const client = getGithubClient({ db: deps.db });

  registry.register('gists_list', async (params) => {
    const requested = typeof params.limit === 'number' && Number.isFinite(params.limit) ? Math.floor(params.limit) : GISTS_LIST_DEFAULT;
    const perPage = Math.min(GISTS_LIST_MAX, Math.max(1, requested));
    const response = await client.request<RawGist[]>({ path: '/gists', query: { per_page: perPage } });
    const list = Array.isArray(response.data) ? response.data : [];
    return { gists: list.map(normalizeGist) };
  });

  registry.register('gists_get', async (params) => {
    const id = requireGistId(params);
    const response = await client.request<RawGist>({ path: `/gists/${encodeURIComponent(id)}` });
    return { gist: normalizeGist(response.data) };
  });

  registry.register('gists_create', async (params) => {
    const files = parseCreateFiles(params);
    const description = typeof params.description === 'string' ? params.description : '';
    const isPublic = params.public === true;
    const response = await client.request<RawGist>({
      method: 'POST',
      path: '/gists',
      body: { description, public: isPublic, files },
      cache: false,
    });
    return { gist: normalizeGist(response.data) };
  });

  registry.register('gists_update', async (params) => {
    const id = requireGistId(params);
    const body: Record<string, unknown> = {};
    if (typeof params.description === 'string') body.description = params.description;
    const files = parseUpdateFiles(params.files);
    if (files !== undefined) body.files = files;
    if (Object.keys(body).length === 0) {
      throw new CommandError('Nothing to update.', { code: 'invalid_params' });
    }
    const response = await client.request<RawGist>({
      method: 'PATCH',
      path: `/gists/${encodeURIComponent(id)}`,
      body,
      cache: false,
    });
    return { gist: normalizeGist(response.data) };
  });

  registry.register('gists_delete', async (params) => {
    const id = requireGistId(params);
    await client.request({
      method: 'DELETE',
      path: `/gists/${encodeURIComponent(id)}`,
      cache: false,
    });
    return { deleted: true, id };
  });
}
