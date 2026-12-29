import { useCallback, useEffect, useState } from 'react';
import { wsInvoke } from '@/protocol/client';
import type { ComposerWorkspaceOption } from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return undefined;
}

function basename(pathValue: string): string {
  const parts = pathValue.split(/[\\/]/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : pathValue;
}

export function normalizeWorkspaceOptions(payload: unknown): ComposerWorkspaceOption[] {
  const list = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.workspaces)
      ? payload.workspaces
      : isRecord(payload) && Array.isArray(payload.items)
        ? payload.items
        : isRecord(payload) && isRecord(payload.data) && Array.isArray(payload.data.workspaces)
          ? payload.data.workspaces
          : [];
  const options: ComposerWorkspaceOption[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    if (!isRecord(entry)) continue;
    const id = readString(entry, ['id', 'workspaceId', 'workspace_id']);
    if (!id || seen.has(id)) continue;
    const pathValue = readString(entry, ['path', 'displayPath', 'display_path', 'workspacePath']);
    const name = readString(entry, ['name', 'title']) ?? (pathValue ? basename(pathValue) : id);
    seen.add(id);
    options.push(pathValue ? { id, name, path: pathValue } : { id, name });
  }
  return options;
}

export async function fetchWorkspaceOptions(): Promise<ComposerWorkspaceOption[]> {
  for (const command of ['list_workspaces', 'workspaces.list'] as const) {
    try {
      const response = await wsInvoke<unknown>(command, {}, { timeoutMs: 10000 });
      return normalizeWorkspaceOptions(response);
    } catch {
      // Try the next compatible command name.
    }
  }
  throw new Error('Could not load workspaces.');
}

export interface UseWorkspacesResult {
  workspaces: ComposerWorkspaceOption[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useWorkspaceOptions(enabled: boolean): UseWorkspacesResult {
  const [workspaces, setWorkspaces] = useState<ComposerWorkspaceOption[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchWorkspaceOptions()
      .then((options) => {
        if (cancelled) return;
        setWorkspaces(options);
        setLoading(false);
      })
      .catch((loadError) => {
        if (cancelled) return;
        setWorkspaces([]);
        setError(loadError instanceof Error && loadError.message.trim().length > 0 ? loadError.message : 'Could not load workspaces.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { workspaces, loading, error, reload };
}
