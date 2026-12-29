import { useEffect, useMemo, useState } from 'react';
import {
  EXTENSION_CANVAS_URL_NOT_ALLOWED_MESSAGE,
  canvasLoadingLabel,
  type CanvasInstance,
} from '@shared/domain/canvases';
import { CanvasLoadingOverlay, type CanvasLoadingBackground } from './CanvasLoadingOverlay';
import { Button } from '@/components/ui';

export interface ExtensionCanvasViewProps {
  canvas: CanvasInstance;
  isVisible?: boolean;
  preserveFocus?: boolean;
  background?: CanvasLoadingBackground;
  loadingLabel?: string;
  showLoadingOverlay?: boolean;
  onLoadingStateChange?: (state: { loading: boolean; label: string; immediateHide: boolean }) => void;
  onRetry?: () => void;
  onError?: (message: string) => void;
}

function isAllowedExtensionUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function ExtensionCanvasView({
  canvas,
  isVisible = true,
  background = 'default',
  loadingLabel,
  showLoadingOverlay = true,
  onLoadingStateChange,
  onRetry,
  onError,
}: ExtensionCanvasViewProps) {
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const allowed = isAllowedExtensionUrl(canvas.url);
  const label = useMemo(() => loadingLabel ?? canvasLoadingLabel(canvas.title, 'loading'), [canvas.title, loadingLabel]);
  const ready = allowed && canvas.status === 'ready' && frameLoaded && loadError === null;
  const loading = isVisible && allowed && !ready && canvas.error === undefined;
  const message = canvas.error ?? loadError ?? (allowed ? null : EXTENSION_CANVAS_URL_NOT_ALLOWED_MESSAGE);

  useEffect(() => {
    setFrameLoaded(false);
    setLoadError(null);
  }, [canvas.url, canvas.reloadRevision]);

  useEffect(() => {
    if (canvas.error && onError) onError(canvas.error);
  }, [canvas.error, onError]);

  useEffect(() => {
    onLoadingStateChange?.({ loading, label, immediateHide: message !== null || !isVisible });
  }, [loading, label, message, isVisible, onLoadingStateChange]);

  const rootClass = `relative h-full w-full overflow-hidden ${background === 'muted' ? 'bg-muted' : 'bg-default'}`;
  const canRetry = message !== null && canvas.status === 'error' && onRetry !== undefined;

  return (
    <div className={rootClass}>
      <div
        className="h-full w-full focus-visible:outline-2 focus-visible:outline-focus-default"
        data-extension-canvas-native-host=""
        data-native-webview-label={`${canvas.canvasId}-${canvas.instanceId}`}
        data-native-canvas-resize={ready ? undefined : ''}
        role="group"
        aria-label={canvas.title}
        tabIndex={0}
      >
        {allowed ? (
          <iframe
            key={`${canvas.url}\n${canvas.reloadRevision ?? 0}`}
            title={canvas.title}
            src={canvas.url}
            className="h-full w-full border-0"
            onLoad={() => setFrameLoaded(true)}
            onError={() => {
              setLoadError('This extension canvas could not be loaded.');
              setFrameLoaded(false);
            }}
          />
        ) : null}
      </div>
      {showLoadingOverlay ? (
        <CanvasLoadingOverlay loading={loading} label={label} background={background} immediateHide={message !== null || !isVisible} />
      ) : null}
      {message !== null ? (
        <div className={`absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center ${background === 'muted' ? 'bg-muted' : 'bg-default'}`}>
          <p className="max-w-sm text-body-ui text-muted" data-selectable="true">
            {message}
          </p>
          {canRetry ? (
            <Button size="small" onClick={onRetry}>Try again</Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default ExtensionCanvasView;
