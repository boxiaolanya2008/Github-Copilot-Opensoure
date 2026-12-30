import { useCallback, useEffect, useRef, useState, type SVGProps } from 'react';
import { ImagePreview, getProxiedImageSrc } from '../media';
import { PlayIcon } from '../media/icons';
import { CopyIcon, FileIcon } from './icons';

export type ConversationAttachmentKind = 'file' | 'image' | 'video' | 'directory' | 'gist' | 'pr' | 'issue' | 'url' | (string & {});

export interface ConversationAttachmentLineRange {
  start: number;
  end?: number;
}

export interface ConversationAttachment {
  id?: string;
  name?: string;
  path?: string;
  kind?: ConversationAttachmentKind;
  size?: number;
  url?: string;
  mime?: string;
  thumbnail?: string;
  lineRange?: ConversationAttachmentLineRange;
  unavailable?: boolean;
  isQuote?: boolean;
}

export interface MessageAttachmentsProps {
  attachments: ConversationAttachment[];
  className?: string;
}

const MAX_VISIBLE_MEDIA = 4;

const MEDIA_ROW_CLASS = 'flex items-center gap-2 pt-2';
const MEDIA_TILE_CLASS = 'relative block !size-12 shrink-0 overflow-hidden rounded-small';
const MEDIA_PLACEHOLDER_CLASS = 'flex !size-12 shrink-0 items-center justify-center rounded-small border border-muted bg-muted text-muted';
const OVERFLOW_CLASS = 'text-caption leading-caption text-muted';
const CHIP_ROW_CLASS = 'flex flex-wrap gap-2';
const CHIP_BASE_CLASS =
  'flex max-w-full items-center gap-1 rounded-medium border border-muted bg-default px-2 py-1 text-body-small text-default';
const CHIP_INTERACTIVE_CLASS = 'transition-colors hover:bg-control-transparent-hover';
const CHIP_UNAVAILABLE_CLASS = 'text-muted';
const CHIP_ICON_CLASS = 'flex size-3.5 shrink-0 items-center justify-center text-muted';
const CHIP_LABEL_CLASS = 'max-w-[240px] truncate';
const CHIP_LINE_RANGE_CLASS = 'shrink-0 text-done font-normal';
const CHIP_SIZE_CLASS = 'shrink-0 text-caption text-muted tabular-nums';
const COPY_BUTTON_CLASS =
  'ml-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-small text-muted transition-colors hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

function iconProps(size: number, className?: string): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'currentColor',
    'aria-hidden': true,
    focusable: 'false',
    className,
  };
}

function FolderIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M1.75 2.5h4.19c.4 0 .78.16 1.06.44L8.06 4h6.19c.97 0 1.75.78 1.75 1.75v7c0 .97-.78 1.75-1.75 1.75H1.75C.78 14.5 0 13.72 0 12.75v-8.5C0 3.28.78 2.5 1.75 2.5Zm0 1.5a.25.25 0 0 0-.25.25v8.5c0 .14.11.25.25.25H14a.25.25 0 0 0 .25-.25v-7A.25.25 0 0 0 14 5.5H8.06a1.5 1.5 0 0 1-1.06-.44L5.81 4H1.75Z" />
    </svg>
  );
}

function ImageIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M2.75 2h10.5C14.22 2 15 2.78 15 3.75v8.5c0 .97-.78 1.75-1.75 1.75H2.75C1.78 14 1 13.22 1 12.25v-8.5C1 2.78 1.78 2 2.75 2Zm-.25 1.75v6.69l2.72-2.72a.75.75 0 0 1 1.06 0l2.47 2.47 1.47-1.47a.75.75 0 0 1 1.06 0l1.22 1.22V3.75a.25.25 0 0 0-.25-.25H2.75a.25.25 0 0 0-.25.25Zm2.25 1.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z" />
    </svg>
  );
}

function VideoIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M2.75 2.5h10.5c.97 0 1.75.78 1.75 1.75v7.5c0 .97-.78 1.75-1.75 1.75H2.75C1.78 13.5 1 12.72 1 11.75v-7.5C1 3.28 1.78 2.5 2.75 2.5Zm4 2.6v5.8L11.5 8 6.75 5.1Z" />
    </svg>
  );
}

function LinkIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M9.06 2.47a3.5 3.5 0 0 1 4.95 4.95l-2.12 2.12a.75.75 0 1 1-1.06-1.06l2.12-2.12a2 2 0 0 0-2.83-2.83L8.0 5.65a.75.75 0 1 1-1.06-1.06l2.12-2.12Zm-4.24 4.24a.75.75 0 0 1 0 1.06L2.7 9.88a2 2 0 0 0 2.83 2.83l2.12-2.12a.75.75 0 1 1 1.06 1.06l-2.12 2.12a3.5 3.5 0 0 1-4.95-4.95l2.12-2.12a.75.75 0 0 1 1.06 0Z" />
    </svg>
  );
}

function resolveKind(attachment: ConversationAttachment): 'file' | 'image' | 'video' | 'directory' {
  const kind = attachment.kind;
  const mime = attachment.mime?.toLowerCase() ?? '';
  if (kind === 'image' || mime.startsWith('image/')) return 'image';
  if (kind === 'video' || mime.startsWith('video/')) return 'video';
  if (kind === 'directory') return 'directory';
  return 'file';
}

function baseName(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '');
  const parts = trimmed.split(/[\\/]/);
  const last = parts[parts.length - 1];
  return last && last.length > 0 ? last : 'attachment';
}

function displayName(attachment: ConversationAttachment): string {
  if (attachment.name && attachment.name.trim().length > 0) return attachment.name;
  if (attachment.path && attachment.path.trim().length > 0) return baseName(attachment.path);
  return 'attachment';
}

function formatLineRange(lineRange: ConversationAttachmentLineRange): string {
  return lineRange.end === undefined || lineRange.end === lineRange.start
    ? `L${lineRange.start}`
    : `L${lineRange.start}-L${lineRange.end}`;
}

export function formatAttachmentSize(size: number | undefined): string | null {
  if (size === undefined || !Number.isFinite(size) || size < 0) return null;
  if (size < 1024) return `${Math.round(size)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = size / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const rounded = value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded} ${units[unitIndex]}`;
}

function mediaSrc(attachment: ConversationAttachment): string | undefined {
  if (attachment.thumbnail) return attachment.thumbnail;
  if (attachment.url) return attachment.url;
  if (attachment.path && /^(https?:|data:|blob:)/i.test(attachment.path)) return attachment.path;
  return undefined;
}

function externalHref(attachment: ConversationAttachment): string | undefined {
  const candidate = attachment.url ?? attachment.path;
  if (!candidate) return undefined;
  return /^(https?:|mailto:)/i.test(candidate) ? candidate : undefined;
}

function copyValue(attachment: ConversationAttachment): { value: string; label: string } | null {
  if (attachment.path) return { value: attachment.path, label: 'Copy path' };
  if (attachment.url) return { value: attachment.url, label: 'Copy link' };
  return null;
}

function isUnavailable(attachment: ConversationAttachment, kind: 'file' | 'image' | 'video' | 'directory'): boolean {
  if (attachment.unavailable === true) return true;
  if (kind === 'directory') return !attachment.path && !attachment.url;
  return !attachment.path && !attachment.url && !attachment.thumbnail;
}

function AttachmentCopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  const onCopy = useCallback(() => {
    if (!navigator.clipboard) return;
    void navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopied(true);
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  }, [value]);
  return (
    <button type="button" aria-label={label} title={copied ? 'Copied' : label} onClick={onCopy} className={COPY_BUTTON_CLASS}>
      <CopyIcon size={12} className="shrink-0" />
    </button>
  );
}

