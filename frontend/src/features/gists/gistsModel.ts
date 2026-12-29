import type { GistDraftFile, GistFile, GistSortOrder, GistSummary, GistTreeNode } from './types';

let draftKeyCounter = 0;

export function createDraftKey(): string {
  draftKeyCounter += 1;
  return `draft-${Date.now()}-${draftKeyCounter}`;
}

export function nextUntitledFilename(files: { filename: string }[]): string {
  const used = new Set(files.map((file) => file.filename.trim()));
  let index = files.length + 1;
  let candidate = `untitled-${index}.txt`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `untitled-${index}.txt`;
  }
  return candidate;
}

export function gistTitle(gist: Pick<GistSummary, 'description' | 'files'>): string {
  const description = gist.description?.trim();
  if (description) return description;
  return gist.files[0]?.filename ?? 'Untitled';
}

export function gistFileCountLabel(gist: GistSummary): string {
  const count = gist.files.length;
  const visibility = gist.public ? 'public' : 'secret';
  return `${gistTitle(gist)}, ${visibility} gist`;
}

export function sortGists(gists: GistSummary[], order: GistSortOrder): GistSummary[] {
  const sorted = gists.slice();
  sorted.sort((a, b) => {
    switch (order) {
      case 'name-asc':
        return gistTitle(a).localeCompare(gistTitle(b));
      case 'name-desc':
        return gistTitle(b).localeCompare(gistTitle(a));
      case 'created':
        return b.createdAt.localeCompare(a.createdAt);
      case 'updated':
      default:
        return b.updatedAt.localeCompare(a.updatedAt);
    }
  });
  return sorted;
}

export function toDraftFiles(files: GistFile[]): GistDraftFile[] {
  return files.map((file) => ({
    key: createDraftKey(),
    filename: file.filename,
    content: file.content,
    truncated: file.truncated,
    originalFilename: file.filename,
    originalContent: file.content,
  }));
}

export function toGistFiles(files: GistDraftFile[]): GistFile[] {
  return files.map((file) => ({
    filename: file.filename.trim(),
    content: file.content,
    ...(file.truncated ? { truncated: true } : {}),
  }));
}

export function draftFilesChanged(gist: GistSummary, files: GistDraftFile[], description: string, isPublic: boolean): boolean {
  if ((gist.description ?? '') !== description.trim()) return true;
  if (gist.public !== isPublic) return true;
  if (gist.files.length !== files.length) return true;
  return files.some((file, index) => {
    const original = gist.files[index];
    return !original || original.filename !== file.filename.trim() || original.content !== file.content;
  });
}

export function hasUnsavedGistChanges(gist: GistSummary, files: GistDraftFile[], description: string): boolean {
  if ((gist.description ?? '') !== description.trim()) return true;
  if (gist.files.length !== files.length) return true;
  return files.some((file, index) => {
    const original = gist.files[index];
    return !original || original.filename.trim() !== file.filename.trim() || original.content !== file.content;
  });
}

export interface GistValidationResult {
  message: string;
  duplicateFileKey?: string;
  emptyFileKey?: string;
}

export function validateGistDraft(files: GistDraftFile[]): GistValidationResult | null {
  if (files.length === 0) return { message: 'A gist needs at least one file. Delete the gist instead.' };
  const seen = new Set<string>();
  for (const file of files) {
    const name = file.filename.trim();
    if (!name) return { message: 'Enter a filename.', emptyFileKey: file.key };
    if (seen.has(name)) return { message: `There is already a file named "${name}".`, duplicateFileKey: file.key };
    seen.add(name);
  }
  const empty = files.find((file) => !file.truncated && file.content.trim() === '');
  if (empty) return { message: "Empty files can't be saved to GitHub. Add content or delete this file.", emptyFileKey: empty.key };
  return null;
}

export function splitFilename(filename: string): string[] {
  return filename.split('/').filter((segment) => segment.length > 0);
}

export function buildGistTree(files: { filename: string }[]): GistTreeNode[] {
  const roots: GistTreeNode[] = [];
  const folders = new Map<string, Extract<GistTreeNode, { kind: 'folder' }>>();
  for (const file of files) {
    const segments = splitFilename(file.filename);
    if (segments.length === 0) continue;
    let level = roots;
    segments.forEach((segment, index) => {
      if (index === segments.length - 1) {
        level.push({ kind: 'file', name: segment, filename: file.filename });
        return;
      }
      const path = segments.slice(0, index + 1).join('/');
      let folder = folders.get(path);
      if (!folder) {
        folder = { kind: 'folder', name: segment, path, children: [] };
        folders.set(path, folder);
        level.push(folder);
      }
      level = folder.children;
    });
  }
  return roots;
}

export function filesInFolder(files: { filename: string }[], folderPath: string): string[] {
  const prefix = `${folderPath}/`;
  return files.filter((file) => file.filename.startsWith(prefix)).map((file) => file.filename);
}

export function gistFolderDeleteMessage(gistName: string, folderPath: string, fileCount: number): string {
  return `Folder "${folderPath}" and all ${fileCount} files inside it, including subfolders, will be deleted from gist "${gistName}". The other files will be kept.`;
}

export function gistFileDeleteMessage(gistName: string, filename: string): string {
  return `"${filename}" will be deleted from gist "${gistName}". The other files will be kept.`;
}

export function gistDeleteMessage(gistName: string, fileCount: number): string {
  return `Gist "${gistName}"${fileCount > 1 ? ` and its ${fileCount} files` : ''} will be permanently deleted from GitHub.`;
}

export function isMarkdownFilename(filename: string): boolean {
  return /\.(md|markdown|mdx)$/i.test(filename);
}

export function gistWebUrl(gist: GistSummary): string {
  return gist.htmlUrl ?? `https://gist.github.com/${gist.id}`;
}
