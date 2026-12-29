import type { Dirent } from 'node:fs';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  detectFileLanguage,
  isBinaryPath,
  isImagePath,
  type FileLanguageId,
  type LocalDirEntry,
  type LocalFileContent,
  type LocalFileSearchMatch,
} from '../../../shared/src/domain/files';

export interface WorkspaceFsError extends Error {
  code: string;
}

export function fsError(message: string, code: string): WorkspaceFsError {
  const error = new Error(message) as WorkspaceFsError;
  error.code = code;
  return error;
}

export const LIST_SKIP_NAMES = ['.git', 'node_modules'];
const SEARCH_SKIP_NAMES = new Set(['.git', 'node_modules', 'dist', 'build', '.next', 'out', 'coverage', '.turbo', '.cache']);
const MAX_READ_BYTES = 2 * 1024 * 1024;
const MAX_WALK_ENTRIES = 20000;
const MAX_SEARCH_DEPTH = 16;

function tryRealpath(target: string): string | null {
  try {
    return realpathSync.native(target);
  } catch {
    return null;
  }
}

function realpathOfExistingAncestor(target: string): string {
  const missing: string[] = [];
  let current = target;
  for (;;) {
    const real = tryRealpath(current);
    if (real !== null) return missing.length > 0 ? join(real, ...missing.reverse()) : real;
    const parent = dirname(current);
    if (parent === current) return target;
    missing.push(basename(current));
    current = parent;
  }
}

function isInside(rootAbs: string, candidate: string): boolean {
  if (candidate === rootAbs) return true;
  const rel = relative(rootAbs, candidate);
  return rel.length > 0 && !rel.startsWith('..') && !isAbsolute(rel);
}

/**
 * Resolves a workspace-relative path to an absolute path and rejects absolute inputs,
 * traversal (`..`) and symlink escapes outside `root`.
 */
export function resolveInside(root: string, relPath: string | null | undefined): string {
  const rootAbs = resolve(root);
  const raw = typeof relPath === 'string' ? relPath.trim() : '';
  if (raw.includes('\0')) throw fsError('Invalid path.', 'invalid_path');
  const normalized = raw.replace(/\\/g, '/');
  if (isAbsolute(raw) || /^[A-Za-z]:/.test(normalized) || normalized.startsWith('/')) {
    throw fsError('Paths must be relative to the workspace root.', 'path_outside_workspace');
  }
  const resolved = resolve(rootAbs, normalized.length > 0 ? normalized : '.');
  if (!isInside(rootAbs, resolved)) {
    throw fsError('Path escapes the workspace root.', 'path_outside_workspace');
  }
  const realRoot = tryRealpath(rootAbs);
  if (realRoot !== null) {
    const realResolved = realpathOfExistingAncestor(resolved);
    if (!isInside(realRoot, realResolved)) {
      throw fsError('Path escapes the workspace root.', 'path_outside_workspace');
    }
  }
  return resolved;
}

export function toRelativePosix(root: string, absPath: string): string {
  const rel = relative(resolve(root), absPath);
  return rel.split(sep).join('/');
}

export function assertRootDirectory(root: string): string {
  const rootAbs = resolve(root);
  if (!existsSync(rootAbs)) throw fsError(`Directory not found: ${rootAbs}`, 'directory_not_found');
  if (!statSync(rootAbs).isDirectory()) throw fsError(`Not a directory: ${rootAbs}`, 'not_a_directory');
  return rootAbs;
}

