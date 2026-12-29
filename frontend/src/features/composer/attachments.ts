import type { ComposerAttachment, ComposerAttachmentKind } from './types';

// Rules mirror assets/attachment-staging-BqTZ_d2V.js (image mime set, video extensions, 50MB drop ceiling).
const IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
const VIDEO_MIME_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);
const VIDEO_EXTENSIONS = new Set(['mov', 'mp4', 'webm']);

export const MAX_DROPPED_FILE_BYTES = 52428800;

let attachmentSequence = 0;

export function createAttachmentId(): string {
  attachmentSequence += 1;
  return `attachment-${Date.now().toString(36)}-${attachmentSequence}`;
}

export function isImageFile(file: File): boolean {
  return IMAGE_MIME_TYPES.has(file.type);
}

export function isVideoFile(file: File): boolean {
  if (VIDEO_MIME_TYPES.has(file.type)) return true;
  const extension = file.name.split('.').pop()?.toLowerCase();
  return extension ? VIDEO_EXTENSIONS.has(extension) : false;
}

export function isMediaFile(file: File): boolean {
  return isImageFile(file) || isVideoFile(file);
}

export function hasFileTransfer(dataTransfer: DataTransfer | null): boolean {
  if (!dataTransfer) return false;
  if ((dataTransfer.files?.length ?? 0) > 0) return true;
  return Array.from(dataTransfer.types ?? []).includes('Files');
}

export function extractTransferFiles(dataTransfer: DataTransfer): File[] {
  const files = Array.from(dataTransfer.files ?? []);
  if (files.length > 0) return files;
  return Array.from(dataTransfer.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null);
}

function readFileAsDataUrl(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex === -1 ? undefined : result);
    };
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

export async function attachmentFromFile(file: File, kind: ComposerAttachmentKind = 'file'): Promise<ComposerAttachment | null> {
  if (file.size > MAX_DROPPED_FILE_BYTES) return null;
  const dataUrl = isImageFile(file) ? await readFileAsDataUrl(file) : undefined;
  return {
    id: createAttachmentId(),
    kind: kind === 'folder' ? 'folder' : isImageFile(file) ? 'image' : 'file',
    name: file.name,
    mimeType: file.type || undefined,
    size: file.size,
    path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
    dataUrl,
  };
}

export async function attachmentsFromFileList(files: FileList | File[], kind: ComposerAttachmentKind = 'file'): Promise<ComposerAttachment[]> {
  const list = Array.from(files);
  const resolved = await Promise.all(list.map((file) => attachmentFromFile(file, kind)));
  return resolved.filter((item): item is ComposerAttachment => item !== null);
}

// Clipboard images arrive as image files without a useful name; the original derives a display name from mime type.
export function attachmentDisplayName(file: File): string {
  if (file.name) return file.name;
  const subtype = file.type.split('/')[1] ?? 'file';
  return `pasted-image.${subtype}`;
}
