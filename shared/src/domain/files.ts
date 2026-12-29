export type FileTreeNodeKind = 'file' | 'directory';

export interface FileTreeNode {
  name: string;
  path: string;
  kind: FileTreeNodeKind;
  children?: FileTreeNode[];
  size?: number;
  language?: string;
}

export type FileViewMode = 'split' | 'edit' | 'preview';

export type FileBannerTone = 'info' | 'warning' | 'error';

export interface FileContentSnapshot {
  path: string;
  content: string;
  language: string;
  readOnly: boolean;
  dirty: boolean;
}

export interface FileConflictNotice {
  message: string;
  canReload: boolean;
  canKeepLocal: boolean;
}

export const MARKDOWN_FILE_EXTENSIONS: readonly string[] = ['md', 'markdown', 'mdx', 'mdown', 'mkd'];

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  jsonc: 'json',
  css: 'css',
  scss: 'css',
  sass: 'css',
  less: 'css',
  html: 'html',
  htm: 'html',
  xml: 'html',
  svg: 'html',
  vue: 'html',
  md: 'markdown',
  markdown: 'markdown',
  mdx: 'markdown',
  mdown: 'markdown',
  mkd: 'markdown',
  py: 'python',
  pyw: 'python',
  go: 'go',
  rs: 'rust',
  java: 'java',
  kt: 'kotlin',
  kts: 'kotlin',
  cs: 'csharp',
  c: 'cpp',
  h: 'cpp',
  cc: 'cpp',
  cpp: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  rb: 'ruby',
  php: 'php',
  sh: 'shell',
  bash: 'shell',
  zsh: 'shell',
  fish: 'shell',
  sql: 'sql',
  yml: 'yaml',
  yaml: 'yaml',
  toml: 'toml',
  ini: 'properties',
  conf: 'properties',
  env: 'properties',
  properties: 'properties',
  txt: 'plaintext',
  log: 'plaintext',
};

const LANGUAGE_BY_FILENAME: Record<string, string> = {
  dockerfile: 'dockerfile',
  makefile: 'makefile',
  gnumakefile: 'makefile',
  '.gitignore': 'properties',
  '.gitattributes': 'properties',
  '.editorconfig': 'properties',
  '.env': 'properties',
  '.npmrc': 'properties',
  '.prettierrc': 'json',
  '.eslintrc': 'json',
  'package.json': 'json',
  'tsconfig.json': 'json',
};

export function normalizeFilePath(path: string): string {
  const unified = path.replace(/\\/g, '/').replace(/\/+/g, '/');
  const trimmed = unified.replace(/^\.\//, '').replace(/^\/+/, '');
  if (trimmed.length > 1 && trimmed.endsWith('/')) return trimmed.slice(0, -1);
  return trimmed;
}

export function fileExtension(path: string): string {
  const normalized = normalizeFilePath(path);
  const name = normalized.slice(normalized.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return '';
  return name.slice(dot + 1).toLowerCase();
}

export function splitFilePath(path: string): { directory: string; name: string } {
  const normalized = normalizeFilePath(path);
  const slash = normalized.lastIndexOf('/');
  if (slash === -1) return { directory: '', name: normalized };
  return { directory: normalized.slice(0, slash), name: normalized.slice(slash + 1) };
}

export function joinFilePath(base: string, child: string): string {
  const left = normalizeFilePath(base);
  const right = normalizeFilePath(child);
  if (!left) return right;
  if (!right) return left;
  return `${left}/${right}`;
}

export function detectFileLanguage(path: string): string {
  const { name } = splitFilePath(path);
  const lowerName = name.toLowerCase();
  const byName = LANGUAGE_BY_FILENAME[lowerName];
  if (byName) return byName;
  return LANGUAGE_BY_EXTENSION[fileExtension(path)] ?? 'plaintext';
}

export function isMarkdownFile(path: string): boolean {
  const language = detectFileLanguage(path);
  return language === 'markdown' || MARKDOWN_FILE_EXTENSIONS.includes(fileExtension(path));
}

export function pathAncestorDirectories(path: string): string[] {
  const segments = normalizeFilePath(path).split('/');
  const ancestors: string[] = [];
  for (let index = 1; index < segments.length; index += 1) {
    ancestors.push(segments.slice(0, index).join('/'));
  }
  return ancestors;
}

export function truncateFilePath(path: string, maxLeadingSegments = 1): string {
  const normalized = normalizeFilePath(path);
  const segments = normalized.split('/');
  if (segments.length <= 2) return normalized;
  const leadingCount = Math.max(0, Math.min(maxLeadingSegments, segments.length - 2));
  if (segments.length - 1 <= leadingCount + 1) return normalized;
  const leading = segments.slice(0, leadingCount);
  const fileName = segments[segments.length - 1];
  return [...leading, '…', fileName].join('/');
}

interface FileTreeDraft {
  directories: Map<string, FileTreeDraft>;
  files: Map<string, FileTreeNode>;
}

function createTreeDraft(): FileTreeDraft {
  return { directories: new Map(), files: new Map() };
}

function sortTreeNodes(nodes: FileTreeNode[]): FileTreeNode[] {
  nodes.sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === 'directory' ? -1 : 1;
    return left.name.localeCompare(right.name, undefined, { sensitivity: 'base' });
  });
  for (const node of nodes) {
    if (node.children) node.children = sortTreeNodes(node.children);
  }
  return nodes;
}

