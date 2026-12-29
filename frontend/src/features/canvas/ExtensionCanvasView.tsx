import { useEffect, useState } from 'react';
import {
  isExtensionCanvasKind,
  parseExtensionCanvasKind,
  type CanvasRecord,
  type CanvasStateValue,
} from '@shared/domain/canvases';
import { CanvasIcon } from './CanvasIcon';
import { CanvasErrorState } from './CanvasStates';

interface ExtensionCanvasMeta {
  url: string;
  extensionId: string | null;
  canvasId: string | null;
}

function isAllowedExtensionUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function readExtensionMeta(canvas: CanvasRecord): ExtensionCanvasMeta {
  const state = canvas.state as CanvasStateValue;
  const parsed = isExtensionCanvasKind(canvas.kind) ? parseExtensionCanvasKind(canvas.kind) : null;
  return {
    url: typeof state.url === 'string' ? state.url.trim() : '',
    extensionId: typeof state.extensionId === 'string' ? state.extensionId : parsed?.extensionId ?? null,
    canvasId: typeof state.canvasId === 'string' ? state.canvasId : parsed?.canvasId ?? null,
  };
}

export interface ExtensionCanvasViewProps {
  canvas: CanvasRecord;
}

export function ExtensionCanvasView({ canvas }: ExtensionCanvasViewProps) {
  const meta = readExtensionMeta(canvas);
  const [reloadRevision, setReloadRevision] = useState(0);
  const [frameLoaded, setFrameLoaded] = useState(false);

  useEffect(() => {
    setFrameLoaded(false);
    setReloadRevision(0);
  }, [canvas.id, meta.url]);

  if (meta.url.length === 0) {
    return (
      <div className="canvas-extension-placeholder" data-testid="extension-canvas-placeholder">
        <CanvasIcon icon="extension" className="canvas-extension-badge" />
        <p className="canvas-state-title">{canvas.title}</p>
        <p className="canvas-state-description">
          This extension canvas has no page URL yet. Extension canvases render in an isolated sandboxed frame once the extension
          provides a URL.
        </p>
        <div className="canvas-frame-meta">
          {meta.extensionId ? <span className="ui-badge">{meta.extensionId}</span> : null}
          {meta.canvasId ? <span className="ui-badge">{meta.canvasId}</span> : null}
        </div>
      </div>
    );
  }

  if (!isAllowedExtensionUrl(meta.url)) {
    return <CanvasErrorState title="Blocked canvas URL" message="This extension canvas URL is not allowed." />;
  }

  const host = (() => {
    try {
      return new URL(meta.url).host;
    } catch {
      return meta.url;
    }
  })();

  return (
    <div className="canvas-extension-view" data-testid="extension-canvas-view">
      <div className="canvas-toolbar">
        <CanvasIcon icon="extension" />
        <span>{host}</span>
        <span className="ui-badge">Sandboxed</span>
        <span className="canvas-toolbar-grow" />
        <button type="button" className="ui-btn ui-btn--sm" onClick={() => setReloadRevision((value) => value + 1)}>
          Reload
        </button>
        <a className="ui-btn ui-btn--sm" href={meta.url} target="_blank" rel="noopener noreferrer">
          Open in browser
        </a>
      </div>
      <div className="canvas-extension-frame">
        <iframe
          key={`${meta.url}:${reloadRevision}`}
          src={meta.url}
          title={canvas.title}
          sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"
          referrerPolicy="no-referrer"
          onLoad={() => setFrameLoaded(true)}
        />
        {!frameLoaded ? (
          <div className="canvas-overlay" role="status" aria-live="polite">
            <span className="ui-spinner" aria-hidden="true" />
            Loading extension canvas…
          </div>
        ) : null}
      </div>
    </div>
  );
}
