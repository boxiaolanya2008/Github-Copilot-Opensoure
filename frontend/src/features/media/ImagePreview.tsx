import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { imagePreviewButtonsClassName } from './imagePreviewButtonsClassName';
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, CopyIcon, DownloadIcon, ZoomInIcon, ZoomOutIcon } from './icons';
import { getProxiedImageSrc } from './useProxiedImageSrc';

const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 4;

export interface ImagePreviewProps {
  open: boolean;
  src?: string | null;
  name?: string;
  alt?: string;
  onOpenChange: (open: boolean) => void;
  onOpenInDefaultApp?: () => void;
  onCopyImage?: () => void;
  onDownload?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  hasPrevious?: boolean;
  hasNext?: boolean;
}

const PREVIEW_BUTTON_CLASS = 'inline-flex size-8 shrink-0 items-center justify-center rounded-full text-current focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

export function ImagePreview({
  open,
  src,
  name,
  alt,
  onOpenChange,
  onOpenInDefaultApp,
  onCopyImage,
  onDownload,
  onPrevious,
  onNext,
  hasPrevious = false,
  hasNext = false,
}: ImagePreviewProps) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (open) setZoom(1);
  }, [open, src]);

  const zoomIn = useCallback(() => setZoom((value) => ZOOM_STEPS.find((step) => step > value + 1e-4) ?? ZOOM_MAX), []);
  const zoomOut = useCallback(() => setZoom((value) => [...ZOOM_STEPS].reverse().find((step) => step < value - 1e-4) ?? ZOOM_MIN), []);
  const resetZoom = useCallback(() => setZoom(1), []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onOpenChange(false);
        return;
      }
      if (event.key === 'ArrowLeft' && onPrevious && hasPrevious) {
        onPrevious();
        return;
      }
      if (event.key === 'ArrowRight' && onNext && hasNext) {
        onNext();
        return;
      }
      if (event.key === '+' || event.key === '=') {
        zoomIn();
        return;
      }
      if (event.key === '-') {
        zoomOut();
        return;
      }
      if (event.key === '0') {
        resetZoom();
        return;
      }
      if (event.key === '1') {
        setZoom(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange, onPrevious, onNext, hasPrevious, hasNext, zoomIn, zoomOut, resetZoom]);

  if (!open || !src || typeof document === 'undefined') return null;

  const resolvedSrc = getProxiedImageSrc(src) ?? src;
  const label = name?.trim() || alt?.trim() || 'Preview image';
  const percent = Math.round(zoom * 100);

  return createPortal(
    <>
      <div className="fixed inset-0 z-50 !bg-image-preview-backdrop" data-image-preview-transition-backdrop="" onClick={() => onOpenChange(false)} />
      <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
        <div
          role="dialog"
          aria-modal="true"
          aria-label={label}
          data-image-preview-dialog=""
          data-open="true"
          className={`pointer-events-auto relative !max-h-[calc(100vh-120px)] !w-[calc(100vw-120px)] !max-w-[calc(100vw-120px)] !overflow-visible !transition-none ${imagePreviewButtonsClassName}`}
        >
          <div data-testid="image-preview-viewport" className="image-preview-viewport relative isolate size-full min-h-0">
            <img
              src={resolvedSrc}
              alt={label}
              draggable={false}
              tabIndex={0}
              onDoubleClick={resetZoom}
              className="image-preview-image block size-full object-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
              style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
            />
            <p className="sr-only">
              Scroll or drag to pan. Pinch or hold Control or Command while scrolling to zoom. Double-click to zoom in, and again
              to fit the window. Press + or - to zoom in or out, 0 to fit the window, or 1 for 100%. When zoomed in, use the
              arrow keys to pan.
            </p>
            <div
              className="absolute left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-image-preview-control/70 p-1 text-image-preview-control"
              style={{ bottom: 'calc(50% - 50vh + 24px)' }}
            >
              <button type="button" className={PREVIEW_BUTTON_CLASS} aria-label="Zoom out" title="Zoom out" disabled={zoom <= ZOOM_MIN} onClick={zoomOut}>
                <ZoomOutIcon />
              </button>
              <button type="button" className="inline-flex h-8 min-w-12 shrink-0 items-center justify-center rounded-full px-1 text-body-ui leading-body-ui tabular-nums" aria-label={`${percent}% zoom`} onClick={resetZoom}>
                {percent}%
              </button>
              <button type="button" className={PREVIEW_BUTTON_CLASS} aria-label="Zoom in" title="Zoom in" disabled={zoom >= ZOOM_MAX} onClick={zoomIn}>
                <ZoomInIcon />
              </button>
            </div>
            <button
              type="button"
              aria-label="Close preview"
              title="Close preview"
              onClick={() => onOpenChange(false)}
              className="!absolute inline-flex size-10 shrink-0 items-center justify-center rounded-full surface-floating shadow-floating-small"
              style={{ top: 'calc(var(--window-content-top-inset, 0px) + 16px - 50vh + 50%)', right: 'calc(16px - 50vw + 50%)' }}
            >
              <CloseIcon size={18} />
            </button>
            {onCopyImage || onDownload ? (
              <>
                {onCopyImage ? (
                  <button
                    type="button"
                    aria-label="Copy image"
                    title="Copy image"
                    onClick={onCopyImage}
                    className="!absolute inline-flex size-10 shrink-0 items-center justify-center rounded-full surface-floating shadow-floating-small"
                    style={{ top: 'calc(var(--window-content-top-inset, 0px) + 16px - 50vh + 50%)', right: 'calc(50% + (96px - 50vw))' }}
                  >
                    <CopyIcon size={18} />
                  </button>
                ) : null}
                {onDownload ? (
                  <button
                    type="button"
                    aria-label="Download"
                    title="Download"
                    onClick={onDownload}
                    className="!absolute inline-flex size-10 shrink-0 items-center justify-center rounded-full surface-floating shadow-floating-small"
                    style={{ top: 'calc(var(--window-content-top-inset, 0px) + 16px - 50vh + 50%)', right: 'calc(50% + (56px - 50vw))' }}
                  >
                    <DownloadIcon size={18} />
                  </button>
                ) : null}
              </>
            ) : null}
            {onPrevious ? (
              <button
                type="button"
                aria-label={`Previous ${label}`}
                title={`Previous ${label}`}
                disabled={!hasPrevious}
                onClick={onPrevious}
                className="!absolute inline-flex size-10 shrink-0 items-center justify-center rounded-full surface-floating shadow-floating-small disabled:opacity-40"
                style={{ top: '50%', left: 16 }}
              >
                <ChevronLeftIcon size={18} />
              </button>
            ) : null}
            {onNext ? (
              <button
                type="button"
                aria-label={`Next ${label}`}
                title={`Next ${label}`}
                disabled={!hasNext}
                onClick={onNext}
                className="!absolute inline-flex size-10 shrink-0 items-center justify-center rounded-full surface-floating shadow-floating-small disabled:opacity-40"
                style={{ top: '50%', right: 16 }}
              >
                <ChevronRightIcon size={18} />
              </button>
            ) : null}
            {onOpenInDefaultApp ? (
              <button
                type="button"
                onClick={onOpenInDefaultApp}
                className="!absolute inline-flex h-9 shrink-0 items-center justify-center rounded-full surface-floating px-3 text-body-small shadow-floating-small"
                style={{ bottom: 'calc(50% - 50vh + 64px)', left: '50%', transform: 'translateX(-50%)' }}
              >
                Open in default app
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
