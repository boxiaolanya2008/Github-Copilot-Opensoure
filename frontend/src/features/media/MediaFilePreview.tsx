import { useRef, type ReactNode } from 'react';
import { Video } from './Video';
import { CopyIcon } from './icons';
import { getProxiedImageSrc } from './useProxiedImageSrc';

export type MediaFileKind = 'image' | 'audio' | 'video';

export interface MediaFilePreviewProps {
  kind: MediaFileKind;
  src: string;
  filePath: string;
  onError?: () => void;
  contentClassName?: string;
  overlay?: ReactNode;
}

export function MediaFilePreview({ kind, src, filePath, onError, contentClassName, overlay }: MediaFilePreviewProps) {
  const mediaRef = useRef<HTMLMediaElement | null>(null);

  const resolvedSrc = kind === 'image' ? (getProxiedImageSrc(src) ?? src) : src;
  const containerClassName = `relative flex min-h-0 flex-1 items-center justify-center overflow-hidden ${contentClassName ?? ''}`;

  return (
    <div className={containerClassName}>
      {kind === 'audio' ? (
        <audio
          ref={(node) => {
            mediaRef.current = node;
          }}
          src={resolvedSrc}
          controls
          preload="metadata"
          onError={onError}
          aria-label={`Audio preview: ${filePath}`}
          className="w-[90%]"
          data-testid="file-content-audio"
        />
      ) : kind === 'video' ? (
        <Video
          ref={(node) => {
            mediaRef.current = node;
          }}
          src={resolvedSrc}
          controls
          preload="metadata"
          onError={onError}
          aria-label={`Video preview: ${filePath}`}
          className="max-h-[90%] max-w-[90%]"
          data-testid="file-content-video"
        />
      ) : (
        <img
          src={resolvedSrc}
          alt={filePath}
          style={{ maxWidth: '90%', maxHeight: '90%' }}
          className="max-h-[90%] max-w-[90%] object-contain"
          data-testid="file-content-image"
        />
      )}
      {overlay}
    </div>
  );
}

export interface ImageFilePreviewProps {
  src: string;
  filePath: string;
  onCopyImage?: () => void;
}

export function ImageFilePreview({ src, filePath, onCopyImage }: ImageFilePreviewProps) {
  const resolvedSrc = getProxiedImageSrc(src) ?? src;
  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
      <img
        src={resolvedSrc}
        alt={filePath}
        style={{ maxWidth: '90%', maxHeight: '90%' }}
        className="max-h-[90%] max-w-[90%] object-contain"
        data-testid="file-content-image"
      />
      {onCopyImage ? (
        <div className="absolute top-2 right-2 z-10 flex h-7 items-center rounded-full border border-muted surface-floating px-1.5 shadow-floating-small">
          <button
            type="button"
            aria-label="Copy image"
            title="Copy image"
            onClick={onCopyImage}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-muted"
          >
            <CopyIcon />
          </button>
        </div>
      ) : null}
    </div>
  );
}
