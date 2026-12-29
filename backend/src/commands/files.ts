import type { DatabaseSync } from 'node:sqlite';
import type { CommandRegistry } from '../registry';
import { FILE_COMMANDS } from '../../../shared/src/domain/files';
import { WORKSPACE_COLLECTION } from '../../../shared/src/domain/workspaces';
import {
  deletePath,
  listDirectory,
  makeDirectory,
  readTextFile,
  renamePath,
  searchFiles,
  toRelativePosix,
  resolveInside,
  writeTextFile,
} from '../workspace/fs';

function fileError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function workspaceRoot(db: DatabaseSync, params: Record<string, unknown>): { id: string; root: string } {
  const id =
    typeof params.workspaceId === 'string'
      ? params.workspaceId
      : typeof params.workspace_id === 'string'
        ? params.workspace_id
        : typeof params.id === 'string'
          ? params.id
          : '';
  if (!id) throw fileError('Expected a workspaceId.', 'invalid_params');
  const row = db.prepare(`SELECT data FROM records WHERE collection = ? AND id = ?`).get(WORKSPACE_COLLECTION, id) as
    | { data: string }
    | undefined;
  if (!row) throw fileError('Workspace not found.', 'workspace_not_found');
  let parsed: { path?: unknown };
  try {
    parsed = JSON.parse(row.data) as { path?: unknown };
  } catch {
    throw fileError('Workspace record is corrupted.', 'workspace_not_found');
  }
  if (typeof parsed.path !== 'string' || parsed.path.length === 0) throw fileError('Workspace has no local folder.', 'workspace_not_found');
  return { id, root: parsed.path };
}

function requirePath(params: Record<string, unknown>, key = 'path'): string {
  const value = params[key];
  if (typeof value !== 'string' || value.trim().length === 0) throw fileError(`Expected ${key}.`, 'invalid_params');
  return value;
}

export function registerCommands(registry: CommandRegistry, deps: { db: DatabaseSync }): void {
  const { db } = deps;

  const register = (type: string, handler: (params: Record<string, unknown>) => unknown): void => {
    if (!registry.has(type)) registry.register(type, handler);
  };

  register(FILE_COMMANDS.listDir, (params) => {
    const { root } = workspaceRoot(db, params);
    return listDirectory(root, typeof params.path === 'string' ? params.path : '');
  });

  register(FILE_COMMANDS.readFile, (params) => {
    const { root } = workspaceRoot(db, params);
    return readTextFile(root, requirePath(params));
  });

  register(FILE_COMMANDS.writeFile, (params) => {
    const { root } = workspaceRoot(db, params);
    const relPath = requirePath(params);
    if (typeof params.content !== 'string') throw fileError('Expected content.', 'invalid_params');
    return writeTextFile(root, relPath, params.content);
  });

  register(FILE_COMMANDS.deleteFile, (params) => {
    const { root } = workspaceRoot(db, params);
    const deleted = deletePath(root, requirePath(params));
    return { ...deleted, deleted: true };
  });

  register(FILE_COMMANDS.renameFile, (params) => {
    const { root } = workspaceRoot(db, params);
    const from = requirePath(params);
    const to = typeof params.newPath === 'string' ? params.newPath : typeof params.to === 'string' ? params.to : '';
    if (!to) throw fileError('Expected newPath.', 'invalid_params');
    const renamed = renamePath(root, from, to);
    return { path: renamed.to, oldPath: renamed.from, newPath: renamed.to };
  });

  register(FILE_COMMANDS.searchFiles, (params) => {
    const { root } = workspaceRoot(db, params);
    const query = typeof params.query === 'string' ? params.query : typeof params.q === 'string' ? params.q : '';
    const maxResults =
      typeof params.maxResults === 'number' ? params.maxResults : typeof params.max_results === 'number' ? params.max_results : undefined;
    return { query, matches: searchFiles(root, query, { maxResults, includeDirectories: true }) };
  });

  register('create_dir', (params) => {
    const { root } = workspaceRoot(db, params);
    const created = makeDirectory(root, requirePath(params));
    return { ...created, created: true };
  });

  register('resolve_file', (params) => {
    const { root } = workspaceRoot(db, params);
    const abs = resolveInside(root, requirePath(params));
    return { path: toRelativePosix(root, abs), absolutePath: abs };
  });
}
