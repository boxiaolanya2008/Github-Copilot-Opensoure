import { useMemo, useState } from 'react';
import { ChevronRightIcon, FileIcon } from './icons';

export const MAX_DIRECTORY_TREE_ROWS = 18;

export interface DirectoryTreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children: DirectoryTreeNode[];
}

interface PendingEntry {
  name: string;
  explicitDir: boolean | null;
  trailingSlash: boolean;
  children: unknown;
  hasChildren: boolean;
}

const NAME_KEYS = ['name', 'path', 'filename', 'title', 'entry', 'file', 'relative_path', 'relativePath'];
const CHILD_KEYS = ['children', 'entries', 'items', 'files'];
const MAX_DEPTH = 32;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function splitSegments(raw: string): string[] {
  return raw
    .trim()
    .replace(/\\/g, '/')
    .split('/')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0 && segment !== '.');
}

function firstString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return '';
}

function directoryFlag(record: Record<string, unknown>): boolean | null {
  for (const key of ['isDirectory', 'isDir', 'directory']) {
    const value = record[key];
    if (typeof value === 'boolean') return value;
  }
  for (const key of ['type', 'kind']) {
    const value = record[key];
    if (typeof value === 'string') {
      const lower = value.trim().toLowerCase();
      if (lower === 'directory' || lower === 'dir' || lower === 'folder') return true;
      if (lower === 'file' || lower === 'regular') return false;
    }
  }
  return null;
}

function childrenOf(record: Record<string, unknown>): { value: unknown; has: boolean } {
  for (const key of CHILD_KEYS) {
    const value = record[key];
    if (Array.isArray(value) || isPlainObject(value)) return { value, has: true };
  }
  return { value: null, has: false };
}

function parseEntry(raw: unknown): PendingEntry | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    return {
      name: trimmed,
      explicitDir: null,
      trailingSlash: /[\\/]\s*$/.test(trimmed),
      children: null,
      hasChildren: false,
    };
  }
  if (!isPlainObject(raw)) return null;
  const name = firstString(raw, NAME_KEYS);
  if (!name) return null;
  const children = childrenOf(raw);
  return {
    name,
    explicitDir: directoryFlag(raw),
    trailingSlash: /[\\/]\s*$/.test(name),
    children: children.value,
    hasChildren: children.has,
  };
}

function addPath(
  level: DirectoryTreeNode[],
  parentPath: string,
  segments: string[],
  explicitDir: boolean | null,
  children: unknown,
  hasChildren: boolean,
  depth: number,
): DirectoryTreeNode | null {
  let currentLevel = level;
  let prefix = parentPath;
  let currentNode: DirectoryTreeNode | null = null;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const path = prefix ? `${prefix}/${segment}` : segment;
    let node = currentLevel.find((candidate) => candidate.name === segment);
    if (!node) {
      node = { name: segment, path, isDir: index < segments.length - 1, children: [] };
      currentLevel.push(node);
    }
    if (index < segments.length - 1) node.isDir = true;
    if (index === segments.length - 1) {
      if (explicitDir === true) node.isDir = true;
      if (hasChildren && depth < MAX_DEPTH) {
        node.isDir = true;
        applyChildren(node, children, depth + 1);
      }
    }
    currentNode = node;
    currentLevel = node.children;
    prefix = path;
  }
  return currentNode;
}

function processEntry(raw: unknown, level: DirectoryTreeNode[], parentPath: string, depth: number): void {
  if (depth > MAX_DEPTH) return;
  if (isPlainObject(raw) && !firstString(raw, NAME_KEYS)) {
    for (const [key, value] of Object.entries(raw)) processMapEntry(key, value, level, parentPath, depth);
    return;
  }
  const entry = parseEntry(raw);
  if (!entry) return;
  const segments = splitSegments(entry.name);
  if (segments.length === 0) return;
  const explicitDir = entry.explicitDir ?? (entry.trailingSlash ? true : null);
  addPath(level, parentPath, segments, explicitDir, entry.children, entry.hasChildren, depth);
}

function processMapEntry(
  key: string,
  value: unknown,
  level: DirectoryTreeNode[],
  parentPath: string,
  depth: number,
): void {
  const segments = splitSegments(key);
  if (segments.length === 0) return;
  const trailingSlash = /[\\/]\s*$/.test(key.trim());
  if (Array.isArray(value) || isPlainObject(value)) {
    addPath(level, parentPath, segments, true, value, true, depth);
    return;
  }
  addPath(level, parentPath, segments, trailingSlash ? true : null, null, false, depth);
}