function AttachmentKindIcon({ kind, attachment }: { kind: 'file' | 'image' | 'video' | 'directory'; attachment: ConversationAttachment }) {
  if (kind === 'directory') return <FolderIcon size={14} />;
  if (kind === 'image') return <ImageIcon size={14} />;
  if (kind === 'video') return <VideoIcon size={14} />;
  const href = externalHref(attachment);
  if (href || attachment.kind === 'url') return <LinkIcon size={14} />;
  return <FileIcon size={14} />;
}

interface MediaEntry {
  attachment: ConversationAttachment;
  kind: 'image' | 'video';
  src?: string;
  name: string;
  key: string;
}

function MediaThumbnail({
  entry,
  onOpen,
  onUnavailable,
}: {
  entry: MediaEntry;
  onOpen: () => void;
  onUnavailable: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = entry.src ? (getProxiedImageSrc(entry.src) ?? entry.src) : undefined;

  if (!resolvedSrc) {
    return (
      <span className={MEDIA_PLACEHOLDER_CLASS} title={entry.name}>
        {entry.kind === 'video' ? <VideoIcon size={16} /> : <ImageIcon size={16} />}
      </span>
    );
  }

  if (failed) {
    return (
      <span className={MEDIA_PLACEHOLDER_CLASS} title={entry.name}>
        {entry.kind === 'video' ? <VideoIcon size={16} /> : <ImageIcon size={16} />}
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-label={`Open ${entry.kind === 'video' ? 'video' : 'image'} preview: ${entry.name}`}
      title={entry.name}
      onClick={onOpen}
      className={`${MEDIA_TILE_CLASS} cursor-pointer bg-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default`}
    >
      <img
        src={resolvedSrc}
        alt={entry.name}
        draggable={false}
        decoding="async"
        loading="lazy"
        onError={() => {
          setFailed(true);
          onUnavailable();
        }}
        className="size-full rounded-small object-cover"
      />
      {entry.kind === 'video' ? (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-default/30 text-default">
          <PlayIcon size={16} />
        </span>
      ) : null}
    </button>
  );
}

function AttachmentChip({ attachment }: { attachment: ConversationAttachment }) {
  const kind = resolveKind(attachment);
  const unavailable = isUnavailable(attachment, kind);
  const name = displayName(attachment);
  const href = unavailable ? undefined : externalHref(attachment);
  const lineRangeLabel = attachment.lineRange ? formatLineRange(attachment.lineRange) : null;
  const sizeLabel = formatAttachmentSize(attachment.size);
  const copy = unavailable ? null : copyValue(attachment);
  const interactiveClass = href ? CHIP_INTERACTIVE_CLASS : '';
  const className = `${CHIP_BASE_CLASS} ${unavailable ? CHIP_UNAVAILABLE_CLASS : interactiveClass}`.trim();

  const content = (
    <>
      <span className={CHIP_ICON_CLASS}>
        <AttachmentKindIcon kind={kind} attachment={attachment} />
      </span>
      <span className={CHIP_LABEL_CLASS}>{name}</span>
      {lineRangeLabel ? <span className={CHIP_LINE_RANGE_CLASS}>{lineRangeLabel}</span> : null}
      {sizeLabel && !lineRangeLabel ? <span className={CHIP_SIZE_CLASS}>{sizeLabel}</span> : null}
      {unavailable ? <span className="shrink-0 text-caption text-muted">Unavailable</span> : null}
    </>
  );

  if (href) {
    return (
      <span className="inline-flex max-w-full items-center">
        <a
          href={href}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={`Open attachment ${name}`}
          title={name}
          className={className}
        >
          {content}
        </a>
        {copy ? <AttachmentCopyButton value={copy.value} label={copy.label} /> : null}
      </span>
    );
  }

  return (
    <span className="inline-flex max-w-full items-center">
      <span
        aria-disabled={unavailable ? 'true' : undefined}
        title={unavailable ? `${name} · Unavailable` : name}
        className={className}
      >
        {content}
      </span>
      {copy ? <AttachmentCopyButton value={copy.value} label={copy.label} /> : null}
    </span>
  );
}

export function MessageAttachments({ attachments, className }: MessageAttachmentsProps) {
  if (!attachments || attachments.length === 0) return null;

  const mediaEntries: MediaEntry[] = [];
  const otherAttachments: ConversationAttachment[] = [];
  attachments.forEach((attachment, index) => {
    const kind = resolveKind(attachment);
    if ((kind === 'image' || kind === 'video') && !isUnavailable(attachment, kind)) {
      mediaEntries.push({
        attachment,
        kind,
        src: mediaSrc(attachment),
        name: displayName(attachment),
        key: attachment.id ?? `${attachment.path ?? attachment.url ?? attachment.name ?? 'attachment'}:${index}`,
      });
    } else {
      otherAttachments.push(attachment);
    }
  });

  return <MessageAttachmentsBody mediaEntries={mediaEntries} otherAttachments={otherAttachments} className={className} />;
}

function MessageAttachmentsBody({
  mediaEntries,
  otherAttachments,
  className,
}: {
  mediaEntries: MediaEntry[];
  otherAttachments: ConversationAttachment[];
  className?: string;
}) {
  const [failedKeys, setFailedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  const markFailed = useCallback((key: string) => {
    setFailedKeys((current) => {
      if (current.has(key)) return current;
      const next = new Set(current);
      next.add(key);
      return next;
    });
  }, []);

  const visibleMedia = mediaEntries.filter((entry) => !failedKeys.has(entry.key));
  const shownMedia = visibleMedia.slice(0, MAX_VISIBLE_MEDIA);
  const overflowCount = Math.max(0, visibleMedia.length - shownMedia.length);
  const previewEntry = shownMedia.find((entry) => entry.key === previewKey) ?? null;
  const videoPreviewEntry = previewEntry && previewEntry.kind === 'video' && previewEntry.src ? previewEntry : null;

  useEffect(() => {
    if (!videoPreviewEntry) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreviewKey(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [videoPreviewEntry]);

  const rootClassName = className ?? 'flex min-w-0 max-w-full flex-col gap-2';
  if (shownMedia.length === 0 && otherAttachments.length === 0) return null;

  return (
    <div className={rootClassName} data-message-attachments="">
      {shownMedia.length > 0 ? (
        <div className={MEDIA_ROW_CLASS} data-user-message-media="">
          {shownMedia.map((entry) => (
            <MediaThumbnail
              key={entry.key}
              entry={entry}
              onOpen={() => setPreviewKey(entry.key)}
              onUnavailable={() => markFailed(entry.key)}
            />
          ))}
          {overflowCount > 0 ? (
            <span className={OVERFLOW_CLASS}>
              +{overflowCount}
              <span className="sr-only"> more attachments</span>
            </span>
          ) : null}
        </div>
      ) : null}
      {otherAttachments.length > 0 ? (
        <div className={CHIP_ROW_CLASS}>
          {otherAttachments.map((attachment, index) => (
            <AttachmentChip key={attachment.id ?? `${attachment.path ?? attachment.url ?? attachment.name ?? 'attachment'}:${index}`} attachment={attachment} />
          ))}
        </div>
      ) : null}
      {previewEntry && previewEntry.kind === 'image' && previewEntry.src ? (
        <ImagePreview
          open
          src={previewEntry.src}
          name={previewEntry.name}
          alt={previewEntry.name}
          onOpenChange={(open) => {
            if (!open) setPreviewKey(null);
          }}
        />
      ) : null}
      {videoPreviewEntry?.src ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={videoPreviewEntry.name}
          className="fixed inset-0 z-50 flex items-center justify-center bg-image-preview-backdrop p-6"
          onClick={() => setPreviewKey(null)}
        >
          <video
            src={getProxiedImageSrc(videoPreviewEntry.src) ?? videoPreviewEntry.src}
            controls
            autoPlay
            className="max-h-full max-w-full rounded-small"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      ) : null}
    </div>
  );
}

export default MessageAttachments;
