import { useEffect, useRef, useState } from 'react';
import {
  browserHostLabel,
  browserTabDisplayTitle,
  isLocalDevHost,
  isSecureBrowserUrl,
  type BrowserTab,
} from '@shared/domain/browser';
import type { BrowserPreviewMode } from './BrowserOptionsMenu';

const EMBED_LOAD_TIMEOUT_MS = 2500;

export interface BrowserPreviewViewportProps {
  tab: BrowserTab | null;
  reloadNonce: number;
  zoom: number;
  previewMode: BrowserPreviewMode;
  onLoaded: (id: string) => void;
  onNewTab: () => void;
  onRetryEmbed: () => void;
}

function hostInitial(tab: BrowserTab): string {
  const host = browserHostLabel(tab.url);
  const letter = host.replace(/^[^a-z0-9]+/i, '').charAt(0);
  return letter ? letter.toUpperCase() : '•';
}

export function BrowserPreviewViewport({
  tab,
  reloadNonce,
  zoom,
  previewMode,
  onLoaded,
  onNewTab,
  onRetryEmbed,
}: BrowserPreviewViewportProps) {
  const loadSignature = `${tab?.id ?? ''}|${tab?.url ?? ''}|${reloadNonce}`;
  const loadedRef = useRef(false);
  const [embedTimedOut, setEmbedTimedOut] = useState(false);

  useEffect(() => {
    loadedRef.current = false;
    setEmbedTimedOut(false);
    if (!tab || previewMode !== 'embed') return;
    const timer = window.setTimeout(() => {
      if (!loadedRef.current) setEmbedTimedOut(true);
    }, EMBED_LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [loadSignature, previewMode]);

  if (!tab) {
    return (
      <div className="browser-preview-stage">
        <div className="browser-preview-empty">
          <div className="browser-preview-empty-glyph" aria-hidden="true">
            ◈
          </div>
          <h3 className="browser-preview-empty-title">Browse the web</h3>
          <p className="browser-preview-empty-text">Enter a URL in the address bar.</p>
          <button type="button" className="ui-btn ui-btn--primary" onClick={onNewTab}>
            New tab
          </button>
        </div>
      </div>
    );
  }

  const effectiveMode: BrowserPreviewMode = previewMode === 'summary' || embedTimedOut ? 'summary' : 'embed';
  const secure = isSecureBrowserUrl(tab.url);
  const host = browserHostLabel(tab.url);

  const handleLoad = () => {
    loadedRef.current = true;
    setEmbedTimedOut(false);
    onLoaded(tab.id);
  };

  if (effectiveMode === 'embed') {
    const invertedZoom = 1 / zoom;
    return (
      <div className="browser-preview-stage" data-preview-mode="embed">
        <iframe
          key={`${tab.id}:${reloadNonce}`}
          className="browser-preview-frame"
          src={tab.url}
          title={browserTabDisplayTitle(tab)}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="no-referrer"
          style={{
            width: `${invertedZoom * 100}%`,
            height: `${invertedZoom * 100}%`,
            transform: `scale(${zoom})`,
            transformOrigin: 'top left',
          }}
          onLoad={handleLoad}
        />
      </div>
    );
  }

  return (
    <div className="browser-preview-stage" data-preview-mode="summary">
      <div className="browser-preview-summary" role="region" aria-label="Page preview">
        <div className="browser-preview-summary-icon" aria-hidden="true">
          {hostInitial(tab)}
        </div>
        <h3 className="browser-preview-summary-title">{browserTabDisplayTitle(tab)}</h3>
        <p className="browser-preview-summary-host">{host}</p>
        <code className="browser-preview-summary-url">{tab.url}</code>
        <div className="browser-preview-summary-badges">
          <span className={`browser-preview-badge${secure ? ' is-secure' : ' is-insecure'}`}>
            {secure ? 'Secure connection' : 'Not secure'}
          </span>
          {isLocalDevHost(host) ? <span className="browser-preview-badge">Local dev host</span> : null}
        </div>
        {embedTimedOut ? (
          <p className="browser-preview-summary-notice">
            The embedded preview did not load. The site may refuse to be framed, or it is unreachable from here.
          </p>
        ) : (
          <p className="browser-preview-summary-notice">Preview card generated locally from the tab address.</p>
        )}
        <div className="browser-preview-summary-actions">
          <a className="ui-btn ui-btn--primary" href={tab.url} target="_blank" rel="noopener noreferrer">
            Open in browser
          </a>
          {embedTimedOut ? (
            <button type="button" className="ui-btn" onClick={onRetryEmbed}>
              Try embedded preview
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
