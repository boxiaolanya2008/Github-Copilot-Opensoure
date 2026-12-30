import { wsInvoke } from '@/protocol/client';
import {
  WORKSPACE_PICK_LOCAL_FOLDER_COMMAND,
  type WorkspacePickLocalFolderParams,
  type WorkspacePickLocalFolderResult,
} from '@shared/domain/workspaces';
import type {
  PickerDirectoryChoice,
  PickerDirectoryListing,
  PickerRepository,
  PickerWorkspace,
} from './types';

import { WORKSPACE_PICKER_SETTINGS_EVENT, WORKSPACE_PICKER_SETTINGS_TAB_KEY } from './strings';

export type { WorkspacePickLocalFolderParams, WorkspacePickLocalFolderResult };

const OPEN_TIMEOUT_MS = 30000;
const CLONE_TIMEOUT_MS = 120000;
const LIST_TIMEOUT_MS = 10000;

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) return error.message;
  return 'Something went wrong. Try again.';
}

export function isGithubAuthError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  if (code === 'github_unauthorized') return true;
  const message = errorMessage(error).toLowerCase();
  return message.includes('sign in to github') || message.includes('not authenticated') || message.includes('no github account');
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

export function basenameOf(path: string): string {
  const parts = path.split(/[\\/]+/).filter((segment) => segment.length > 0);
  return parts.length > 0 ? parts[parts.length - 1] : path;
}

export function normalizePickerWorkspace(raw: unknown): PickerWorkspace | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const id = text(record.id) ?? text(record.workspaceId);
  if (!id) return null;
  const path = text(record.path) ?? text(record.displayPath) ?? '';
  const repoFullName = text(record.repositoryFullName) ?? text(record.repoFullName);
  const name = text(record.name) ?? (path ? basenameOf(path) : null) ?? id;
  return {
    id,
    name: name || id,
    path,
    isGit: record.isGit === true || repoFullName !== null,
    branch: text(record.branch),
    repoFullName,
  };
}

function extractWorkspace(result: unknown): PickerWorkspace | null {
  if (!result || typeof result !== 'object') return null;
  const record = result as Record<string, unknown>;
  return normalizePickerWorkspace(record.workspace ?? record);
}

export async function listPickerWorkspaces(): Promise<PickerWorkspace[]> {
  const result = await wsInvoke<{ workspaces?: unknown }>(
    'list_workspaces',
    { include_archived: false },
    { timeoutMs: LIST_TIMEOUT_MS },
  );
  const rows = Array.isArray(result?.workspaces) ? result.workspaces : [];
  const workspaces: PickerWorkspace[] = [];
  for (const row of rows) {
    if (row && typeof row === 'object') {
      const record = row as Record<string, unknown>;
      if (record.lifecycleStatus === 'archived' || record.archivedAt) continue;
    }
    const workspace = normalizePickerWorkspace(row);
    if (workspace) workspaces.push(workspace);
  }
  return workspaces;
}

export function repositoryFullNameFromUrl(raw: string): string | null {
  const value = raw.trim();
  if (value.length === 0) return null;
  const scp = /^[^@/\s]+@[^:/\s]+:(.+)$/.exec(value);
  const candidate = scp
    ? scp[1]
    : value.replace(/^(?:https?|ssh|git):\/\//i, '').replace(/^[^@/]+@/, '').replace(/^github\.com\//i, '');
  const parts = candidate.replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '').split('/');
  if (parts.length < 2) return null;
  const [owner, repo] = parts;
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) return null;
  return `${owner}/${repo}`;
}

export async function openPickerWorkspaceByPath(path: string, name?: string): Promise<PickerWorkspace> {
  const trimmed = path.trim();
  if (trimmed.length === 0) throw new Error('Enter a folder path.');
  const workspaceName = typeof name === 'string' ? name.trim() : '';
  const request = workspaceName.length > 0 ? { path: trimmed, name: workspaceName } : { path: trimmed };
  const result = await wsInvoke<unknown>('workspaces.open', request, { timeoutMs: OPEN_TIMEOUT_MS });
  const workspace = extractWorkspace(result);
  if (!workspace) throw new Error('Opening the folder returned no workspace.');
  return workspace;
}

