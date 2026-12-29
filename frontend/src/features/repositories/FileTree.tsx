import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { RepositoryTreeNode } from '@shared/domain/repositories';
import { collectRepositoryTreeFiles } from '@shared/domain/repositories';
import { repoCodeHref } from './paths';

export interface FileTreeProps {
  nodes: RepositoryTreeNode[];
  owner?: string;
  name?: string;
  ref?: string;
  defaultBranch?: string;
  selectedPath?: string;
  onSelect?: (path: string) => void;
}

function filterNodes(nodes: RepositoryTreeNode[], needle: string): RepositoryTreeNode[] {
  const result: RepositoryTreeNode[] = [];
  for (const node of nodes) {
    const matchesSelf = node.name.toLowerCase().includes(needle) || node.path.toLowerCase().includes(needle);
    if (node.kind === 'file') {
      if (matchesSelf) result.push(node);
      continue;
    }
    const filteredChildren = filterNodes(node.children ?? [], needle);
    if (matchesSelf) {
      result.push(node);
    } else if (filteredChildren.length > 0) {
      result.push({ ...node, children: filteredChildren });
    }
  }
  return result;
}

export function FileTree({ nodes, owner, name, ref, defaultBranch, selectedPath, onSelect }: FileTreeProps) {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const totalFiles = useMemo(() => collectRepositoryTreeFiles(nodes).length, [nodes]);
  const needle = query.trim().toLowerCase();
  const visibleNodes = useMemo(() => (needle ? filterNodes(nodes, needle) : nodes), [nodes, needle]);

  const toggleDirectory = (path: string) => {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const renderNodes = (list: RepositoryTreeNode[], depth: number) =>
    list.map((node) => {
      const padding = { paddingLeft: `${8 + depth * 14}px` };
      if (node.kind === 'directory') {
        const isCollapsed = !needle && collapsed.has(node.path);
        return (
          <li key={node.path} className="repo-tree-item">
            <button
              type="button"
              className="repo-tree-row repo-tree-row--dir"
              style={padding}
              aria-expanded={!isCollapsed}
              onClick={() => toggleDirectory(node.path)}
            >
              <span className="repo-tree-chevron" aria-hidden="true">
                {isCollapsed ? '▸' : '▾'}
              </span>
              <span className="repo-tree-glyph" aria-hidden="true">
                ▣
              </span>
              <span className="repo-tree-label">{node.name}</span>
            </button>
            {isCollapsed ? null : <ul className="repo-tree-list">{renderNodes(node.children ?? [], depth + 1)}</ul>}
          </li>
        );
      }
      const isSelected = selectedPath === node.path;
      const rowClass = `repo-tree-row repo-tree-row--file${isSelected ? ' is-selected' : ''}`;
      const content = (
        <>
          <span className="repo-tree-chevron" aria-hidden="true" />
          <span className="repo-tree-glyph" aria-hidden="true">
            ▢
          </span>
          <span className="repo-tree-label">{node.name}</span>
          {node.size !== undefined ? <span className="repo-tree-size">{node.size} B</span> : null}
        </>
      );
      if (onSelect) {
        return (
          <li key={node.path} className="repo-tree-item">
            <button
              type="button"
              className={rowClass}
              style={padding}
              aria-current={isSelected ? 'true' : undefined}
              onClick={() => onSelect(node.path)}
            >
              {content}
            </button>
          </li>
        );
      }
      return (
        <li key={node.path} className="repo-tree-item">
          <Link
            to={repoCodeHref(owner ?? '', name ?? '', node.path, ref, defaultBranch)}
            className={rowClass}
            style={padding}
            aria-current={isSelected ? 'true' : undefined}
          >
            {content}
          </Link>
        </li>
      );
    });

  return (
    <div className="repo-tree">
      <div className="repo-tree-search">
        <input
          type="search"
          className="ui-input"
          placeholder="Search files and folders"
          aria-label="Search files and folders"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="repo-tree-meta">
        <span>{totalFiles} files</span>
        {needle ? <span className="subtle">filtered</span> : null}
      </div>
      {nodes.length === 0 ? (
        <div className="repo-tree-note">This repository is empty</div>
      ) : visibleNodes.length === 0 ? (
        <div className="repo-tree-note">No files match "{query.trim()}"</div>
      ) : (
        <ul className="repo-tree-list repo-tree-list--root">{renderNodes(visibleNodes, 0)}</ul>
      )}
    </div>
  );
}
