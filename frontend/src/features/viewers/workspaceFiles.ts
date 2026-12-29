import { wsInvoke } from '@/protocol/client';
import { detectFileLanguage, type FileLanguageId } from '@shared/domain/files';
import {
  WORKSPACE_COMMANDS,
  type WorkspaceFileEntry,
  type WorkspaceListFilesResult,
  type WorkspacePickDirectoryResult,
  type WorkspaceReadFileResult,
  type WorkspaceWriteFileResult,
} from '@shared/domain/workspaces';

interface InvocationSpec {
  command: string;
  params: Record<string, unknown>;
}

const LEGACY_LIST_COMMANDS = [WORKSPACE_COMMANDS.listFiles, 'list_workspace_files', 'list_dir'];
const LEGACY_READ_COMMANDS = [WORKSPACE_COMMANDS.readFile, 'read_workspace_file', 'read_file'];
const LEGACY_WRITE_COMMANDS = [WORKSPACE_COMMANDS.writeFile, 'write_workspace_file', 'write_file'];
const PICK_DIRECTORY_COMMANDS = [WORKSPACE_COMMANDS.pickDirectory, 'pick_workspace_directory'];
const OPEN_WORKSPACE_COMMANDS = [WORKSPACE_COMMANDS.open, 'open_workspace'];

function isUnknownCommandError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (code === 'unknown_command') return true;
  return typeof message === 'string' && /unknown command/i.test(message);
}

async function invokeFirst<T>(specs: InvocationSpec[]): Promise<T> {
  let lastError: unknown;
  for (const spec of specs) {
    try {
      return await wsInvoke<T>(spec.command, spec.params);
    } catch (error) {
      lastError = error;
      if (!isUnknownCommandError(error)) throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('File commands are unavailable.');
}

function workspaceParams(workspaceId: string, extra: Record<string, unknown>): Record<string, unknown> {
  return { workspaceId, workspace_id: workspaceId, ...extra };
}

function normalizeEntry(entry: unknown): WorkspaceFileEntry | null {
  if (!entry || typeof entry !== 'object') return null;
  const record = entry as Record<string, unknown>;
  const path = typeof record.path === 'string' ? record.path : typeof record.name === 'string' ? record.name : '';
  if (!path) return null;
  const name = typeof record.name === 'string' ? record.name : path.split('/').pop() ?? path;
  const rawKind = record.kind ?? record.type;
  const kind: WorkspaceFileEntry['kind'] =
    rawKind === 'directory' || rawKind === 'folder' || rawKind === 'dir' ? 'directory' : 'file';
  return {
    name,
    path: path.replace(/\\/g, '/'),
    kind,
    ...(typeof record.size === 'number' ? { size: record.size } : {}),
  };
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return 'Something went wrong.';
}

export async function listWorkspaceFiles(workspaceId: string, path = ''): Promise<WorkspaceListFilesResult> {
  const normalizedPath = path.replace(/^\/+|\/+$/g, '');
  const result = await invokeFirst<Record<string, unknown>>(
    LEGACY_LIST_COMMANDS.map((command) => ({
      command,
      params: workspaceParams(workspaceId, { path: normalizedPath }),
    })),
  );
  const rawEntries = Array.isArray(result?.entries) ? result.entries : [];
  const entries = rawEntries
    .map(normalizeEntry)
    .filter((entry): entry is WorkspaceFileEntry => entry !== null);
  return {
    path: typeof result?.path === 'string' ? result.path : normalizedPath,
    entries,
  };
}

export async function readWorkspaceFile(workspaceId: string, path: string): Promise<WorkspaceReadFileResult> {
  const result = await invokeFirst<Record<string, unknown>>(
    LEGACY_READ_COMMANDS.map((command) => ({
      command,
      params: workspaceParams(workspaceId, { path }),
    })),
  );
  const rawLanguage = typeof result?.language === 'string' ? result.language : undefined;
  const language = (rawLanguage as FileLanguageId | undefined) ?? detectFileLanguage(path);
  return {
    path: typeof result?.path === 'string' ? result.path : path,
    content: typeof result?.content === 'string' ? result.content : '',
    size: typeof result?.size === 'number' ? result.size : 0,
    binary: result?.binary === true,
    truncated: result?.truncated === true,
    language,
  };
}

export async function writeWorkspaceFile(
  workspaceId: string,
  path: string,
  content: string,
): Promise<WorkspaceWriteFileResult> {
  const result = await invokeFirst<Record<string, unknown>>(
    LEGACY_WRITE_COMMANDS.map((command) => ({
      command,
      params: workspaceParams(workspaceId, { path, content }),
    })),
  );
  return {
    path: typeof result?.path === 'string' ? result.path : path,
    size: typeof result?.size === 'number' ? result.size : content.length,
  };
}

export async function pickWorkspaceDirectory(path?: string): Promise<WorkspacePickDirectoryResult> {
  const params: Record<string, unknown> = {};
  if (typeof path === 'string' && path.trim().length > 0) params.path = path.trim();
  const result = await invokeFirst<Record<string, unknown>>(
    PICK_DIRECTORY_COMMANDS.map((command) => ({ command, params })),
  );
  const roots = Array.isArray(result?.roots) ? result.roots : [];
  const directories = Array.isArray(result?.directories) ? result.directories : [];
  const normalizeChoice = (entry: unknown): { name: string; path: string } | null => {
    if (!entry || typeof entry !== 'object') return null;
    const record = entry as Record<string, unknown>;
    if (typeof record.path !== 'string') return null;
    return {
      name: typeof record.name === 'string' ? record.name : record.path,
      path: record.path,
    };
  };
  return {
    path: typeof result?.path === 'string' ? result.path : '',
    parent: typeof result?.parent === 'string' ? result.parent : null,
    roots: roots.map(normalizeChoice).filter((entry): entry is { name: string; path: string } => entry !== null),
    directories: directories
      .map(normalizeChoice)
      .filter((entry): entry is { name: string; path: string } => entry !== null),
  };
}

export async function openWorkspaceFolder(path: string): Promise<Record<string, unknown>> {
  return invokeFirst<Record<string, unknown>>(
    OPEN_WORKSPACE_COMMANDS.map((command) => ({ command, params: { path } })),
  );
}
