import type { RepositoryTreeNode } from '@shared/domain/repositories';

export function findDirectoryNode(nodes: RepositoryTreeNode[], path: string): RepositoryTreeNode | undefined {
  for (const node of nodes) {
    if (node.kind !== 'directory') continue;
    if (node.path === path) return node;
    if (path.startsWith(`${node.path}/`)) {
      const match = findDirectoryNode(node.children ?? [], path);
      if (match) return match;
    }
  }
  return undefined;
}

export function fileIconForDirectory(kind: RepositoryTreeNode['kind']): string {
  return kind === 'directory' ? '▣' : '▢';
}
