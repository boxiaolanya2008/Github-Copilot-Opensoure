import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { getAncestorFolderPaths, type FileTreeNode } from '@shared/domain/files';
import type { WorkspacePickDirectoryResult } from '@shared/domain/workspaces';
import { ChevronRightIcon, FileIcon, FolderIcon, SearchIcon } from './icons';
import { ViewerButton } from './buttons';
import { errorMessage, openWorkspaceFolder, pickWorkspaceDirectory } from './workspaceFiles';

export interface DirectoryPickerProps {
  value?: string;
  onChange?: (path: string) => void;
  nodes?: FileTreeNode[];
  initialPath?: string;
  onOpenFolder?: (path: string) => void | Promise<void>;
}

function filterTree(nodes: FileTreeNode[], query: string): FileTreeNode[] {
  if (!query) return nodes;
  const lower = query.toLowerCase();
  const result: FileTreeNode[] = [];
  for (const node of nodes) {
    const matchedChildren = node.children ? filterTree(node.children, lower) : [];
    if (node.name.toLowerCase().includes(lower) || node.path.toLowerCase().includes(lower)) {
      result.push(node);
    } else if (matchedChildren.length > 0) {
      result.push({ ...node, children: matchedChildren });
    }
  }
  return result;
}

function ControlledTreePicker({
  value,
  onChange,
  nodes,
  query,
}: {
  value?: string;
  onChange?: (path: string) => void;
  nodes: FileTreeNode[];
  query: string;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(getAncestorFolderPaths(value ?? '')));

  useEffect(() => {
    if (!value) return;
    const ancestors = getAncestorFolderPaths(value);
    if (ancestors.length === 0) return;
    setExpanded((previous) => {
      if (ancestors.every((path) => previous.has(path))) return previous;
      const next = new Set(previous);
      for (const path of ancestors) next.add(path);
      return next;
    });
  }, [value]);

  const toggleFolder = (path: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const renderNodes = (entries: FileTreeNode[], depth: number) => (
    <ul
      role={depth === 0 ? 'tree' : 'group'}
      aria-label={depth === 0 ? 'Files' : undefined}
      className="m-0 list-none px-0 py-px"
    >
      {entries.map((node) => {
        const isFolder = node.type === 'folder';
        const isExpanded = isFolder && (query.length > 0 || expanded.has(node.path));
        const isSelected = value === node.path;
        return (
          <li role="none" key={`${node.type}:${node.path}`}>
            <div
              role="treeitem"
              aria-level={depth + 1}
              aria-expanded={isFolder ? isExpanded : undefined}
              aria-selected={isSelected}
              data-current={isSelected ? 'true' : undefined}
              data-file-path={node.path}
              title={node.path}
              tabIndex={isSelected ? 0 : -1}
              className="group relative flex w-full cursor-default items-center rounded-[6px] py-1 pr-2 text-left text-body-medium text-default hover:bg-control-transparent-hover data-[current=true]:bg-control-transparent-selected focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
              style={{ paddingLeft: depth * 16 + 8 }}
              onClick={() => {
                if (isFolder) toggleFolder(node.path);
                onChange?.(node.path);
              }}
              onKeyDown={(event: ReactKeyboardEvent<HTMLDivElement>) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  if (isFolder) toggleFolder(node.path);
                  onChange?.(node.path);
                }
              }}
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
            {isFolder && isExpanded && node.children && node.children.length > 0
              ? renderNodes(node.children, depth + 1)
              : null}
          </li>
        );
      })}
    </ul>
  );

  const visibleNodes = useMemo(() => filterTree(nodes, query), [nodes, query]);
  return (
    <div
      className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
      data-testid="directory-picker-scroll-container"
    >
      {visibleNodes.length > 0 ? (
        renderNodes(visibleNodes, 0)
      ) : (
        <div className="px-3 py-4 text-center text-muted">
          {query ? 'No results found' : 'No files found'}
        </div>
      )}
    </div>
  );
}