export function listDirectory(root: string, relPath = '', options: { skip?: string[] } = {}): { path: string; entries: LocalDirEntry[] } {
  const rootAbs = assertRootDirectory(root);
  const dirAbs = resolveInside(rootAbs, relPath);
  if (!existsSync(dirAbs)) throw fsError('Directory not found.', 'directory_not_found');
  if (!statSync(dirAbs).isDirectory()) throw fsError('Path is not a directory.', 'not_a_directory');
  const skip = new Set(options.skip ?? LIST_SKIP_NAMES);
  const entries: LocalDirEntry[] = [];
  for (const dirent of readdirSync(dirAbs, { withFileTypes: true })) {
    if (skip.has(dirent.name)) continue;
    const abs = join(dirAbs, dirent.name);
    let isDirectory = dirent.isDirectory();
    let size: number | undefined;
    if (dirent.isSymbolicLink()) {
      try {
        const target = statSync(abs);
        isDirectory = target.isDirectory();
        if (!isDirectory) size = target.size;
      } catch {
        continue;
      }
    } else if (!isDirectory) {
      try {
        size = statSync(abs).size;
      } catch {
        size = undefined;
      }
    }
    entries.push({
      name: dirent.name,
      path: toRelativePosix(rootAbs, abs),
      kind: isDirectory ? 'directory' : 'file',
      ...(size !== undefined ? { size } : {}),
    });
  }
  entries.sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === 'directory' ? -1 : 1;
    return left.name.localeCompare(right.name, undefined, { sensitivity: 'base', numeric: true });
  });
  return { path: toRelativePosix(rootAbs, dirAbs), entries };
}

function looksBinary(buffer: Buffer, absPath: string): boolean {
  if (isBinaryPath(absPath) || isImagePath(absPath)) return true;
  const sniff = buffer.subarray(0, Math.min(buffer.length, 8192));
  return sniff.includes(0);
}

export function readTextFile(root: string, relPath: string, maxBytes = MAX_READ_BYTES): LocalFileContent {
  const rootAbs = assertRootDirectory(root);
  const abs = resolveInside(rootAbs, relPath);
  if (!existsSync(abs)) throw fsError('File not found.', 'file_not_found');
  const stat = statSync(abs);
  if (stat.isDirectory()) throw fsError('Path is a directory.', 'not_a_file');
  const buffer = readFileSync(abs);
  const language: FileLanguageId = detectFileLanguage(abs);
  const binary = looksBinary(buffer, abs);
  if (binary) {
    return { path: toRelativePosix(rootAbs, abs), content: '', size: buffer.length, binary: true, truncated: false, language };
  }
  const truncated = buffer.length > maxBytes;
  const slice = truncated ? buffer.subarray(0, maxBytes) : buffer;
  return {
    path: toRelativePosix(rootAbs, abs),
    content: slice.toString('utf8'),
    size: buffer.length,
    binary: false,
    truncated,
    language,
  };
}

export function writeTextFile(root: string, relPath: string, content: string): { path: string; size: number } {
  const rootAbs = assertRootDirectory(root);
  const abs = resolveInside(rootAbs, relPath);
  if (abs === rootAbs) throw fsError('Choose a file path.', 'invalid_path');
  if (existsSync(abs) && statSync(abs).isDirectory()) throw fsError('Path is a directory.', 'path_is_directory');
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf8');
  return { path: toRelativePosix(rootAbs, abs), size: Buffer.byteLength(content, 'utf8') };
}

export function deletePath(root: string, relPath: string): { path: string; kind: 'file' | 'directory' } {
  const rootAbs = assertRootDirectory(root);
  const abs = resolveInside(rootAbs, relPath);
  if (abs === rootAbs) throw fsError('The workspace root cannot be deleted.', 'invalid_path');
  if (!existsSync(abs)) throw fsError('Path not found.', 'file_not_found');
  const kind = statSync(abs).isDirectory() ? 'directory' : 'file';
  rmSync(abs, { recursive: true, force: false });
  return { path: toRelativePosix(rootAbs, abs), kind };
}

export function makeDirectory(root: string, relPath: string): { path: string } {
  const rootAbs = assertRootDirectory(root);
  const abs = resolveInside(rootAbs, relPath);
  if (existsSync(abs) && !statSync(abs).isDirectory()) throw fsError('A file with that name already exists.', 'path_is_file');
  mkdirSync(abs, { recursive: true });
  return { path: toRelativePosix(rootAbs, abs) };
}

