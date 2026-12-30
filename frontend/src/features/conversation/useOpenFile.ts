import { useCallback, useRef, useState } from 'react';
import { wsInvoke } from '@/protocol/client';
import { workspaceStore } from '@/stores/workspaceStore';

export const OPEN_FILE_EVENT = 'copilot:open-file';

export interface OpenFileOptions {
  line?: number;
  preview?: boolean;
}

export interface OpenFileEventDetail {
  path: string;
  line?: number;
  preview: boolean;
}

export interface OpenFileResult {
  ok: boolean;
  path: string;
  line?: number;
  preview: boolean;
  via: 'workspace-read' | 'event';
  error?: string;
}

export type OpenFileStatus = 'idle' | 'opening' | 'opened' | 'failed';

export interface UseOpenFileResult {
  openFile: (path: string, options?: OpenFileOptions) => Promise<OpenFileResult>;
  status: OpenFileStatus;
  error: string | null;
  lastResult: OpenFileResult | null;
}

const READ_COMMANDS = [
  'workspaces.read_file',
  'read_workspace_file',
  'read_file',
  'read_workspace_file_by_path',
] as const;

function isUnknownCommandError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (code === 'unknown_command' || code === 'command_not_found') return true;
  return typeof message === 'string' && /unknown command|not implemented/i.test(message);
}

function errorText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return 'Something went wrong.';
}

function dispatchOpenFile(detail: OpenFileEventDetail): boolean {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return false;
  window.dispatchEvent(new CustomEvent<OpenFileEventDetail>(OPEN_FILE_EVENT, { detail }));
  return true;
}

async function verifyWorkspaceRead(path: string, options?: OpenFileOptions): Promise<void> {
  const workspaceId = workspaceStore.getState().activeWorkspaceId;
  const params: Record<string, unknown> = { path };
  if (workspaceId) {
    params.workspaceId = workspaceId;
    params.workspace_id = workspaceId;
    params.id = workspaceId;
  }
  if (typeof options?.line === 'number' && options.line > 0) params.line = options.line;

  let lastError: unknown = null;
  for (const command of READ_COMMANDS) {
    try {
      const result = await wsInvoke<unknown>(command, params);
      if (result !== null && result !== undefined) return;
      throw new Error('File not found.');
    } catch (error) {
      lastError = error;
      if (!isUnknownCommandError(error)) throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('File commands are unavailable.');
}

export function useOpenFile(): UseOpenFileResult {
  const [status, setStatus] = useState<OpenFileStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<OpenFileResult | null>(null);
  const requestId = useRef(0);

  const openFile = useCallback(async (rawPath: string, options?: OpenFileOptions): Promise<OpenFileResult> => {
    const path = rawPath.trim();
    const preview = options?.preview === true;
    const line = typeof options?.line === 'number' && options.line > 0 ? options.line : undefined;
    const current = ++requestId.current;

    if (!path) {
      const failure: OpenFileResult = { ok: false, path, preview, via: 'event', error: 'No file path.' };
      setStatus('failed');
      setError(failure.error ?? null);
      setLastResult(failure);
      return failure;
    }

    setStatus('opening');
    setError(null);
    dispatchOpenFile({ path, ...(line !== undefined ? { line } : {}), preview });

    try {
      await verifyWorkspaceRead(path, { line, preview });
      const success: OpenFileResult = { ok: true, path, ...(line !== undefined ? { line } : {}), preview, via: 'workspace-read' };
      if (current === requestId.current) {
        setStatus('opened');
        setLastResult(success);
      }
      return success;
    } catch (cause) {
      const failure: OpenFileResult = {
        ok: false,
        path,
        ...(line !== undefined ? { line } : {}),
        preview,
        via: 'event',
        error: errorText(cause),
      };
      if (current === requestId.current) {
        setStatus('failed');
        setError(failure.error ?? null);
        setLastResult(failure);
      }
      return failure;
    }
  }, []);

  return { openFile, status, error, lastResult };
}
