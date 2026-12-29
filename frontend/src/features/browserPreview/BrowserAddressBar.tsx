import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { browserHostLabel, browserTabCanGoBack, browserTabCanGoForward, isSecureBrowserUrl, type BrowserTab } from '@shared/domain/browser';
import { cx } from '@/lib/utils';

export interface BrowserAddressBarProps {
  tab: BrowserTab | null;
  onNavigate: (url: string) => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  historyOpen: boolean;
  onToggleHistory: () => void;
  sharedWithAgent: boolean;
  onToggleShare: () => void;
  children?: ReactNode;
}

export function BrowserAddressBar({
  tab,
  onNavigate,
  onBack,
  onForward,
  onReload,
  historyOpen,
  onToggleHistory,
  sharedWithAgent,
  onToggleShare,
  children,
}: BrowserAddressBarProps) {
  const [draft, setDraft] = useState(tab?.url ?? '');
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    setDraft(tab?.url ?? '');
  }, [tab?.id]);

  useEffect(() => {
    if (!focused) setDraft(tab?.url ?? '');
  }, [tab?.url, focused]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem('address');
    if (input instanceof HTMLInputElement) input.blur();
    if (draft.trim()) onNavigate(draft);
  };

  const secure = tab ? isSecureBrowserUrl(tab.url) : false;
  const canGoBack = tab ? browserTabCanGoBack(tab) : false;
  const canGoForward = tab ? browserTabCanGoForward(tab) : false;

  return (
    <div className="browser-preview-address">
      <button
        type="button"
        className="ui-icon-btn browser-preview-icon-btn"
        aria-label="Back"
        title="Back"
        disabled={!tab || !canGoBack}
        onClick={onBack}
      >
        ‹
      </button>
      <button
        type="button"
        className="ui-icon-btn browser-preview-icon-btn"
        aria-label="Forward"
        title="Forward"
        disabled={!tab || !canGoForward}
        onClick={onForward}
      >
        ›
      </button>
      <button
        type="button"
        className="ui-icon-btn browser-preview-icon-btn"
        aria-label="Reload preview page"
        title="Reload preview page"
        disabled={!tab}
        onClick={onReload}
      >
        ↻
      </button>
      <form className="browser-preview-url-form" onSubmit={handleSubmit}>
        <span className={cx('browser-preview-url-scheme', secure && 'is-secure')} title={secure ? 'Secure connection' : 'Not secure'}>
          {tab ? (secure ? 'https' : 'http') : ''}
        </span>
        <input
          name="address"
          className="browser-preview-url-input"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="Enter a URL"
          aria-label="URL"
          value={draft}
          disabled={!tab}
          onChange={(event) => setDraft(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {tab ? (
          <span className="browser-preview-url-host" aria-hidden="true">
            {browserHostLabel(tab.url)}
          </span>
        ) : null}
      </form>
      <button
        type="button"
        className={cx('ui-icon-btn browser-preview-icon-btn', historyOpen && 'is-active')}
        aria-label="History"
        title={tab ? `${tab.history.length} history entries` : 'History'}
        aria-expanded={historyOpen}
        aria-haspopup="menu"
        disabled={!tab}
        onClick={onToggleHistory}
      >
        ◷
      </button>
      <button
        type="button"
        className={cx('browser-preview-share-btn', sharedWithAgent && 'is-shared')}
        aria-label={sharedWithAgent ? 'Unshare browser tab from agent' : 'Share browser tab with agent'}
        aria-pressed={sharedWithAgent}
        title={
          sharedWithAgent
            ? 'The agent can read and interact with this tab. Click to unshare.'
            : 'Share this browser tab so the agent can read and interact with it.'
        }
        disabled={!tab}
        onClick={onToggleShare}
      >
        {sharedWithAgent ? 'Shared' : 'Share'}
      </button>
      {children}
    </div>
  );
}
