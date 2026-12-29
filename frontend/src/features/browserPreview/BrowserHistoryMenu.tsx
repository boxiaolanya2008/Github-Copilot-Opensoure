import { useEffect, useRef } from 'react';
import { browserTabDisplayTitle, type BrowserTab } from '@shared/domain/browser';
import { cx, formatDateTime } from '@/lib/utils';

export interface BrowserHistoryMenuProps {
  tab: BrowserTab;
  onSelect: (index: number) => void;
  onClose: () => void;
}

export function BrowserHistoryMenu({ tab, onSelect, onClose }: BrowserHistoryMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current && event.target instanceof Node && !menuRef.current.contains(event.target)) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div className="browser-preview-history" role="menu" aria-label="Browser history" ref={menuRef}>
      <div className="browser-preview-history-header">
        <span>History</span>
        <span className="browser-preview-history-count">{tab.history.length}</span>
      </div>
      {tab.history.length === 0 ? (
        <div className="browser-preview-history-empty">No history yet.</div>
      ) : (
        <ul className="browser-preview-history-list">
          {tab.history.map((entry, index) => {
            const current = index === tab.historyIndex;
            const forward = index > tab.historyIndex;
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  role="menuitem"
                  className={cx('browser-preview-history-item', current && 'is-current', forward && 'is-forward')}
                  onClick={() => onSelect(index)}
                >
                  <span className="browser-preview-history-title">
                    {entry.title || browserTabDisplayTitle(tab)}
                    {current ? <span className="browser-preview-history-badge">Current</span> : null}
                  </span>
                  <span className="browser-preview-history-url">{entry.url}</span>
                  <span className="browser-preview-history-time">{formatDateTime(entry.visitedAt)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
