import { useEffect, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { getAncestorFolderPaths, type FileTreeNode } from '@shared/domain/files';
import { ChevronRightIcon, FileIcon, FolderIcon } from './icons';

export interface FileTreeProps {
  nodes: FileTreeNode[];
  selectedPath?: string;
  onSelect?: (node: FileTreeNode) => void;
}

export function FileTree({ nodes, selectedPath, onSelect }: FileTreeProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!selectedPath) return;
    const ancestors = getAncestorFolderPaths(selectedPath);
    if (ancestors.length === 0) return;
    setExpanded((previous) => {
      if (ancestors.every((path) => previous.has(path))) return previous;
      const next = new Set(previous);
      for (const path of ancestors) next.add(path);
      return next;
    });
  }, [selectedPath]);

  const toggleFolder = (path: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const renderNodes = (entries: FileTreeNode[], depth: number) => (
    <ul role={depth === 0 ? 'tree' : 'group'} aria-label={depth === 0 ? 'Files' : undefined} className="m-0 list-none px-0 py-px">
      {entries.map((node) => (
        <FileTreeItem
          key={`${node.type}:${node.path}`}
          node={node}
          depth={depth}
          expanded={expanded}
          selectedPath={selectedPath}
          onToggle={toggleFolder}
          onSelect={onSelect}
        >
          {node.children && node.children.length > 0 && expanded.has(node.path)
            ? renderNodes(node.children, depth + 1)
            : null}
        </FileTreeItem>
      ))}
    </ul>
  );

  if (!nodes.length) {
    return <div className="px-3 py-4 text-muted">No results found</div>;
  }

  return <div className="min-h-0 flex-1 overflow-auto">{renderNodes(nodes, 0)}</div>;
}

interface FileTreeItemProps {
  node: FileTreeNode;
  depth: number;
  expanded: Set<string>;
  selectedPath?: string;
  onToggle: (path: string) => void;
  onSelect?: (node: FileTreeNode) => void;
  children: ReactNode;
}

function FileTreeItem({ node, depth, expanded, selectedPath, onToggle, onSelect, children }: FileTreeItemProps) {
  const isFolder = node.type === 'folder';
  const isExpanded = isFolder && expanded.has(node.path);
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
