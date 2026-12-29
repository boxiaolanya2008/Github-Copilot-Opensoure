import { useEffect, useRef, useState } from 'react';
import { BROWSER_MAX_ZOOM, BROWSER_MIN_ZOOM } from '@shared/domain/browser';

export type BrowserPreviewMode = 'embed' | 'summary';

export interface BrowserOptionsMenuProps {
  zoom: number;
  previewMode: BrowserPreviewMode;
  openExternalUrl: string | null;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onTogglePreviewMode: () => void;
}

export function BrowserOptionsMenu({
  zoom,
  previewMode,
  openExternalUrl,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onTogglePreviewMode,
}: BrowserOptionsMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && event.target instanceof Node && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const zoomPercent = Math.round(zoom * 100);

  return (
    <div className="browser-preview-options" ref={containerRef}>
      <button
        type="button"
        className="ui-icon-btn browser-preview-icon-btn"
        aria-label="Browser options"
        title="Browser options"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
      >
        ⋯
      </button>
      {open ? (
        <div className="ui-menu-popup browser-preview-options-popup" role="menu" aria-label="Browser options">
          <div className="browser-preview-options-status">
            <span>Page zoom</span>
            <span>{zoomPercent}%</span>
          </div>
          <button
            type="button"
            role="menuitem"
            className="ui-menu-item"
            disabled={zoom >= BROWSER_MAX_ZOOM}
            onClick={onZoomIn}
          >
            Zoom in
          </button>
          <button
            type="button"
            role="menuitem"
            className="ui-menu-item"
            disabled={zoom <= BROWSER_MIN_ZOOM}
            onClick={onZoomOut}
          >
            Zoom out
          </button>
          <button type="button" role="menuitem" className="ui-menu-item" onClick={onResetZoom}>
            Reset to 100%
          </button>
          <div className="browser-preview-options-divider" />
          <button type="button" role="menuitem" className="ui-menu-item" onClick={onTogglePreviewMode}>
            {previewMode === 'embed' ? 'Show preview card' : 'Try embedded preview'}
          </button>
          {openExternalUrl ? (
            <a
              className="ui-menu-item browser-preview-options-link"
              role="menuitem"
              href={openExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              Open in browser
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
