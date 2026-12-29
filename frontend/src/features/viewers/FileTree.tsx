import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { getAncestorFolderPaths, type FileTreeNode } from '@shared/domain/files';
import type { WorkspaceFileEntry } from '@shared/domain/workspaces';
import { ChevronRightIcon, FileIcon, FolderIcon } from './icons';
import { errorMessage, listWorkspaceFiles } from './workspaceFiles';

export interface FileTreeProps {
  nodes?: FileTreeNode[];
  selectedPath?: string;
  onSelect?: (node: FileTreeNode) => void;
  workspaceId?: string | null;
  emptyMessage?: string;
}

function entryToNode(entry: WorkspaceFileEntry): FileTreeNode {
  return {
    name: entry.name,
    path: entry.path,
    type: entry.kind === 'directory' ? 'folder' : 'file',
    ...(typeof entry.size === 'number' ? { size: entry.size } : {}),
  };
}

export function FileTree({ nodes, selectedPath, onSelect, workspaceId, emptyMessage }: FileTreeProps) {
  const controlled = nodes !== undefined;
  const remote = Boolean(workspaceId) && !controlled;
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [remoteChildren, setRemoteChildren] = useState<Record<string, FileTreeNode[]>>({});
  const [loadedFolders, setLoadedFolders] = useState<Set<string>>(() => new Set());
  const [loadingFolders, setLoadingFolders] = useState<Set<string>>(() => new Set());
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [failedFolder, setFailedFolder] = useState<string | null>(null);
  const generationRef = useRef(0);
  const loadedRef = useRef<Set<string>>(new Set());
  const loadingRef = useRef<Set<string>>(new Set());

  const loadFolder = useCallback(
    async (folder: string) => {
      if (!workspaceId) return;
      if (loadedRef.current.has(folder) || loadingRef.current.has(folder)) return;
      const generation = generationRef.current;
      loadingRef.current.add(folder);
      setLoadingFolders((previous) => new Set(previous).add(folder));
      try {
        const result = await listWorkspaceFiles(workspaceId, folder);
        if (generation !== generationRef.current) return;
        loadedRef.current.add(folder);
        setLoadedFolders((previous) => new Set(previous).add(folder));
        setRemoteChildren((previous) => ({
          ...previous,
          [folder]: result.entries.map(entryToNode),
        }));
        setRemoteError(null);
        setFailedFolder(null);
      } catch (error) {
        if (generation !== generationRef.current) return;
        loadedRef.current.delete(folder);
        setRemoteError(errorMessage(error));
        setFailedFolder(folder);
      } finally {
        loadingRef.current.delete(folder);
        if (generation === generationRef.current) {
          setLoadingFolders((previous) => {
            if (!previous.has(folder)) return previous;
            const next = new Set(previous);
            next.delete(folder);
            return next;
          });
        }
      }
    },
    [workspaceId],
  );

  useEffect(() => {
    generationRef.current += 1;
    loadedRef.current = new Set();
    loadingRef.current = new Set();
    setExpanded(new Set());
    setRemoteChildren({});
    setLoadedFolders(new Set());
    setLoadingFolders(new Set());
    setRemoteError(null);
    setFailedFolder(null);
    if (workspaceId && !controlled) void loadFolder('');
  }, [workspaceId, controlled, loadFolder]);

  useEffect(() => {
    if (!selectedPath) return;
    const ancestors = getAncestorFolderPaths(selectedPath);
    setExpanded((previous) => {
      if (ancestors.every((path) => previous.has(path))) return previous;
      const next = new Set(previous);
      for (const path of ancestors) next.add(path);
      return next;
    });
    if (!remote) return;
    let cancelled = false;
    const pending = ['', ...ancestors];
    (async () => {
      for (const folder of pending) {
        if (cancelled) return;
        await loadFolder(folder);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedPath, remote, loadFolder]);

  const toggleFolder = (path: string) => {
    const isExpanded = expanded.has(path);
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
    if (remote && !isExpanded) void loadFolder(path);
  };

  const renderNodes = (entries: FileTreeNode[], depth: number) => (
    <ul role={depth === 0 ? 'tree' : 'group'} aria-label={depth === 0 ? 'Files' : undefined} className="m-0 list-none px-0 py-px">
      {entries.map((node) => {
        const isFolder = node.type === 'folder';
        const isExpanded = isFolder && expanded.has(node.path);
        const children = remote ? remoteChildren[node.path] : node.children;
        const childLoading = remote && isExpanded && loadingFolders.has(node.path);
        return (
          <FileTreeItem
            key={`${node.type}:${node.path}`}
            node={node}
            depth={depth}
            isExpanded={isExpanded}
            selectedPath={selectedPath}
            onToggle={toggleFolder}
            onSelect={onSelect}
          >
            {childLoading ? (
              <div
                className="py-1 text-caption text-muted"
                style={{ paddingLeft: (depth + 1) * 16 + 28 }}
                data-testid="file-tree-loading-folder"
              >
                Loading…
              </div>
            ) : children && children.length > 0 && isExpanded ? (
              renderNodes(children, depth + 1)
            ) : null}
          </FileTreeItem>
        );
      })}
    </ul>
  );

  if (!remote && !controlled) {
    return (
      <div className="px-3 py-4 text-muted" data-testid="file-tree-empty">
        Select a workspace to browse files.
      </div>
    );
  }

  const rootNodes = remote ? remoteChildren[''] ?? [] : nodes ?? [];
  const rootLoading = remote && loadingFolders.has('') && !loadedFolders.has('');
  const rootFailed = remote && Boolean(remoteError) && !loadedFolders.has('');

  if (rootLoading && rootNodes.length === 0) {
    return (
      <div className="px-3 py-4 text-muted" data-testid="file-tree-loading">
        Loading files…
      </div>
    );
  }

  if (rootFailed) {
    return (
      <div className="flex flex-col items-start gap-2 px-3 py-4" data-testid="file-tree-error">
        <span className="text-body-small text-default">{remoteError}</span>
        <button
          type="button"
          onClick={() => {
            setRemoteError(null);
            void loadFolder('');
          }}
          className="inline-flex h-6 items-center rounded-small border border-button-default-rest bg-button-default-rest px-2 text-body-small text-button-default-rest hover:bg-button-default-hover"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!rootNodes.length) {
    return (
      <div className="px-3 py-4 text-muted" data-testid="file-tree-empty">
        {remote ? emptyMessage ?? 'No files found' : 'No results found'}
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      {remote && remoteError && failedFolder !== null ? (
        <div
          className="flex items-center justify-between gap-2 border-b border-muted px-2 py-1 text-caption text-default"
          role="alert"
          data-testid="file-tree-folder-error"
        >
          <span className="min-w-0 truncate">{remoteError}</span>
          <button
            type="button"
            onClick={() => {
              setRemoteError(null);
              void loadFolder(failedFolder);
            }}
            className="shrink-0 rounded-small border border-button-default-rest px-1.5 text-caption text-default hover:bg-control-transparent-hover"
          >
            Retry
          </button>
        </div>
      ) : null}
      {renderNodes(rootNodes, 0)}
    </div>
  );
}

interface FileTreeItemProps {
  node: FileTreeNode;
  depth: number;
  isExpanded: boolean;
  selectedPath?: string;
  onToggle: (path: string) => void;
  onSelect?: (node: FileTreeNode) => void;
  children: ReactNode;
}

function FileTreeItem({ node, depth, isExpanded, selectedPath, onToggle, onSelect, children }: FileTreeItemProps) {
  const isFolder = node.type === 'folder';
  const isSelected = selectedPath === node.path;

  const handleActivate = () => {
    if (isFolder) onToggle(node.path);
    onSelect?.(node);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleActivate();
    } else if (event.key === 'ArrowRight' && isFolder && !isExpanded) {
      event.preventDefault();
      onToggle(node.path);
    } else if (event.key === 'ArrowLeft' && isFolder && isExpanded) {
      event.preventDefault();
      onToggle(node.path);
    }
  };

  const rowClass = [
    'group relative flex w-full cursor-default items-center rounded-[6px] py-1 pr-2 text-left text-body-medium text-default',
    'hover:bg-control-transparent-hover data-[current=true]:bg-control-transparent-selected',
    'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default',
  ].join(' ');

  return (
    <li role="none">
      <div
        role="treeitem"
        aria-level={depth + 1}
        aria-expanded={isFolder ? isExpanded : undefined}
        aria-selected={isSelected}
        data-current={isSelected ? 'true' : undefined}
        data-file-path={node.path}
        tabIndex={isSelected ? 0 : -1}
        className={rowClass}
        style={{ paddingLeft: depth * 16 + 8 }}
        onClick={handleActivate}
        onKeyDown={handleKeyDown}
      >
        <span
          className="flex size-4 shrink-0 items-center justify-center text-muted"
          data-tree-chevron=""
          aria-hidden="true"
        >
          {isFolder ? (
            <ChevronRightIcon
              size={14}
              style={{ transform: isExpanded ? 'rotate(90deg)' : undefined }}
            />
          ) : null}
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="flex size-4 shrink-0 items-center justify-center text-muted" aria-hidden="true">
            {isFolder ? <FolderIcon size={14} /> : <FileIcon size={14} />}
          </span>
          <span className="min-w-0 flex-1 truncate">{node.name}</span>
        </span>
      </div>
      {children}
    </li>
  );
}