export function DirectoryPicker({ value, onChange, nodes, initialPath, onOpenFolder }: DirectoryPickerProps) {
  const [query, setQuery] = useState('');
  const controlled = nodes !== undefined;
  const [listing, setListing] = useState<WorkspacePickDirectoryResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pathInput, setPathInput] = useState(initialPath ?? value ?? '');
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const generationRef = useRef(0);
  const initialRequestRef = useRef(initialPath ?? value);

  const load = useCallback(async (target?: string) => {
    generationRef.current += 1;
    const generation = generationRef.current;
    setLoading(true);
    setError(null);
    setOpenError(null);
    try {
      const result = await pickWorkspaceDirectory(target);
      if (generation !== generationRef.current) return;
      setListing(result);
      setPathInput(result.path);
    } catch (err) {
      if (generation !== generationRef.current) return;
      setListing(null);
      setError(errorMessage(err));
    } finally {
      if (generation === generationRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (controlled) return;
    void load(initialPath ?? initialRequestRef.current);
  }, [controlled, initialPath, load]);

  const normalizedQuery = query.trim().toLowerCase();
  const visibleDirectories = useMemo(() => {
    const directories = listing?.directories ?? [];
    if (!normalizedQuery) return directories;
    return directories.filter(
      (entry) => entry.name.toLowerCase().includes(normalizedQuery) || entry.path.toLowerCase().includes(normalizedQuery),
    );
  }, [listing, normalizedQuery]);

  const handleOpenFolder = async () => {
    const target = (listing?.path ?? pathInput).trim();
    if (!target) return;
    setOpening(true);
    setOpenError(null);
    try {
      if (onOpenFolder) await onOpenFolder(target);
      else await openWorkspaceFolder(target);
      onChange?.(target);
    } catch (err) {
      setOpenError(errorMessage(err));
    } finally {
      setOpening(false);
    }
  };

  const handlePathKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void load(pathInput.trim() || undefined);
    }
  };

  const currentPath = listing?.path ?? pathInput;
  const hasListing = listing !== null;

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="directory-picker">
      <div className="shrink-0 px-1 pt-1 pb-1">
        <div className="relative flex items-center">
          <span className="pointer-events-none absolute left-2 flex items-center text-muted" aria-hidden="true">
            <SearchIcon size={14} />
          </span>
          <input
            type="search"
            role="combobox"
            aria-expanded={controlled ? (nodes?.length ?? 0) > 0 : visibleDirectories.length > 0}
            aria-label="Search and filter files"
            placeholder="Filter files..."
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="directory-picker-search w-full bg-default text-body-small"
          />
        </div>
      </div>
      {controlled ? (
        <ControlledTreePicker value={value} onChange={onChange} nodes={nodes} query={query.trim()} />
      ) : (
        <>
          <div className="flex shrink-0 items-center gap-1 border-b border-muted px-1 pb-1">
            <button
              type="button"
              aria-label="Parent folder"
              title="Parent folder"
              disabled={!listing?.parent || loading}
              onClick={() => {
                if (listing?.parent) void load(listing.parent);
              }}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronRightIcon size={14} style={{ transform: 'rotate(180deg)' }} />
            </button>
            <input
              type="text"
              aria-label="Folder path"
              placeholder="Enter folder path..."
              value={pathInput}
              onChange={(event) => setPathInput(event.target.value)}
              onKeyDown={handlePathKeyDown}
              spellCheck={false}
              autoComplete="off"
              className="directory-picker-path min-w-0 flex-1"
            />
            <ViewerButton
              aria-label="Go to folder"
              disabled={loading || !pathInput.trim()}
              onClick={() => void load(pathInput.trim() || undefined)}
            >
              Go
            </ViewerButton>
            <ViewerButton
              variant="primary"
              aria-label="Open folder"
              disabled={loading || opening || !currentPath.trim()}
              onClick={() => void handleOpenFolder()}
            >
              {opening ? 'Opening…' : 'Open folder'}
            </ViewerButton>
          </div>
          {listing && listing.roots.length > 0 ? (
            <div className="flex shrink-0 flex-wrap items-center gap-1 px-1 py-1" data-testid="directory-picker-roots">
              {listing.roots.map((root) => (
                <button
                  key={root.path}
                  type="button"
                  title={root.path}
                  disabled={loading}
                  onClick={() => void load(root.path)}
                  className={[
                    'inline-flex h-6 items-center rounded-small px-1.5 text-body-small',
                    listing.path === root.path
                      ? 'bg-control-transparent-selected text-default'
                      : 'text-muted hover:bg-control-transparent-hover hover:text-default',
                  ].join(' ')}
                >
                  {root.name}
                </button>
              ))}
            </div>
          ) : null}
          {error ? (
            <div
              className="flex shrink-0 items-center justify-between gap-2 border-b border-muted px-2 py-1 text-caption text-default"
              role="alert"
              data-testid="directory-picker-error"
            >
              <span className="min-w-0 truncate">{error}</span>
              <ViewerButton aria-label="Retry" onClick={() => void load(pathInput.trim() || undefined)}>
                Retry
              </ViewerButton>
            </div>
          ) : null}
          {openError ? (
            <div
              className="flex shrink-0 items-center gap-2 border-b border-muted px-2 py-1 text-caption text-default"
              role="alert"
              data-testid="directory-picker-open-error"
            >
              <span className="min-w-0 truncate">{openError}</span>
            </div>
          ) : null}
          <div
            className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
            data-testid="directory-picker-scroll-container"
          >
            {loading && !hasListing ? (
              <div className="px-3 py-4 text-center text-muted" data-testid="directory-picker-loading">
                Loading folders…
              </div>
            ) : !hasListing ? (
              <div className="px-3 py-4 text-center text-muted" data-testid="directory-picker-empty">
                {error ? 'Unable to list folders.' : 'Enter a folder path to browse.'}
              </div>
            ) : visibleDirectories.length === 0 ? (
              <div className="px-3 py-4 text-center text-muted" data-testid="directory-picker-empty">
                {normalizedQuery ? 'No results found' : 'No folders found'}
              </div>
            ) : (
              <ul role="listbox" aria-label="Folders" className="m-0 list-none px-0 py-px">
                {visibleDirectories.map((directory) => {
                  const selected = value === directory.path;
                  return (
                    <li role="none" key={directory.path}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        data-current={selected ? 'true' : undefined}
                        data-directory-path={directory.path}
                        title={directory.path}
                        className="group relative flex w-full cursor-default items-center gap-2 rounded-[6px] py-1 pr-2 pl-2 text-left text-body-medium text-default hover:bg-control-transparent-hover data-[current=true]:bg-control-transparent-selected focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
                        onClick={() => {
                          onChange?.(directory.path);
                          void load(directory.path);
                        }}
                      >
                        <span className="flex size-4 shrink-0 items-center justify-center text-muted" aria-hidden="true">
                          <FolderIcon size={14} />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{directory.name}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
