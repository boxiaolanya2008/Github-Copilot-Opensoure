import type { CSSProperties } from 'react';
import { mediaKindFromSrc, type MediaItem } from '@shared/domain/browser';
import { cx } from '@/lib/utils';
import './media.css';
import { Thumbnail } from './Thumbnail';

export interface MediaGridProps {
  items: MediaItem[];
  columns?: number;
  selectedId?: string | null;
  emptyLabel?: string;
  className?: string;
  onSelect?: (item: MediaItem) => void;
}

export function MediaGrid({
  items,
  columns,
  selectedId,
  emptyLabel = 'No media items.',
  className,
  onSelect,
}: MediaGridProps) {
  if (items.length === 0) {
    return <div className={cx('media-grid-empty', className)}>{emptyLabel}</div>;
  }

  const style: CSSProperties | undefined = columns
    ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }
    : undefined;
  const selectable = Boolean(onSelect);

  return (
    <ul className={cx('media-grid', className)} style={style}>
      {items.map((item) => {
        const kind = item.kind ?? mediaKindFromSrc(item.src);
        const isVideo = kind === 'video';
        const label = item.title ?? item.alt;
        return (
          <li key={item.id} className={cx('media-grid-item', selectedId === item.id && 'is-selected')}>
            <button
              type="button"
              className={cx('media-grid-card', !selectable && 'is-static')}
              disabled={!selectable}
              aria-pressed={selectable ? selectedId === item.id : undefined}
              aria-label={item.alt}
              title={label}
              onClick={() => onSelect?.(item)}
            >
              <span className="media-grid-preview">
                {isVideo ? (
                  <>
                    {item.poster ? (
                      <img className="media-grid-poster" src={item.poster} alt="" draggable={false} />
                    ) : (
                      <video className="media-grid-video" src={item.src} preload="metadata" muted playsInline />
                    )}
                    <span className="media-grid-play" aria-hidden="true">
                      ▶
                    </span>
                  </>
                ) : (
                  <Thumbnail src={item.src} alt={item.alt} size="large" fill />
                )}
              </span>
              <span className="media-grid-meta">
                <span className="media-grid-title">{label}</span>
                <span className="media-grid-kind">{kind}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
