import type { KeyboardEvent } from 'react';
import { browserHostLabel, browserTabDisplayTitle, type BrowserTab } from '@shared/domain/browser';
import { cx } from '@/lib/utils';

export interface BrowserTabStripProps {
  tabs: BrowserTab[];
  activeTabId: string | null;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onOpenNew: () => void;
}

function tabGlyph(tab: BrowserTab): string {
  const host = browserHostLabel(tab.url);
  const letter = host.replace(/^[^a-z0-9]+/i, '').charAt(0);
  return letter ? letter.toUpperCase() : '•';
}

export function BrowserTabStrip({ tabs, activeTabId, onSelect, onClose, onOpenNew }: BrowserTabStripProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>, id: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(id);
    }
  };

  return (
    <div className="browser-preview-tabstrip" role="tablist" aria-label="Browser tabs">
      <div className="browser-preview-tabs">
        {tabs.map((tab) => {
          const selected = tab.id === activeTabId;
          const title = browserTabDisplayTitle(tab);
          return (
            <div
              key={tab.id}
              role="tab"
              tabIndex={selected ? 0 : -1}
              aria-selected={selected}
              className={cx('browser-preview-tab', selected && 'is-active')}
              onClick={() => onSelect(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, tab.id)}
            >
              <span className="browser-preview-tab-favicon" aria-hidden="true">
                {tab.faviconUrl ? (
                  <img src={tab.faviconUrl} alt="" draggable={false} referrerPolicy="no-referrer" />
                ) : (
                  tabGlyph(tab)
                )}
              </span>
              <span className="browser-preview-tab-title" title={tab.url}>
                {title}
              </span>
              <button
                type="button"
                className="browser-preview-tab-close"
                aria-label={`Close ${title}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onClose(tab.id);
                }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
      <button type="button" className="browser-preview-new-tab" aria-label="New tab" title="New tab" onClick={onOpenNew}>
        +
      </button>
    </div>
  );
}
