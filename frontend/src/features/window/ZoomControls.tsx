import { useZoom } from '../../lib/native';
import { cx } from '../../lib/utils';

export interface ZoomControlsProps {
  className?: string;
  showReset?: boolean;
}

export function ZoomControls({ className, showReset = true }: ZoomControlsProps) {
  const { zoom, canZoomIn, canZoomOut, zoomIn, zoomOut, resetZoom } = useZoom();
  const percent = Math.round(zoom * 100);

  return (
    <div className={cx('window-zoom-controls', className)} role="group" aria-label="Zoom controls">
      <button
        type="button"
        className="window-zoom-button"
        onClick={zoomOut}
        disabled={!canZoomOut}
        aria-label="Zoom out"
        title="Zoom out"
      >
        <span aria-hidden="true">−</span>
      </button>
      {showReset ? (
        <button
          type="button"
          className="window-zoom-value"
          onClick={resetZoom}
          aria-label={`Zoom ${percent} percent. Reset to 100 percent`}
          title="Reset zoom to 100%"
        >
          {percent}%
        </button>
      ) : (
        <span className="window-zoom-value" aria-live="polite">
          {percent}%
        </span>
      )}
      <button
        type="button"
        className="window-zoom-button"
        onClick={zoomIn}
        disabled={!canZoomIn}
        aria-label="Zoom in"
        title="Zoom in"
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
