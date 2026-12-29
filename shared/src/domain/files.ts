export type FileNodeType = 'file' | 'folder';

export interface FileTreeNode {
  name: string;
  path: string;
  type: FileNodeType;
  children?: FileTreeNode[];
  size?: number;
}

export type FileViewKind = 'markdown' | 'code' | 'text' | 'image' | 'binary';

export type FileLanguageId =
  | 'plaintext'
  | 'typescript'
  | 'tsx'
  | 'javascript'
  | 'jsx'
  | 'json'
  | 'markdown'
  | 'css'
  | 'scss'
  | 'html'
  | 'xml'
  | 'python'
  | 'rust'
  | 'go'
  | 'java'
  | 'c'
  | 'cpp'
  | 'csharp'
  | 'shell'
  | 'yaml'
  | 'toml'
  | 'sql'
  | 'ruby'
  | 'php'
  | 'swift'
  | 'kotlin'
  | 'dockerfile'
  | 'diff'
  | 'graphql';

export interface FileLanguageDefinition {
  id: FileLanguageId;
  label: string;
  extensions: readonly string[];
  filenames?: readonly string[];
  lineComment?: string;
  blockComment?: readonly [string, string];
}

export const FILE_LANGUAGES: readonly FileLanguageDefinition[] = [
  { id: 'typescript', label: 'TypeScript', extensions: ['ts', 'mts', 'cts'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'tsx', label: 'TSX', extensions: ['tsx'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'javascript', label: 'JavaScript', extensions: ['js', 'mjs', 'cjs'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'jsx', label: 'JSX', extensions: ['jsx'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'json', label: 'JSON', extensions: ['json', 'jsonc', 'json5'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'markdown', label: 'Markdown', extensions: ['md', 'mdx', 'markdown'] },
  { id: 'css', label: 'CSS', extensions: ['css'], blockComment: ['/*', '*/'] },
  { id: 'scss', label: 'SCSS', extensions: ['scss', 'less'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'html', label: 'HTML', extensions: ['html', 'htm', 'vue', 'svelte'], blockComment: ['<!--', '-->'] },
  { id: 'xml', label: 'XML', extensions: ['xml', 'svg'], blockComment: ['<!--', '-->'] },
  { id: 'python', label: 'Python', extensions: ['py', 'pyw'], lineComment: '#' },
  { id: 'rust', label: 'Rust', extensions: ['rs'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'go', label: 'Go', extensions: ['go'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'java', label: 'Java', extensions: ['java'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'c', label: 'C', extensions: ['c', 'h'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'cpp', label: 'C++', extensions: ['cpp', 'cc', 'cxx', 'hpp', 'hh'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'csharp', label: 'C#', extensions: ['cs'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'shell', label: 'Shell', extensions: ['sh', 'bash', 'zsh', 'fish'], lineComment: '#' },
  { id: 'yaml', label: 'YAML', extensions: ['yml', 'yaml'], lineComment: '#' },
  { id: 'toml', label: 'TOML', extensions: ['toml'], lineComment: '#' },
  { id: 'sql', label: 'SQL', extensions: ['sql'], lineComment: '--', blockComment: ['/*', '*/'] },
  { id: 'ruby', label: 'Ruby', extensions: ['rb'], lineComment: '#' },
  { id: 'php', label: 'PHP', extensions: ['php'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'swift', label: 'Swift', extensions: ['swift'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'kotlin', label: 'Kotlin', extensions: ['kt', 'kts'], lineComment: '//', blockComment: ['/*', '*/'] },
  { id: 'dockerfile', label: 'Dockerfile', extensions: ['dockerfile'], filenames: ['Dockerfile'], lineComment: '#' },
  { id: 'diff', label: 'Diff', extensions: ['diff', 'patch'] },
  { id: 'graphql', label: 'GraphQL', extensions: ['graphql', 'gql'], lineComment: '#' },
  { id: 'plaintext', label: 'Plain Text', extensions: ['txt', 'log', 'csv', 'tsv'] },
];

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif']);
const BINARY_EXTENSIONS = new Set([
  'pdf', 'zip', 'gz', 'tar', 'rar', '7z', 'exe', 'dll', 'so', 'dylib', 'wasm', 'class', 'jar', 'o', 'a',
  'mp3', 'wav', 'ogg', 'mp4', 'mov', 'webm', 'woff', 'woff2', 'ttf', 'otf', 'eot', 'sqlite', 'db',
]);
const MARKDOWN_EXTENSIONS = new Set(['md', 'mdx', 'markdown']);
const SPECIAL_FILENAMES: Record<string, FileLanguageId> = {
  dockerfile: 'dockerfile',
  makefile: 'shell',
  '.bashrc': 'shell',
  '.zshrc': 'shell',
  '.gitignore': 'plaintext',
  '.env': 'plaintext',
};

const LANGUAGE_BY_EXTENSION = new Map<string, FileLanguageId>();
const LANGUAGE_BY_FILENAME = new Map<string, FileLanguageId>();
for (const language of FILE_LANGUAGES) {
  for (const extension of language.extensions) {
    if (!LANGUAGE_BY_EXTENSION.has(extension)) LANGUAGE_BY_EXTENSION.set(extension, language.id);
  }
  for (const filename of language.filenames ?? []) {
    LANGUAGE_BY_FILENAME.set(filename.toLowerCase(), language.id);
  }
}

const LANGUAGE_DEFINITIONS = new Map<FileLanguageId, FileLanguageDefinition>(
  FILE_LANGUAGES.map((language) => [language.id, language]),
);

export function normalizeFilePath(input: string): string {
  const forward = input.replace(/\\/g, '/');
  const parts: string[] = [];
  for (const segment of forward.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..' && parts.length > 0 && parts[parts.length - 1] !== '..') {
      parts.pop();
      continue;
    }
    parts.push(segment);
  }
  return parts.join('/');
}

export function splitFilePath(path: string): { dir: string; name: string } {
  const normalized = normalizeFilePath(path);
  const slash = normalized.lastIndexOf('/');
  if (slash === -1) return { dir: '', name: normalized };
  return { dir: normalized.slice(0, slash), name: normalized.slice(slash + 1) };
}

export function getFileName(path: string): string {
  return splitFilePath(path).name;
}

export function getDirectoryPath(path: string): string {
  return splitFilePath(path).dir;
}

export function joinFilePaths(...parts: string[]): string {
  return normalizeFilePath(parts.filter((part) => part.length > 0).join('/'));
}

export function getFileExtension(path: string): string {
  const name = getFileName(path);
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return '';
  return name.slice(dot + 1).toLowerCase();
}

export function detectFileLanguage(path: string, fileNameFallback?: string): FileLanguageId {
  const name = (getFileName(path) || fileNameFallback || '').toLowerCase();
  const byFilename = LANGUAGE_BY_FILENAME.get(name) ?? SPECIAL_FILENAMES[name];
  if (byFilename) return byFilename;
  if (name.startsWith('dockerfile.')) return 'dockerfile';
  const extension = getFileExtension(name);
  if (extension && LANGUAGE_BY_EXTENSION.has(extension)) return LANGUAGE_BY_EXTENSION.get(extension)!;
  return 'plaintext';
}

export function getFileLanguageDefinition(language: FileLanguageId): FileLanguageDefinition | undefined {
  return LANGUAGE_DEFINITIONS.get(language);
}

export function isMarkdownPath(path: string): boolean {
  return MARKDOWN_EXTENSIONS.has(getFileExtension(path));
}

export function isImagePath(path: string): boolean {
  return IMAGE_EXTENSIONS.has(getFileExtension(path));
}

export function isBinaryPath(path: string): boolean {
  return BINARY_EXTENSIONS.has(getFileExtension(path));
}

export function getFileViewKind(path: string): FileViewKind {
  if (isImagePath(path)) return 'image';
  if (isBinaryPath(path)) return 'binary';
  if (isMarkdownPath(path)) return 'markdown';
  return detectFileLanguage(path) === 'plaintext' ? 'text' : 'code';
}

export function isFolderPath(path: string): boolean {
  return path.endsWith('/');
}

export function getAncestorFolderPaths(path: string): string[] {
  const normalized = normalizeFilePath(path);
  const segments = normalized.split('/').filter(Boolean);
  const ancestors: string[] = [];
  for (let index = 0; index < segments.length - 1; index += 1) {
    ancestors.push(segments.slice(0, index + 1).join('/'));
  }
  return ancestors;
}

export function sortFileTree(nodes: FileTreeNode[]): FileTreeNode[] {
  const sorted = [...nodes].sort((left, right) => {
    if (left.type !== right.type) return left.type === 'folder' ? -1 : 1;
    return left.name.localeCompare(right.name, undefined, { sensitivity: 'base', numeric: true });
  });
  return sorted.map((node) =>
    node.children ? { ...node, children: sortFileTree(node.children) } : node,
  );
}

export function buildFileTree(paths: readonly string[]): FileTreeNode[] {
  const root: FileTreeNode[] = [];

  for (const rawPath of paths) {
    const normalized = normalizeFilePath(rawPath);
    if (!normalized) continue;
    const segments = normalized.split('/');
    let level = root;
    let currentPath = '';

    segments.forEach((segment, index) => {
      const isLeaf = index === segments.length - 1;
      currentPath = currentPath ? `${currentPath}/${segment}` : segment;
      const wantedType: FileNodeType = isLeaf ? 'file' : 'folder';
      let node = level.find((entry) => entry.name === segment && entry.type === wantedType);
      if (!node) {
        node = isLeaf
          ? { name: segment, path: currentPath, type: 'file' }
          : { name: segment, path: currentPath, type: 'folder', children: [] };
        level.push(node);
      }
      if (!isLeaf) {
        node.children ??= [];
        level = node.children;
      }
    });
  }

  return sortFileTree(root);
}

export function findFileTreeNode(nodes: readonly FileTreeNode[], path: string): FileTreeNode | null {
  const target = normalizeFilePath(path);
  for (const node of nodes) {
    if (node.path === target) return node;
    if (node.children) {
      const found = findFileTreeNode(node.children, target);
      if (found) return found;
    }
  }
  return null;
}

export function collectFolderPaths(nodes: readonly FileTreeNode[]): string[] {
  const folders: string[] = [];
  for (const node of nodes) {
    if (node.type === 'folder') {
      folders.push(node.path);
      if (node.children) folders.push(...collectFolderPaths(node.children));
    }
  }
  return folders;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const digits = value >= 100 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unitIndex]}`;
}

export function countFileLines(content: string): number {
  if (content.length === 0) return 0;
  return content.split(/\r\n|\r|\n/).length;
}

export const FILE_COMMANDS = {
  listDir: 'list_dir',
  readFile: 'read_file',
  writeFile: 'write_file',
  deleteFile: 'delete_file',
  renameFile: 'rename_file',
  searchFiles: 'search_files',
} as const;

export type FileCommandName = (typeof FILE_COMMANDS)[keyof typeof FILE_COMMANDS];

export interface LocalDirEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  size?: number;
}

export interface LocalFileContent {
  path: string;
  content: string;
  size: number;
  binary: boolean;
  truncated: boolean;
  language: FileLanguageId;
}

export interface LocalFileSearchMatch {
  path: string;
  name: string;
  kind: 'file' | 'directory';
}

export function shortenFilePath(path: string, maxLength: number): string {
  const normalized = normalizeFilePath(path);
  if (maxLength <= 0 || normalized.length <= maxLength) return normalized;
  const segments = normalized.split('/');
  if (segments.length <= 2) return normalized;
  const fileName = segments[segments.length - 1];
  const directories = segments.slice(0, -1);
  for (let keep = directories.length - 1; keep >= 1; keep -= 1) {
    const candidate = `${directories.slice(0, keep).join('/')}/…/${fileName}`;
    if (candidate.length <= maxLength) return candidate;
  }
  const short = `…/${fileName}`;
  return short.length <= maxLength ? short : fileName;
}
