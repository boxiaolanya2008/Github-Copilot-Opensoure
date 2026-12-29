import { useEffect, useState } from 'react';
import type { BrowserCanvasState, CanvasRecord, CanvasStateValue } from '@shared/domain/canvases';
import { useCanvasDraft } from '../useCanvasDraft';

function readBrowserState(raw: CanvasStateValue): BrowserCanvasState {
  return {
    url: typeof raw.url === 'string' ? raw.url : '',
    title: typeof raw.title === 'string' ? raw.title : undefined,
  };
}

function normalizePreviewUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function BrowserCanvas({ canvas }: { canvas: CanvasRecord }) {
  const { draft, updateDraft } = useCanvasDraft(canvas, readBrowserState);
  const currentUrl = draft.url ?? '';
  const [address, setAddress] = useState(currentUrl);
  const [reloadRevision, setReloadRevision] = useState(0);
  const [visitedInvalid, setVisitedInvalid] = useState(false);

  useEffect(() => {
    setAddress(currentUrl);
    setVisitedInvalid(false);
  }, [canvas.id]);

  const normalized = normalizePreviewUrl(currentUrl);
  const commitAddress = () => {
    const next = normalizePreviewUrl(address);
    if (!next) {
      setVisitedInvalid(true);
      return;
    }
    setVisitedInvalid(false);
    const url = new URL(next);
    updateDraft({ url: next, title: url.hostname });
  };

  return (
    <>
      <div className="canvas-browser-bar">
        <button type="button" className="ui-btn ui-btn--sm" disabled={!normalized} onClick={() => setReloadRevision((value) => value + 1)}>
          Reload
        </button>
        <input
          className="ui-input canvas-toolbar-grow"
          aria-label="Address"
          placeholder="https://github.com"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commitAddress();
          }}
        />
        <button type="button" className="ui-btn ui-btn--sm ui-btn--primary" onClick={commitAddress}>
          Go
        </button>
      </div>
      {visitedInvalid ? (
        <div className="canvas-banner" role="alert">
          Enter an http(s) URL to preview.
        </div>
      ) : null}
      {normalized ? (
        <div className="canvas-browser-frame">
          <iframe
            key={`${normalized}:${reloadRevision}`}
            src={normalized}
            title={draft.title || 'Web preview'}
            sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"
            referrerPolicy="no-referrer"
          />
        </div>
      ) : (
        <div className="canvas-state">
          <p className="canvas-state-title">No page loaded</p>
          <p className="canvas-state-description">Enter a URL above to open a sandboxed browser preview.</p>
        </div>
      )}
    </>
  );
}
