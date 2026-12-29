import { useEffect, useMemo, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { buildFileTree, getAncestorFolderPaths, type FileTreeNode } from '@shared/domain/files';
import { ChevronRightIcon, FileIcon, FolderIcon, SearchIcon } from './icons';

export interface DirectoryPickerProps {
  value?: string;
  onChange?: (path: string) => void;
  nodes?: FileTreeNode[];
}

const DEFAULT_DIRECTORY_TREE = buildFileTree([
  'src/components/Button.tsx',
  'src/features/viewers/index.tsx',
  'src/App.tsx',
  'src/main.tsx',
  'docs/README.md',
  'public/favicon.png',
  'package.json',
  'README.md',
  'tsconfig.json',
]);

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

export function DirectoryPicker({ value, onChange, nodes }: DirectoryPickerProps) {
  const tree = useMemo(() => nodes ?? DEFAULT_DIRECTORY_TREE, [nodes]);
  const [query, setQuery] = useState('');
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

  const normalizedQuery = query.trim();
  const visibleNodes = useMemo(() => filterTree(tree, normalizedQuery), [tree, normalizedQuery]);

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
        const isExpanded = isFolder && (normalizedQuery.length > 0 || expanded.has(node.path));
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
            aria-expanded={visibleNodes.length > 0}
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
      <div
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
        data-testid="directory-picker-scroll-container"
      >
        {visibleNodes.length > 0 ? (
          renderNodes(visibleNodes, 0)
        ) : (
          <div className="px-3 py-4 text-center text-muted">
            {normalizedQuery ? 'No results found' : 'No files found'}
          </div>
        )}
      </div>
    </div>
  );
}
