import { wsInvoke } from '@/protocol/client';
import type { GistSummary } from './types';

export const GIST_COMMANDS = {
  list: 'gists_list',
  get: 'gists_get',
  create: 'gists_create',
  update: 'gists_update',
  remove: 'gists_delete',
} as const;

const GIST_RPC_OPTIONS = { queueIfDisconnected: false, timeoutMs: 30000 } as const;

export interface GistCreateInput {
  description: string;
  isPublic: boolean;
  files: Array<{ filename: string; content: string }>;
}

export type GistFilePatch = Record<string, { content?: string; filename?: string } | null>;

export interface GistUpdateInput {
  id: string;
  description?: string;
  files?: GistFilePatch;
}

function errorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return undefined;
}

export function isGistAuthError(error: unknown): boolean {
  if (errorCode(error) === 'github_unauthorized') return true;
  return error instanceof Error && /sign in to github/i.test(error.message);
}

export function gistErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'GitHub request failed.';
}

export async function listGists(): Promise<GistSummary[]> {
  const result = await wsInvoke<{ gists?: GistSummary[] }>(GIST_COMMANDS.list, {}, GIST_RPC_OPTIONS);
  return Array.isArray(result?.gists) ? result.gists : [];
}

export async function getGist(id: string): Promise<GistSummary> {
  const result = await wsInvoke<{ gist: GistSummary }>(GIST_COMMANDS.get, { id }, GIST_RPC_OPTIONS);
  return result.gist;
}

export async function createGist(input: GistCreateInput): Promise<GistSummary> {
  const result = await wsInvoke<{ gist: GistSummary }>(
    GIST_COMMANDS.create,
    { description: input.description, public: input.isPublic, files: input.files },
    GIST_RPC_OPTIONS,
  );
  return result.gist;
}

export async function updateGist(input: GistUpdateInput): Promise<GistSummary> {
  const result = await wsInvoke<{ gist: GistSummary }>(
    GIST_COMMANDS.update,
    { id: input.id, description: input.description, files: input.files },
    GIST_RPC_OPTIONS,
  );
  return result.gist;
}

export async function deleteGist(id: string): Promise<void> {
  await wsInvoke(GIST_COMMANDS.remove, { id }, GIST_RPC_OPTIONS);
}