export async function openPickerWorkspaceByRepository(repoFullName: string, branch?: string): Promise<PickerWorkspace> {
  const result = await wsInvoke<unknown>(
    'workspaces.open',
    { repoFullName, ...(branch ? { branch } : {}) },
    { timeoutMs: CLONE_TIMEOUT_MS },
  );
  const workspace = extractWorkspace(result);
  if (!workspace) throw new Error('Opening the repository returned no workspace.');
  return workspace;
}

function toDirectoryChoices(raw: unknown): PickerDirectoryChoice[] {
  if (!Array.isArray(raw)) return [];
  const choices: PickerDirectoryChoice[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string') {
      const path = entry.trim();
      if (path.length > 0) choices.push({ name: basenameOf(path), path });
      continue;
    }
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    if (record.kind === 'file') continue;
    const path = text(record.path);
    if (!path) continue;
    choices.push({ name: text(record.name) ?? basenameOf(path), path });
  }
  return choices;
}

export async function pickDirectoryListing(path?: string): Promise<PickerDirectoryListing> {
  const trimmed = typeof path === 'string' ? path.trim() : '';
  const result = await wsInvoke<Record<string, unknown>>(
    'workspaces.pickDirectory',
    trimmed.length > 0 ? { path: trimmed } : {},
    { timeoutMs: LIST_TIMEOUT_MS },
  );
  const basePath = text(result?.path) ?? trimmed;
  return {
    path: basePath,
    parent: text(result?.parent),
    roots: toDirectoryChoices(result?.roots),
    directories: toDirectoryChoices(result?.directories ?? result?.entries),
  };
}

export async function pickLocalFolder(params: WorkspacePickLocalFolderParams = {}): Promise<WorkspacePickLocalFolderResult> {
  const request: Record<string, unknown> = {};
  const title = text(params.title);
  if (title) request.title = title;
  const initialPath = text(params.initialPath);
  if (initialPath) request.initialPath = initialPath;
  const result = await wsInvoke<Record<string, unknown>>(WORKSPACE_PICK_LOCAL_FOLDER_COMMAND, request, { timeoutMs: 0 });
  const path = text(result?.path);
  const cancelled = result?.cancelled === true || (path === null && !text(result?.error));
  const error = text(result?.error);
  return {
    path,
    cancelled,
    ...(error ? { error } : {}),
  };
}

export async function listGithubRepositories(): Promise<PickerRepository[]> {
  const result = await wsInvoke<{ repositories?: unknown }>('list_repositories', {}, { timeoutMs: 20000 });
  const rows = Array.isArray(result?.repositories) ? result.repositories : [];
  const repositories: PickerRepository[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const record = row as Record<string, unknown>;
    const owner = text(record.owner);
    const name = text(record.name);
    const fullName = text(record.fullName) ?? (owner && name ? `${owner}/${name}` : null);
    if (!fullName) continue;
    const [fallbackOwner, fallbackName] = fullName.split('/');
    repositories.push({
      id: text(record.id) ?? fullName,
      fullName,
      name: name ?? fallbackName ?? fullName,
      owner: owner ?? fallbackOwner ?? '',
      description: typeof record.description === 'string' ? record.description : null,
      defaultBranch: text(record.defaultBranch) ?? text(record.default_branch) ?? 'main',
      isPrivate: record.isPrivate === true || record.private === true,
    });
  }
  return repositories;
}

export async function detectGithubAccount(): Promise<boolean> {
  try {
    const result = await wsInvoke<unknown>('list_accounts', {}, { timeoutMs: 5000 });
    const rows = Array.isArray(result)
      ? result
      : result && typeof result === 'object' && Array.isArray((result as { accounts?: unknown }).accounts)
        ? (result as { accounts: unknown[] }).accounts
        : [];
    return rows.some((row) => {
      if (!row || typeof row !== 'object') return false;
      const kind = (row as { kind?: unknown }).kind;
      return kind === 'github' || kind === 'github_enterprise_server';
    });
  } catch {
    return false;
  }
}

export function prepareSettingsTab(tab: string): void {
  try {
    window.localStorage.setItem(WORKSPACE_PICKER_SETTINGS_TAB_KEY, tab);
  } catch {
    // Storage may be unavailable in restricted webviews; the settings modal still opens.
  }
  try {
    window.dispatchEvent(new CustomEvent(WORKSPACE_PICKER_SETTINGS_EVENT, { detail: tab }));
  } catch {
    // CustomEvent dispatch is best-effort while the settings modal mounts.
  }
}
