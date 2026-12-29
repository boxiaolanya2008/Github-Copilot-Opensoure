export type RepositoryVisibility = 'public' | 'private';

export interface RepositorySummary {
  id: string;
  owner: string;
  name: string;
  description: string;
  private: boolean;
  defaultBranch: string;
  language: string;
  stars: number;
  updatedAt: string;
}

export interface RepositoryDetail extends RepositorySummary {
  visibility: RepositoryVisibility;
  fullName: string;
  watchers: number;
  openIssues: number;
  openPullRequests: number;
  topics: string[];
  createdAt: string;
}

export interface RepositoryBranch {
  name: string;
  isDefault: boolean;
  protected: boolean;
  headSha: string;
  updatedAt: string;
}

export type RepositoryTreeNodeKind = 'file' | 'directory';

export interface RepositoryTreeNode {
  name: string;
  path: string;
  kind: RepositoryTreeNodeKind;
  size?: number;
  children?: RepositoryTreeNode[];
}

export interface RepositoryTree {
  owner: string;
  name: string;
  ref: string;
  defaultBranch: string;
  truncated: boolean;
  totalFiles: number;
  entries: RepositoryTreeNode[];
}

export interface RepositoryFile {
  owner: string;
  name: string;
  ref: string;
  path: string;
  language: string;
  size: number;
  isBinary: boolean;
  content: string;
}

export interface RepositoryCommitAuthor {
  login: string;
  name: string;
  avatarUrl?: string;
}

export type RepositoryCommitFileStatus = 'added' | 'modified' | 'deleted' | 'renamed';

export interface RepositoryCommitFileChange {
  path: string;
  previousPath?: string;
  status: RepositoryCommitFileStatus;
  language: string;
  additions: number;
  deletions: number;
  patch: string;
}

export interface RepositoryCommit {
  sha: string;
  message: string;
  author: RepositoryCommitAuthor;
  committer: RepositoryCommitAuthor;
  authoredAt: string;
  committedAt: string;
  parents: string[];
  additions: number;
  deletions: number;
  changedFiles: number;
  files?: RepositoryCommitFileChange[];
}

export interface RepositoryCommitsResult {
  owner: string;
  name: string;
  ref: string;
  total: number;
  hasMore: boolean;
  commits: RepositoryCommit[];
}

export interface RepositorySearchHit {
  owner: string;
  name: string;
  ref: string;
  path: string;
  language: string;
  line: number;
  excerpt: string;
}

export interface RepositoryListParams {
  owner?: string;
}

export interface RepositoryRefParams {
  owner: string;
  name: string;
  ref?: string;
}

export interface RepositoryFileParams extends RepositoryRefParams {
  path: string;
}

export interface RepositoryCommitsParams extends RepositoryRefParams {
  limit?: number;
}

export interface RepositoryCommitParams extends RepositoryRefParams {
  sha: string;
}

export interface CreateRepositoryInput {
  name: string;
  description?: string;
  private: boolean;
}

export interface AddRepositoryInput {
  owner: string;
  name: string;
}

export interface RepositorySearchParams {
  query: string;
  owner?: string;
  name?: string;
  limit?: number;
}

export const REPOSITORY_RPC = {
  list: 'repos.list',
  get: 'repos.get',
  tree: 'repos.tree',
  file: 'repos.file',
  commits: 'repos.commits',
  commit: 'repos.commit',
  create: 'repos.create',
  add: 'repos.add',
  branches: 'repos.branches',
  search: 'repos.search',
} as const;

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ts: 'TypeScript',
  tsx: 'TSX',
  js: 'JavaScript',
  jsx: 'JSX',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  json: 'JSON',
  md: 'Markdown',
  mdx: 'MDX',
  css: 'CSS',
  scss: 'SCSS',
  html: 'HTML',
  htm: 'HTML',
  yml: 'YAML',
  yaml: 'YAML',
  sh: 'Shell',
  bash: 'Shell',
  sql: 'SQL',
  py: 'Python',
  rs: 'Rust',
  go: 'Go',
  java: 'Java',
  rb: 'Ruby',
  toml: 'TOML',
  xml: 'XML',
  svg: 'SVG',
  txt: 'Text',
};

const BINARY_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'pdf', 'zip', 'woff', 'woff2', 'ttf']);

export function repositoryKey(owner: string, name: string): string {
  return `${owner}/${name}`.toLowerCase();
}

export function repositoryFullName(owner: string, name: string): string {
  return `${owner}/${name}`;
}

export function extensionOfPath(path: string): string {
  const fileName = path.split('/').pop() ?? '';
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0) return '';
  return fileName.slice(dot + 1).toLowerCase();
}

export function detectRepositoryLanguage(path: string): string {
  return LANGUAGE_BY_EXTENSION[extensionOfPath(path)] ?? 'Text';
}

export function isBinaryRepositoryPath(path: string): boolean {
  return BINARY_EXTENSIONS.has(extensionOfPath(path));
}

export function isReadmePath(path: string): boolean {
  const fileName = (path.split('/').pop() ?? '').toLowerCase();
  return /^readme(\.(md|mdx|txt|rst))?$/.test(fileName);
}

export function splitRepositorySplat(splat: string | undefined): string[] {
  return (splat ?? '')
    .split('/')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });
}

export function buildRepositoryTreeNodes(files: Record<string, string>): RepositoryTreeNode[] {
  interface MutableDirectory {
    name: string;
    path: string;
    kind: RepositoryTreeNodeKind;
    size?: number;
    children?: MutableDirectory[];
    childIndex?: Map<string, MutableDirectory>;
  }

  const root: MutableDirectory = { name: '', path: '', kind: 'directory', childIndex: new Map(), children: [] };

  for (const filePath of Object.keys(files)) {
    const segments = filePath.split('/').filter(Boolean);
    let cursor = root;
    segments.forEach((segment, index) => {
      const isLeaf = index === segments.length - 1;
      const path = segments.slice(0, index + 1).join('/');
      const index$ = cursor.childIndex!;
      let next = index$.get(segment);
      if (!next) {
        next = isLeaf
          ? { name: segment, path, kind: 'file', size: new TextEncoder().encode(files[filePath]).length }
          : { name: segment, path, kind: 'directory', childIndex: new Map(), children: [] };
        index$.set(segment, next);
        cursor.children!.push(next);
      }
      if (!isLeaf) cursor = next;
    });
  }

  const finalize = (node: MutableDirectory): RepositoryTreeNode => {
    if (node.kind === 'file') {
      return { name: node.name, path: node.path, kind: 'file', size: node.size };
    }
    const children = (node.children ?? [])
      .map(finalize)
      .sort((left, right) => {
        if (left.kind !== right.kind) return left.kind === 'directory' ? -1 : 1;
        return left.name.localeCompare(right.name);
      });
    return { name: node.name, path: node.path, kind: 'directory', children };
  };

  return (root.children ?? [])
    .map(finalize)
    .sort((left, right) => {
      if (left.kind !== right.kind) return left.kind === 'directory' ? -1 : 1;
      return left.name.localeCompare(right.name);
    });
}

export function collectRepositoryTreeFiles(nodes: RepositoryTreeNode[]): RepositoryTreeNode[] {
  const files: RepositoryTreeNode[] = [];
  const walk = (list: RepositoryTreeNode[]) => {
    for (const node of list) {
      if (node.kind === 'file') files.push(node);
      else if (node.children) walk(node.children);
    }
  };
  walk(nodes);
  return files;
}
