import { uid } from '@/lib/utils';
import type { AttachmentKind, ComposerAttachment } from './types';

export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;
export const MAX_PASTED_TEXT_LENGTH = 100_000;

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml']);
const VIDEO_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);
const VIDEO_EXTENSIONS = new Set(['mov', 'mp4', 'webm']);

export function classifyAttachment(file: { type?: string; name?: string }): AttachmentKind {
  const type = file.type ?? '';
  if (type.startsWith('image/') || IMAGE_TYPES.has(type)) return 'image';
  if (VIDEO_TYPES.has(type)) return 'video';
  const extension = file.name?.split('.').pop()?.toLowerCase();
  if (extension && VIDEO_EXTENSIONS.has(extension)) return 'video';
  return 'file';
}

export function isSupportedAttachment(file: File): boolean {
  return file.size > 0 && file.size <= MAX_ATTACHMENT_BYTES;
}

export function createAttachment(file: File): ComposerAttachment {
  const kind = classifyAttachment(file);
  return {
    id: uid('attachment'),
    name: file.name || 'clipboard-file',
    kind,
    size: file.size,
    type: file.type || undefined,
    previewUrl: kind === 'image' ? URL.createObjectURL(file) : undefined,
  };
}

export function collectDroppedFiles(transfer: DataTransfer): File[] {
  const files = Array.from(transfer.files ?? []);
  if (files.length > 0) return files;
  return Array.from(transfer.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null);
}

export function hasFilePayload(transfer: DataTransfer | null): boolean {
  if (!transfer) return false;
  if ((transfer.files?.length ?? 0) > 0) return true;
  if (Array.from(transfer.items ?? []).some((item) => item.kind === 'file')) return true;
  return Array.from(transfer.types ?? []).includes('Files');
}

export function revokeAttachmentPreview(attachment: ComposerAttachment): void {
  if (attachment.previewUrl?.startsWith('blob:')) {
    URL.revokeObjectURL(attachment.previewUrl);
  }
}

export function isOversizedPastedText(text: string): boolean {
  return text.length > MAX_PASTED_TEXT_LENGTH;
}
