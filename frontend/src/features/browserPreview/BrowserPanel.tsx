import { useCallback, useEffect, useState } from 'react';
import {
  BROWSER_ZOOM_STEP,
  DEFAULT_BROWSER_START_URL,
  browserHostLabel,
  clampBrowserZoom,
} from '@shared/domain/browser';
import { cx } from '@/lib/utils';
import { BrowserAddressBar } from './BrowserAddressBar';
import { BrowserHistoryMenu } from './BrowserHistoryMenu';
import { BrowserOptionsMenu, type BrowserPreviewMode } from './BrowserOptionsMenu';
import { BrowserPreviewViewport } from './BrowserPreviewViewport';
import { BrowserTabStrip } from './BrowserTabStrip';
import { useBrowserController } from './useBrowserController';
import './browserPreview.css';

export interface BrowserPanelProps {
  initialUrl?: string;
  embedded?: boolean;
  className?: string;
}

export function BrowserPanel({ initialUrl, embedded = false, className }: BrowserPanelProps) {
  const controller = useBrowserController({ initialUrl });
  const [zoom, setZoom] = useState(1);
  const [previewMode, setPreviewMode] = useState<BrowserPreviewMode>('embed');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sharedWithAgent, setSharedWithAgent] = useState(false);

  const { activeTab, activeTabId } = controller;

  useEffect(() => {
    setHistoryOpen(false);
    setSharedWithAgent(false);
  }, [activeTabId]);

  const handleOpenNew = useCallback(() => {
    void controller.openTab();
  }, [controller]);

  const handleNavigate = useCallback(
    (url: string) => {
      if (!activeTabId) return;
      setHistoryOpen(false);
      void controller.navigate(activeTabId, url);
    },
    [activeTabId, controller],
  );

  const handleSelectHistory = useCallback(
    (index: number) => {
      if (!activeTabId) return;
      setHistoryOpen(false);
      void controller.navigateToHistory(activeTabId, index);
    },
    [activeTabId, controller],
  );

  const handleZoomIn = useCallback(() => setZoom((value) => clampBrowserZoom(value + BROWSER_ZOOM_STEP)), []);
  const handleZoomOut = useCallback(() => setZoom((value) => clampBrowserZoom(value - BROWSER_ZOOM_STEP)), []);
  const handleResetZoom = useCallback(() => setZoom(1), []);
  const handleTogglePreviewMode = useCallback(
    () => setPreviewMode((mode) => (mode === 'embed' ? 'summary' : 'embed')),
    [],
  );
  const handleRetryEmbed = useCallback(() => {
    setPreviewMode('embed');
    if (activeTabId) controller.reload(activeTabId);
  }, [activeTabId, controller]);

  return (
    <section
      className={cx('browser-preview', embedded && 'is-embedded', className)}
      aria-label="Browser preview"
      data-backend-synced={controller.backendSynced ? 'true' : 'false'}
    >
      {embedded ? null : (
        <BrowserTabStrip
          tabs={controller.tabs}
          activeTabId={activeTabId}
          onSelect={controller.selectTab}
          onClose={(id) => void controller.closeTab(id)}
          onOpenNew={handleOpenNew}
        />
      )}
      <div className="browser-preview-toolbar-wrap">
        <div className="browser-preview-toolbar">
          <BrowserAddressBar
            tab={activeTab}
            onNavigate={handleNavigate}
            onBack={() => {
              if (activeTabId) void controller.goBack(activeTabId);
            }}
            onForward={() => {
              if (activeTabId) void controller.goForward(activeTabId);
            }}
            onReload={() => {
              if (activeTabId) controller.reload(activeTabId);
            }}
            historyOpen={historyOpen}
            onToggleHistory={() => setHistoryOpen((value) => !value)}
            sharedWithAgent={sharedWithAgent}
            onToggleShare={() => setSharedWithAgent((value) => !value)}
          >
            {embedded ? (
              <button
                type="button"
                className="ui-icon-btn browser-preview-icon-btn"
                aria-label="New tab"
                title="New tab"
                onClick={handleOpenNew}
              >
                +
              </button>
            ) : null}
            <BrowserOptionsMenu
              zoom={zoom}
              previewMode={previewMode}
              openExternalUrl={activeTab?.url ?? null}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
              onResetZoom={handleResetZoom}
              onTogglePreviewMode={handleTogglePreviewMode}
            />
          </BrowserAddressBar>
        </div>
        {historyOpen && activeTab ? (
          <BrowserHistoryMenu tab={activeTab} onSelect={handleSelectHistory} onClose={() => setHistoryOpen(false)} />
        ) : null}
      </div>
      {controller.error ? (
        <div className="browser-preview-error" role="alert">
          <span>{controller.error}</span>
          <button type="button" className="ui-btn ui-btn--sm ui-btn--ghost" onClick={controller.dismissError}>
            Dismiss
          </button>
        </div>
      ) : null}
      <BrowserPreviewViewport
        tab={activeTab}
        reloadNonce={controller.reloadNonce}
        zoom={zoom}
        previewMode={previewMode}
        onLoaded={controller.markLoaded}
        onNewTab={handleOpenNew}
        onRetryEmbed={handleRetryEmbed}
      />
      <footer className="browser-preview-status">
        <span className="browser-preview-status-host" title={activeTab?.url ?? DEFAULT_BROWSER_START_URL}>
          {activeTab ? browserHostLabel(activeTab.url) : 'No tab open'}
        </span>
        <span className="browser-preview-status-spacer" />
        {sharedWithAgent ? <span className="browser-preview-status-shared">Shared with agent</span> : null}
        <span className="browser-preview-status-zoom">Page zoom: {Math.round(zoom * 100)}%</span>
      </footer>
    </section>
  );
}