function applyChildren(parent: DirectoryTreeNode, source: unknown, depth: number): void {
  if (Array.isArray(source)) {
    for (const item of source) processEntry(item, parent.children, parent.path, depth);
    return;
  }
  if (isPlainObject(source)) {
    for (const [key, value] of Object.entries(source)) processMapEntry(key, value, parent.children, parent.path, depth);
  }
}

export function buildDirectoryTree(entries: readonly unknown[]): DirectoryTreeNode[] {
  const root: DirectoryTreeNode[] = [];
  for (const entry of entries) processEntry(entry, root, '', 0);
  return root;
}

export interface DirectoryTreeProps {
  entries: readonly unknown[];
  maxRows?: number;
  className?: string;
}

interface FlatRow {
  node: DirectoryTreeNode;
  depth: number;
}

function flattenVisible(nodes: DirectoryTreeNode[], collapsed: ReadonlySet<string>, depth: number, out: FlatRow[]): void {
  for (const node of nodes) {
    out.push({ node, depth });
    if (node.isDir && node.children.length > 0 && !collapsed.has(node.path)) {
      flattenVisible(node.children, collapsed, depth + 1, out);
    }
  }
}

export function FolderIcon({ size = 12, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
    </svg>
  );
}

export function DirectoryTree({ entries, maxRows = MAX_DIRECTORY_TREE_ROWS, className }: DirectoryTreeProps) {
  const tree = useMemo(() => buildDirectoryTree(entries), [entries]);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [expanded, setExpanded] = useState(false);

  const rows = useMemo(() => {
    const out: FlatRow[] = [];
    flattenVisible(tree, collapsed, 0, out);
    return out;
  }, [tree, collapsed]);

  const isClamped = rows.length > maxRows;
  const visibleRows = isClamped && !expanded ? rows.slice(0, maxRows) : rows;

  const toggleCollapsed = (path: string) => {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  return (
    <div
      data-testid="directory-listing"
      data-selectable="true"
      className={`overflow-auto py-1 ${className ?? ''}`.trim()}
    >
      <div data-testid="directory-tree" role="tree">
        {visibleRows.map(({ node, depth }) => {
          const hasChildren = node.isDir && node.children.length > 0;
          const isCollapsed = collapsed.has(node.path);
          return (
            <div
              key={node.path}
              role="treeitem"
              aria-expanded={node.isDir ? !isCollapsed : undefined}
              data-testid="directory-tree-node"
              data-type={node.isDir ? 'directory' : 'file'}
              data-path={node.path}
              data-depth={String(depth)}
              style={{ paddingLeft: 12 + depth * 16 }}
              className="flex items-center gap-2 py-0.5 font-mono text-code-block leading-code-block"
            >
              {node.isDir ? (
                hasChildren ? (
                  <button
                    type="button"
                    data-testid="directory-tree-toggle"
                    aria-label={isCollapsed ? `Expand ${node.name}` : `Collapse ${node.name}`}
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleCollapsed(node.path)}
                    className="inline-flex shrink-0 cursor-pointer items-center pr-0.5 text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-focus-default"
                  >
                    <ChevronRightIcon
                      size={12}
                      className={`transition-transform duration-150 ease-out ${isCollapsed ? '' : 'rotate-90'}`.trim()}
                    />
                  </button>
                ) : (
                  <span aria-hidden="true" className="inline-flex shrink-0 pr-0.5 text-muted" />
                )
              ) : null}
              <span aria-hidden="true" className="inline-flex shrink-0 text-muted">
                {node.isDir ? <FolderIcon size={12} /> : <FileIcon size={12} />}
              </span>
              <span className="min-w-0 truncate text-default">{node.name}</span>
            </div>
          );
        })}
      </div>
      {isClamped ? (
        <div className="border-t border-muted px-3 py-1.5">
          <button
            type="button"
            data-testid="directory-tree-show-more"
            onClick={() => setExpanded((value) => !value)}
            className="text-body-small text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-focus-default"
          >
            {expanded ? 'Show less' : 'Show more'}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default DirectoryTree;