function materializeDraft(draft: FileTreeDraft, parentPath: string): FileTreeNode[] {
  const nodes: FileTreeNode[] = [];
  for (const [name, childDraft] of draft.directories) {
    const childPath = parentPath ? `${parentPath}/${name}` : name;
    nodes.push({
      name,
      path: childPath,
      kind: 'directory',
      children: materializeDraft(childDraft, childPath),
    });
  }
  for (const fileNode of draft.files.values()) nodes.push(fileNode);
  return sortTreeNodes(nodes);
}

export function buildFileTree(paths: readonly string[]): FileTreeNode[] {
  const root = createTreeDraft();
  for (const rawPath of paths) {
    const normalized = normalizeFilePath(rawPath);
    if (!normalized) continue;
    const segments = normalized.split('/');
    let cursor = root;
    segments.forEach((segment, index) => {
      const isLast = index === segments.length - 1;
      const currentPath = segments.slice(0, index + 1).join('/');
      const isDirectory = !isLast || rawPath.endsWith('/');
      if (isDirectory) {
        let next = cursor.directories.get(segment);
        if (!next) {
          next = createTreeDraft();
          cursor.directories.set(segment, next);
        }
        cursor = next;
        return;
      }
      if (!cursor.files.has(segment)) {
        cursor.files.set(segment, {
          name: segment,
          path: currentPath,
          kind: 'file',
          language: detectFileLanguage(currentPath),
        });
      }
    });
  }
  return materializeDraft(root, '');
}

export function findFileNode(nodes: readonly FileTreeNode[], path: string): FileTreeNode | undefined {
  const target = normalizeFilePath(path);
  for (const node of nodes) {
    if (node.path === target) return node;
    if (node.children) {
      const nested = findFileNode(node.children, target);
      if (nested) return nested;
    }
  }
  return undefined;
}

export function collectDirectoryPaths(nodes: readonly FileTreeNode[]): string[] {
  const paths: string[] = [];
  for (const node of nodes) {
    if (node.kind !== 'directory') continue;
    paths.push(node.path);
    if (node.children) paths.push(...collectDirectoryPaths(node.children));
  }
  return paths;
}

export function filterFileTree(nodes: readonly FileTreeNode[], query: string): FileTreeNode[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return nodes as FileTreeNode[];
  const visit = (entries: readonly FileTreeNode[]): FileTreeNode[] => {
    const matched: FileTreeNode[] = [];
    for (const node of entries) {
      if (node.kind === 'directory') {
        const childMatches = node.children ? visit(node.children) : [];
        const selfMatches = node.name.toLowerCase().includes(needle) || node.path.toLowerCase().includes(needle);
        if (childMatches.length > 0 || selfMatches) {
          matched.push({ ...node, children: childMatches.length > 0 ? childMatches : node.children });
        }
      } else if (node.name.toLowerCase().includes(needle) || node.path.toLowerCase().includes(needle)) {
        matched.push(node);
      }
    }
    return matched;
  };
  return visit(nodes);
}
