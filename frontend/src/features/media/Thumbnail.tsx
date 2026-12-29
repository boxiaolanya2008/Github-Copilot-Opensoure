import { useState, type ReactNode } from 'react';
import { PlayIcon } from './icons';
import { getProxiedImageSrc } from './useProxiedImageSrc';

export interface ThumbnailProps {
  src?: string;
  alt?: string;
  kind?: 'image' | 'video';
  width?: number;
  height?: number;
  eager?: boolean;
  className?: string;
  fallback?: ReactNode;
  onClick?: () => void;
}

const MEDIA_THUMBNAIL_IMAGE_CLASS = 'size-full rounded-small object-cover border-0 border-overlay border-overlay-pure';

export function Thumbnail({ src, alt = '', kind = 'image', width, height, eager = false, className, fallback, onClick }: ThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const resolvedSrc = src ? (getProxiedImageSrc(src) ?? src) : undefined;
  const style = width && height ? { width, height } : undefined;

  const content =
    resolvedSrc && !failed ? (
      <span className="flex size-full items-center justify-center p-2">
        <img
          src={resolvedSrc}
          alt={alt}
          draggable={false}
          decoding="async"
          loading={eager ? undefined : 'lazy'}
          width={width}
          height={height}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`checkerboard rounded-small shadow-[0_0_0_1px_var(--border-color-default)] ${MEDIA_THUMBNAIL_IMAGE_CLASS} ${loaded ? '' : 'invisible'}`}
          style={style}
        />
        {kind === 'video' ? (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="inline-flex size-7 items-center justify-center rounded-full border border-muted surface-floating shadow-floating-small">
              <PlayIcon size={14} />
            </span>
          </span>
        ) : null}
      </span>
    ) : (
      <span className="flex size-full items-center justify-center p-2 text-muted">{fallback}</span>
    );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`relative block size-full overflow-hidden rounded-small text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default ${className ?? ''}`}>
        {content}
      </button>
    );
  }

  return <span className={`relative block size-full overflow-hidden ${className ?? ''}`}>{content}</span>;
}
