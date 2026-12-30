import { useCallback, useEffect, useMemo, useState } from 'react';
import type { WorkspaceFileEntry, WorkspaceListFilesResult } from '@shared/domain/workspaces';
import { listWorkspaceDirectory, useWorkspaceStore } from '@/stores/workspaceStore';
import { resolveMentionWorkspaceId, selectRecentWorkspaceId } from '@/stores/workspaceStore';
import { useSessionStore } from '@/stores/sessionStore';
import type { ComposerMentionItem } from './types';

export const MENTION_MAX_DEPTH = 20;
export const MENTION_MAX_ITEMS = 20000;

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

export interface WorkspaceDirectoryListing extends Partial<WorkspaceListFilesResult> {
  recursive?: boolean;
  truncated?: boolean;
}

export type WorkspaceDirectoryLoader = (workspaceId: string, path?: string) => Promise<WorkspaceDirectoryListing>;

interface MentionLoadState {
  key: string | null;
  items: ComposerMentionItem[];
  error: string | null;
}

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
    const byLabel = left.label.localeCompare(right.label, undefined, { sensitivity: 'base' });
    if (byLabel !== 0) return byLabel;
    const byPath = (left.path ?? '').localeCompare(right.path ?? '');
    if (byPath !== 0) return byPath;
    return left.id.localeCompare(right.id);
  });
}

export async function loadWorkspaceDirectoryRecursive(
  workspaceId: string,
  path = '',
): Promise<WorkspaceDirectoryListing> {
  const result = await listWorkspaceDirectory(workspaceId, path, { recursive: true });
  return { ...result, recursive: true };
}

export async function collectWorkspaceMentionItems(
  workspaceId: string,
  options: { maxDepth?: number; maxItems?: number; loader?: WorkspaceDirectoryLoader } = {},
): Promise<ComposerMentionItem[]> {
  const maxDepth = Math.max(1, Math.trunc(options.maxDepth ?? MENTION_MAX_DEPTH));
  const maxItems = Math.max(1, Math.trunc(options.maxItems ?? MENTION_MAX_ITEMS));
  const loader = options.loader ?? loadWorkspaceDirectoryRecursive;
  const items: ComposerMentionItem[] = [];
  const seen = new Set<string>();
  const visited = new Set<string>();
  let queue: Array<{ path: string; depth: number }> = [{ path: '', depth: 0 }];
  let truncated = false;

  while (queue.length > 0 && !truncated) {
    const next: Array<{ path: string; depth: number }> = [];
    for (const directory of queue) {
      if (visited.has(directory.path)) continue;
      visited.add(directory.path);
      let result: WorkspaceDirectoryListing;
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
        if (items.length >= maxItems) {
          truncated = true;
          break;
        }
        seen.add(item.id);
        items.push(item);
        if (item.kind === 'folder' && result?.recursive !== true && directory.depth + 1 < maxDepth) {
          next.push({ path: item.path ?? '', depth: directory.depth + 1 });
        }
      }
      if (truncated) break;
    }
    queue = next;
  }

  return sortMentionItems(items);
}

export function useMentionItems(options: UseMentionItemsOptions = {}): UseMentionItemsResult {
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const recentWorkspaceId = useWorkspaceStore((state) => selectRecentWorkspaceId(state));
  const sessionWorkspaceId = useSessionStore((state) => state.activeWorkspaceId);
  const workspaceId = resolveMentionWorkspaceId({
    explicitWorkspaceId: options.workspaceId,
    sessionWorkspaceId,
    activeWorkspaceId,
    recentWorkspaceId,
  });
  const kind = options.kind ?? 'all';
  const maxDepth = options.maxDepth ?? MENTION_MAX_DEPTH;
  const enabled = options.enabled !== false && Boolean(workspaceId);
  const [state, setState] = useState<MentionLoadState>({ key: null, items: [], error: null });
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = enabled && workspaceId ? `${workspaceId}\u0000${maxDepth}\u0000${reloadToken}` : '';
  const loaded = enabled && state.key === requestKey;
  const loading = enabled && !loaded;

  useEffect(() => {
    if (!enabled || !workspaceId) {
      setState((previous) => (previous.key === null && previous.items.length === 0 ? previous : { key: null, items: [], error: null }));
      return;
    }
    let cancelled = false;
    collectWorkspaceMentionItems(workspaceId, { maxDepth })
      .then((loadedItems) => {
        if (cancelled) return;
        setState({ key: requestKey, items: loadedItems, error: null });
      })
      .catch((loadError) => {
        if (cancelled) return;
        const message =
          loadError instanceof Error && loadError.message.trim().length > 0
            ? loadError.message
            : 'Could not load workspace files.';
        setState({ key: requestKey, items: [], error: message });
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, workspaceId, maxDepth, reloadToken, requestKey]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);
  const visibleItems = loaded ? state.items : [];
  const filteredItems = useMemo(
    () => (kind === 'all' ? visibleItems : visibleItems.filter((item) => item.kind === kind)),
    [visibleItems, kind],
  );

  return { items: filteredItems, loading, error: loaded ? state.error : null, reload };
}
