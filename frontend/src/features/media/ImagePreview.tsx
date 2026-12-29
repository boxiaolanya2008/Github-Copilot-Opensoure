import { useEffect, useState, type CSSProperties } from 'react';
import {
  MEDIA_PREVIEW_BACKGROUND_LABELS,
  MEDIA_PREVIEW_BACKGROUND_ORDER,
  type MediaPreviewBackground,
} from '@shared/domain/browser';
import { cx } from '@/lib/utils';
import './media.css';

export interface ImagePreviewProps {
  src: string;
  alt: string;
  title?: string;
  className?: string;
}

const ZOOM_MIN = 25;
const ZOOM_MAX = 400;
const ZOOM_STEP = 25;

function nextBackground(current: MediaPreviewBackground): MediaPreviewBackground {
  const index = MEDIA_PREVIEW_BACKGROUND_ORDER.indexOf(current);
  return MEDIA_PREVIEW_BACKGROUND_ORDER[(index + 1) % MEDIA_PREVIEW_BACKGROUND_ORDER.length];
}

export function ImagePreview({ src, alt, title, className }: ImagePreviewProps) {
  const [zoom, setZoom] = useState(100);
  const [background, setBackground] = useState<MediaPreviewBackground>('auto');
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setZoom(100);
    setFailed(false);
    setReloadKey((value) => value + 1);
  }, [src]);

  const backgroundLabel = MEDIA_PREVIEW_BACKGROUND_LABELS[background];
  const zoomStyle = { '--media-preview-zoom': zoom / 100 } as CSSProperties;

  return (
    <div className={cx('media-image-preview', className)}>
      <div className="media-image-preview-stage" data-background={background}>
        {failed ? (
          <div className="media-image-preview-error" role="alert">
            <span className="media-image-preview-error-glyph" aria-hidden="true">
              ▧
            </span>
            <p className="media-image-preview-error-text">This image could not be previewed.</p>
            <button
              type="button"
              className="ui-btn ui-btn--sm"
              onClick={() => {
                setFailed(false);
                setReloadKey((value) => value + 1);
              }}
            >
              Reload
            </button>
          </div>
        ) : (
          <img
            key={`${src}:${reloadKey}`}
            className="media-image-preview-image"
            src={src}
            alt={alt}
            title={title}
            draggable={false}
            referrerPolicy="no-referrer"
            style={zoomStyle}
            onError={() => setFailed(true)}
          />
        )}
        <div className="media-image-preview-controls" role="toolbar" aria-label="Image preview controls">
          <button
            type="button"
            className="media-preview-control"
            aria-label="Zoom out"
            title="Zoom out"
            disabled={zoom <= ZOOM_MIN}
            onClick={() => setZoom((value) => Math.max(ZOOM_MIN, value - ZOOM_STEP))}
          >
            −
          </button>
          <button
            type="button"
            className="media-preview-control media-preview-control--label"
            aria-label="Reset zoom"
            title="Reset zoom"
            onClick={() => setZoom(100)}
          >
            {zoom}%
          </button>
          <button
            type="button"
            className="media-preview-control"
            aria-label="Zoom in"
            title="Zoom in"
            disabled={zoom >= ZOOM_MAX}
            onClick={() => setZoom((value) => Math.min(ZOOM_MAX, value + ZOOM_STEP))}
          >
            +
          </button>
          <span className="media-preview-control-divider" aria-hidden="true" />
          <button
            type="button"
            className="media-preview-control"
            aria-label={`Preview background: ${backgroundLabel}`}
            title={`Preview background: ${backgroundLabel}`}
            onClick={() => setBackground((value) => nextBackground(value))}
          >
            ◐
          </button>
        </div>
      </div>
      <div className="media-image-preview-caption">
        <span className="media-image-preview-title">{title ?? alt}</span>
        <a className="media-image-preview-open" href={src} target="_blank" rel="noopener noreferrer">
          Open original
        </a>
      </div>
    </div>
  );
}