export function renamePath(root: string, fromRel: string, toRel: string): { from: string; to: string } {
  const rootAbs = assertRootDirectory(root);
  const fromAbs = resolveInside(rootAbs, fromRel);
  const toAbs = resolveInside(rootAbs, toRel);
  if (fromAbs === rootAbs || toAbs === rootAbs) throw fsError('The workspace root cannot be renamed.', 'invalid_path');
  if (!existsSync(fromAbs)) throw fsError('Path not found.', 'file_not_found');
  if (existsSync(toAbs)) throw fsError('Destination already exists.', 'destination_exists');
  mkdirSync(dirname(toAbs), { recursive: true });
  renameSync(fromAbs, toAbs);
  return { from: toRelativePosix(rootAbs, fromAbs), to: toRelativePosix(rootAbs, toAbs) };
}

export function walkTree(root: string, options: { maxEntries?: number; skip?: Set<string> } = {}): { files: string[]; directories: string[]; truncated: boolean } {
  const rootAbs = assertRootDirectory(root);
  const skip = options.skip ?? new Set(LIST_SKIP_NAMES);
  const maxEntries = options.maxEntries ?? MAX_WALK_ENTRIES;
  const files: string[] = [];
  const directories: string[] = [];
  let visited = 0;
  let truncated = false;

  const visit = (dirAbs: string, depth: number): void => {
    if (truncated || depth > MAX_SEARCH_DEPTH) return;
    let dirents: Dirent[];
    try {
      dirents = readdirSync(dirAbs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const dirent of dirents) {
      if (skip.has(dirent.name)) continue;
      visited += 1;
      if (visited > maxEntries) {
        truncated = true;
        return;
      }
      const abs = join(dirAbs, dirent.name);
      const rel = toRelativePosix(rootAbs, abs);
      let isDirectory = dirent.isDirectory();
      if (dirent.isSymbolicLink()) {
        try {
          isDirectory = statSync(abs).isDirectory();
        } catch {
          continue;
        }
        if (isDirectory) {
          directories.push(rel);
          continue;
        }
      }
      if (isDirectory) {
        directories.push(rel);
        visit(abs, depth + 1);
      } else if (dirent.isFile() || dirent.isSymbolicLink()) {
        files.push(rel);
      }
    }
  };

  visit(rootAbs, 0);
  files.sort();
  directories.sort();
  return { files, directories, truncated };
}

export function searchFiles(root: string, query: string, options: { maxResults?: number; includeDirectories?: boolean } = {}): LocalFileSearchMatch[] {
  const rootAbs = assertRootDirectory(root);
  const trimmed = query.trim().toLowerCase();
  const maxResults = Math.max(1, Math.min(options.maxResults ?? 100, 500));
  if (!trimmed) return [];
  const matches: LocalFileSearchMatch[] = [];
  let visited = 0;
  let exhausted = false;

  const consider = (rel: string, name: string, kind: 'file' | 'directory'): void => {
    if (matches.length >= maxResults * 4) return;
    if (rel.toLowerCase().includes(trimmed) || name.toLowerCase().includes(trimmed)) {
      matches.push({ path: rel, name, kind });
    }
  };

  const visit = (dirAbs: string, depth: number): void => {
    if (exhausted || depth > MAX_SEARCH_DEPTH) return;
    let dirents: Dirent[];
    try {
      dirents = readdirSync(dirAbs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const dirent of dirents) {
      if (SEARCH_SKIP_NAMES.has(dirent.name)) continue;
      visited += 1;
      if (visited > MAX_WALK_ENTRIES) {
        exhausted = true;
        return;
      }
      const abs = join(dirAbs, dirent.name);
      const rel = toRelativePosix(rootAbs, abs);
      let isDirectory = dirent.isDirectory();
      if (dirent.isSymbolicLink()) {
        try {
          isDirectory = statSync(abs).isDirectory();
        } catch {
          continue;
        }
        if (isDirectory) continue;
      }
      if (isDirectory) {
        if (options.includeDirectories && dirent.name.toLowerCase().includes(trimmed)) {
          consider(rel, dirent.name, 'directory');
        }
        visit(abs, depth + 1);
      } else if (dirent.isFile() || dirent.isSymbolicLink()) {
        consider(rel, dirent.name, 'file');
      }
    }
  };

  visit(rootAbs, 0);
  matches.sort((left, right) => {
    const leftPrefix = left.name.toLowerCase().startsWith(trimmed) ? 0 : 1;
    const rightPrefix = right.name.toLowerCase().startsWith(trimmed) ? 0 : 1;
    if (leftPrefix !== rightPrefix) return leftPrefix - rightPrefix;
    return left.path.localeCompare(right.path);
  });
  return matches.slice(0, maxResults);
}

export function computeDirectoryBytes(root: string, options: { maxEntries?: number } = {}): number {
  const rootAbs = assertRootDirectory(root);
  const maxEntries = options.maxEntries ?? MAX_WALK_ENTRIES;
  let total = 0;
  let visited = 0;
  let exhausted = false;

  const visit = (dirAbs: string, depth: number): void => {
    if (exhausted || depth > MAX_SEARCH_DEPTH) return;
    let dirents: Dirent[];
    try {
      dirents = readdirSync(dirAbs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const dirent of dirents) {
      if (SEARCH_SKIP_NAMES.has(dirent.name)) continue;
      visited += 1;
      if (visited > maxEntries) {
        exhausted = true;
        return;
      }
      const abs = join(dirAbs, dirent.name);
      if (dirent.isSymbolicLink()) continue;
      if (dirent.isDirectory()) {
        visit(abs, depth + 1);
      } else if (dirent.isFile()) {
        try {
          total += statSync(abs).size;
        } catch {
          // File disappeared while walking.
        }
      }
    }
  };

  visit(rootAbs, 0);
  return total;
}

export interface DirectoryPickerListing {
  path: string;
  parent: string | null;
  roots: Array<{ name: string; path: string }>;
  directories: Array<{ name: string; path: string }>;
}

export function listFilesystemRoots(): Array<{ name: string; path: string }> {
  if (process.platform === 'win32') {
    const roots: Array<{ name: string; path: string }> = [];
    for (let code = 67; code <= 90; code += 1) {
      const drive = `${String.fromCharCode(code)}:\\`;
      if (existsSync(drive)) roots.push({ name: `${String.fromCharCode(code)}:`, path: drive });
    }
    return roots;
  }
  return [{ name: '/', path: '/' }];
}

export function pickDirectory(requestedPath?: string | null): DirectoryPickerListing {
  const roots = listFilesystemRoots();
  const fallback = homedir() || roots[0]?.path || process.cwd();
  const raw = typeof requestedPath === 'string' ? requestedPath.trim() : '';
  let target = raw.length > 0 ? resolve(raw) : fallback;
  if (!existsSync(target) || !statSync(target).isDirectory()) {
    if (raw.length > 0) throw fsError(`Directory not found: ${target}`, 'directory_not_found');
    target = roots[0]?.path ?? process.cwd();
  }
  let directories: Array<{ name: string; path: string }> = [];
  try {
    directories = readdirSync(target, { withFileTypes: true })
      .filter((dirent) => dirent.isDirectory())
      .map((dirent) => ({ name: dirent.name, path: join(target, dirent.name) }))
      .sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: 'base', numeric: true }));
  } catch {
    directories = [];
  }
  const parentCandidate = dirname(target);
  const parent = parentCandidate === target ? null : parentCandidate;
  return { path: target, parent, roots, directories };
}
