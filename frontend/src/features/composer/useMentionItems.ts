import { useCallback, useEffect, useMemo, useState } from 'react';
import type { WorkspaceFileEntry, WorkspaceListFilesResult } from '@shared/domain/workspaces';
import { listWorkspaceDirectory, useWorkspaceStore } from '@/stores/workspaceStore';
import type { ComposerMentionItem } from './types';

export const MENTION_MAX_DEPTH = 3;

export type MentionItemKindFilter = 'file' | 'folder' | 'all';

export interface UseMentionItemsOptions {
  workspaceId?: string | null;
  kind?: MentionItemKindFilter;
  maxDepth?: number;
  enabled?: boolean;
}

export interface UseMentionItemsResult {
  items: ComposerMentionItem[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export type WorkspaceDirectoryLoader = (workspaceId: string, path?: string) => Promise<Partial<WorkspaceListFilesResult>>;

function dirnameOf(relPath: string): string {
  const index = relPath.lastIndexOf('/');
  return index < 0 ? '' : relPath.slice(0, index);
}

export function workspaceEntryToMentionItem(entry: WorkspaceFileEntry): ComposerMentionItem {
  const isFolder = entry.kind === 'directory';
  const path = (entry.path || entry.name).replace(/\\/g, '/').replace(/^\/+/, '');
  const parentPath = dirnameOf(path);
  return {
    id: `${isFolder ? 'folder' : 'file'}:${path}`,
    label: entry.name,
    description: path,
    kind: isFolder ? 'folder' : 'file',
    path,
    parentPath,
  };
}

export function sortMentionItems(items: ComposerMentionItem[]): ComposerMentionItem[] {
  return [...items].sort((left, right) => {
    const leftFolder = left.kind === 'folder' ? 0 : 1;
    const rightFolder = right.kind === 'folder' ? 0 : 1;
    if (leftFolder !== rightFolder) return leftFolder - rightFolder;
    return left.label.localeCompare(right.label, undefined, { sensitivity: 'base' });
  });
}

export async function collectWorkspaceMentionItems(
  workspaceId: string,
  options: { maxDepth?: number; loader?: WorkspaceDirectoryLoader } = {},
): Promise<ComposerMentionItem[]> {
  const maxDepth = Math.max(1, Math.trunc(options.maxDepth ?? MENTION_MAX_DEPTH));
  const loader = options.loader ?? listWorkspaceDirectory;
  const items: ComposerMentionItem[] = [];
  const seen = new Set<string>();
  const visited = new Set<string>();
  let queue: Array<{ path: string; depth: number }> = [{ path: '', depth: 0 }];

  while (queue.length > 0) {
    const next: Array<{ path: string; depth: number }> = [];
    for (const directory of queue) {
      if (visited.has(directory.path)) continue;
      visited.add(directory.path);
      let result: Partial<WorkspaceListFilesResult>;
      try {
        result = await loader(workspaceId, directory.path);
      } catch (error) {
        if (directory.depth === 0) throw error;
        continue;
      }
      const entries = Array.isArray(result?.entries) ? result.entries : [];
      for (const entry of entries) {
        const item = workspaceEntryToMentionItem(entry);
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        items.push(item);
        if (item.kind === 'folder' && directory.depth + 1 < maxDepth) {
          next.push({ path: item.path ?? '', depth: directory.depth + 1 });
        }
      }
    }
    queue = next;
  }

  return sortMentionItems(items);
}

export function useMentionItems(options: UseMentionItemsOptions = {}): UseMentionItemsResult {
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const workspaceId = options.workspaceId === undefined ? activeWorkspaceId : options.workspaceId;
  const kind = options.kind ?? 'all';
  const maxDepth = options.maxDepth ?? MENTION_MAX_DEPTH;
  const enabled = options.enabled !== false && Boolean(workspaceId);
  const [items, setItems] = useState<ComposerMentionItem[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!enabled || !workspaceId) {
      setItems([]);
      setLoading(false);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    collectWorkspaceMentionItems(workspaceId, { maxDepth })
      .then((loaded) => {
        if (cancelled) return;
        setItems(loaded);
        setLoading(false);
      })
      .catch((loadError) => {
        if (cancelled) return;
        setItems([]);
        setError(loadError instanceof Error && loadError.message.trim().length > 0 ? loadError.message : 'Could not load workspace files.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, workspaceId, maxDepth, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);
  const filteredItems = useMemo(
    () => (kind === 'all' ? items : items.filter((item) => item.kind === kind)),
    [items, kind],
  );

  return { items: filteredItems, loading, error, reload };
}
