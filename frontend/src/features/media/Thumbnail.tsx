import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { THUMBNAIL_DIMENSIONS, type ThumbnailSize } from '@shared/domain/browser';
import { cx } from '@/lib/utils';
import './media.css';

export interface ThumbnailProps {
  src?: string | null;
  alt: string;
  size?: ThumbnailSize;
  title?: string;
  fill?: boolean;
  iconFallback?: ReactNode;
  className?: string;
}

type ThumbnailStatus = 'loading' | 'ready' | 'error';

export function Thumbnail({
  src,
  alt,
  size = 'medium',
  title,
  fill = false,
  iconFallback,
  className,
}: ThumbnailProps) {
  const [status, setStatus] = useState<ThumbnailStatus>(src ? 'loading' : 'error');

  useEffect(() => {
    setStatus(src ? 'loading' : 'error');
  }, [src]);

  const dimension = THUMBNAIL_DIMENSIONS[size];
  const style: CSSProperties | undefined = fill ? undefined : { width: dimension, height: dimension };
  const showImage = Boolean(src) && status !== 'error';
  const state = showImage ? status : 'fallback';

  return (
    <span
      className={cx('media-thumbnail', `media-thumbnail--${size}`, fill && 'is-fill', !showImage && 'is-fallback', className)}
      style={style}
      title={title ?? alt}
      data-thumbnail-state={state}
    >
      {showImage ? (
        <img
          key={src}
          className={cx('media-thumbnail-image', status === 'ready' && 'is-visible')}
          src={src ?? undefined}
          alt={alt}
          draggable={false}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setStatus('ready')}
          onError={() => setStatus('error')}
        />
      ) : (
        <span className="media-thumbnail-fallback" aria-hidden="true">
          {iconFallback ?? '▧'}
        </span>
      )}
    </span>
  );
}
