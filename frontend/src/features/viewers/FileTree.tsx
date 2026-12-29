import { useEffect, useState, type ReactNode } from 'react';
import { pathAncestorDirectories, type FileTreeNode } from '@shared/domain/files';
import { cx } from '@/lib/utils';
import { ChevronIcon, FileIcon, FolderIcon } from './viewerIcons';

export interface FileTreeProps {
  nodes: readonly FileTreeNode[];
  selectedPath?: string;
  onSelect?: (path: string, node: FileTreeNode) => void;
  defaultExpandedPaths?: readonly string[];
  emptyLabel?: string;
  className?: string;
  ariaLabel?: string;
}

function initialExpandedPaths(selectedPath: string | undefined, defaults: readonly string[] | undefined): Set<string> {
  const expanded = new Set<string>(defaults ?? []);
  if (selectedPath) {
    for (const ancestor of pathAncestorDirectories(selectedPath)) expanded.add(ancestor);
  }
  return expanded;
}

export function FileTree({
  nodes,
  selectedPath,
  onSelect,
  defaultExpandedPaths,
  emptyLabel = 'No files found',
  className,
  ariaLabel = 'Files',
}: FileTreeProps) {
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() =>
    initialExpandedPaths(selectedPath, defaultExpandedPaths),
  );

  useEffect(() => {
    if (!selectedPath) return;
    const ancestors = pathAncestorDirectories(selectedPath);
    if (ancestors.length === 0) return;
    setExpandedPaths((previous) => {
      if (ancestors.every((ancestor) => previous.has(ancestor))) return previous;
      const next = new Set(previous);
      for (const ancestor of ancestors) next.add(ancestor);
      return next;
    });
  }, [selectedPath]);

  const toggle = (path: string): void => {
    setExpandedPaths((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const renderNodes = (entries: readonly FileTreeNode[], depth: number): ReactNode =>
    entries.map((node) => {
      const isDirectory = node.kind === 'directory';
      const hasChildren = isDirectory && Boolean(node.children && node.children.length > 0);
      const isExpanded = isDirectory && expandedPaths.has(node.path);
      const isSelected = node.path === selectedPath;
      return (
        <li
          key={node.path}
          role="treeitem"
          aria-expanded={isDirectory ? isExpanded : undefined}
          aria-selected={isSelected}
          className="fv-tree__item"
        >
          <div
            className={cx(
              'fv-tree__row',
              isDirectory && 'is-directory',
              isSelected && 'is-selected',
              !hasChildren && isDirectory && 'is-empty-directory',
            )}
            style={{ paddingLeft: `${depth * 14 + 6}px` }}
          >
            {hasChildren ? (
              <button
                type="button"
                className="fv-tree__chevron"
                aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
                onClick={(event) => {
                  event.stopPropagation();
                  toggle(node.path);
                }}
              >
                <ChevronIcon expanded={isExpanded} size={12} />
              </button>
            ) : (
              <span className="fv-tree__chevron fv-tree__chevron--placeholder" aria-hidden="true" />
            )}
            <button
              type="button"
              className="fv-tree__label"
              title={node.path}
              onClick={() => {
                if (isDirectory) toggle(node.path);
                onSelect?.(node.path, node);
              }}
            >
              <span className="fv-tree__icon">
                {isDirectory ? <FolderIcon open={isExpanded} size={14} /> : <FileIcon size={14} />}
              </span>
              <span className="fv-tree__name">{node.name}</span>
            </button>
          </div>
          {isDirectory && isExpanded && hasChildren ? (
            <ul role="group" className="fv-tree__children">
              {renderNodes(node.children ?? [], depth + 1)}
            </ul>
          ) : null}
        </li>
      );
    });

  return (
    <div className={cx('fv-tree', className)}>
      {nodes.length === 0 ? (
        <div className="fv-tree__empty">{emptyLabel}</div>
      ) : (
        <ul role="tree" aria-label={ariaLabel} className="fv-tree__list">
          {renderNodes(nodes, 0)}
        </ul>
      )}
    </div>
  );
}
