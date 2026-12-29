import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BROWSER_ZOOM_MAX, BROWSER_ZOOM_MIN, canGoBack, canGoForward, isPreviewableHttpUrl } from '@shared/domain/browser';
import { BrowserEmptyState } from './BrowserEmptyState';
import { browserPreviewStore, getActiveBrowserTab, NAVIGATION_RECOVERY, useBrowserPreviewState } from './browserPreviewStore';
import {
  BackIcon,
  BrowserDefaultIcon,
  CheckIcon,
  CloseIcon,
  ForwardIcon,
  GlobeIcon,
  MoonIcon,
  OptionsIcon,
  ReloadIcon,
  SearchIcon,
  ShareAgentIcon,
  SunIcon,
} from './icons';

export interface BrowserPanelProps {
  browserId?: string;
  className?: string;
  onOpenInBrowser?: (url: string) => void;
}

const TOOLBAR_BUTTON_CLASS =
  'inline-flex size-7 shrink-0 items-center justify-center rounded-medium text-muted hover:bg-neutral-muted disabled:opacity-40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';
const MENU_ITEM_CLASS = 'flex w-full items-center gap-2 rounded-small px-1 py-1 text-left text-body-small text-default hover:bg-neutral-muted';
const ADDRESS_INPUT_CLASS =
  'min-w-24 flex-1 appearance-none rounded-compact border-0 bg-muted px-2.5 py-1 text-caption text-default placeholder:text-control-placeholder focus:outline-2 focus:-outline-offset-1 focus:outline-borderColor-accent-emphasis';

function openInBrowserWindow(url: string): void {
  if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
}

const FRAME_LOAD_TIMEOUT_MS = 15000;

export function BrowserPanel({ className, onOpenInBrowser }: BrowserPanelProps) {
  const state = useBrowserPreviewState((snapshot) => snapshot);
  const activeTab = getActiveBrowserTab(state);
  const [address, setAddress] = useState(activeTab?.url ?? '');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [frameFailed, setFrameFailed] = useState(false);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [openGithubLinksInApp, setOpenGithubLinksInApp] = useState(false);
  const optionsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!browserPreviewStore.getState().initialized) void browserPreviewStore.getState().refreshTabs();
  }, []);

  useEffect(() => {
    setAddress(activeTab?.url ?? '');
    setFrameFailed(false);
    setFrameLoaded(false);
  }, [activeTab?.id, activeTab?.url]);

  useEffect(() => {
    if (!activeTab || !isPreviewableHttpUrl(activeTab.url) || frameLoaded || frameFailed) return;
    const timer = window.setTimeout(() => setFrameFailed(true), FRAME_LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [activeTab, frameLoaded, frameFailed, reloadKey]);

  useEffect(() => {
    if (!optionsOpen) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (optionsRef.current && !optionsRef.current.contains(event.target as Node)) setOptionsOpen(false);
    };
    window.addEventListener('mousedown', closeOnOutside);
    return () => window.removeEventListener('mousedown', closeOnOutside);
  }, [optionsOpen]);

  const submitAddress = async (event?: FormEvent) => {
    event?.preventDefault();
    const value = address.trim();
    if (!value) {
      state.setError({ message: "This isn't a valid URL." });
      return;
    }
    if (activeTab) {
      const ok = await state.navigate(activeTab.id, value);
      if (!ok && !browserPreviewStore.getState().error) {
        state.setError({ message: 'Unable to open preview.', recovery: NAVIGATION_RECOVERY });
      }
    } else {
      await state.openTab(value);
    }
  };

  const historyAction = (action: 'back' | 'forward' | 'reload') => {
    if (!activeTab) return;
    if (action === 'reload') {
      setFrameFailed(false);
      setFrameLoaded(false);
      setReloadKey((key) => key + 1);
    }
    void state.history(activeTab.id, action);
  };

  const adjustZoom = (delta: number) => {
    if (!activeTab) return;
    const next = Math.min(BROWSER_ZOOM_MAX, Math.max(BROWSER_ZOOM_MIN, activeTab.zoom + delta));
    state.setZoom(activeTab.id, next);
  };

  const runFind = (backward: boolean) => {
    if (!findQuery) return;
    const nativeFind = (window as unknown as { find?: (text: string, caseSensitive?: boolean, backwards?: boolean, wrap?: boolean) => boolean }).find;
    if (typeof nativeFind === 'function') nativeFind(findQuery, false, backward, true);
  };

  const openInBrowser = (url: string) => {
    if (onOpenInBrowser) onOpenInBrowser(url);
    else openInBrowserWindow(url);
  };

  const hasUrl = Boolean(activeTab?.url);
  const isFileUrl = hasUrl && activeTab!.url.startsWith('file:');
  const isHttpUrl = hasUrl && isPreviewableHttpUrl(activeTab!.url);
  const shared = Boolean(activeTab?.isSharedWithAgent);
  const backDisabled = !activeTab || !canGoBack(activeTab);
  const forwardDisabled = !activeTab || !canGoForward(activeTab);
  const reloadDisabled = !activeTab || !activeTab.url;
  const reloadLabel = activeTab ? 'Reload' : 'Reload preview page';

  return (
    <div className={`flex h-full flex-col ${className ?? ''}`}>
      <div className="@container/browser-toolbar border-overlay border-overlay-b border-overlay-muted grid shrink-0 grid-cols-1">
        {findOpen ? (
          <div
            data-browser-find-overlay=""
            role="dialog"
            aria-label="Find in page"
            aria-modal="false"
            className="pointer-events-none z-10 col-start-1 row-start-1 mx-2 my-1 flex min-w-0 items-start justify-end self-center"
          >
            <div className="pointer-events-auto flex min-w-0 flex-1 items-center justify-end gap-1 rounded-medium border border-muted surface-floating p-1 shadow-floating-small">
              <div className="min-w-0 flex-[1_1_7rem]">
                <input
                  type="search"
                  value={findQuery}
                  onChange={(event) => setFindQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      runFind(event.shiftKey);
                    }
                    if (event.key === 'Escape') setFindOpen(false);
                  }}
                  placeholder="Find in page"
                  aria-label="Find in page"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  autoFocus
                  className={`${ADDRESS_INPUT_CLASS} [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden`}
                />
              </div>
              <button type="button" aria-label="Previous match" title="Previous match" onClick={() => runFind(true)} className={TOOLBAR_BUTTON_CLASS}>
                <BackIcon size={14} />
              </button>
              <button type="button" aria-label="Next match" title="Next match" onClick={() => runFind(false)} className={TOOLBAR_BUTTON_CLASS}>
                <ForwardIcon size={14} />
              </button>
              <button type="button" aria-label="Close find" title="Close find" onClick={() => setFindOpen(false)} className={TOOLBAR_BUTTON_CLASS}>
                <CloseIcon size={14} />
              </button>
            </div>
          </div>
        ) : null}

        <div
          data-browser-toolbar=""
          className="col-start-1 row-start-1 flex min-h-11 min-w-0 flex-wrap items-center gap-2 px-2 py-1.5 [[data-browser-find-overlay]~&]:invisible"
        >
          {activeTab?.loading ? (
            <div className="min-w-24 flex-1 truncate rounded-compact bg-muted px-2.5 py-1 text-caption text-muted" data-selectable="true" title={activeTab.url}>
              {activeTab.url}
            </div>
          ) : null}

          <button type="button" aria-label="Back" title="Back" disabled={backDisabled} onClick={() => historyAction('back')} className={TOOLBAR_BUTTON_CLASS}>
            <BackIcon />
          </button>
          <button type="button" aria-label="Forward" title="Forward" disabled={forwardDisabled} onClick={() => historyAction('forward')} className={TOOLBAR_BUTTON_CLASS}>
            <ForwardIcon />
          </button>
          <button type="button" aria-label={reloadLabel} title={reloadLabel} disabled={reloadDisabled} onClick={() => historyAction('reload')} className={TOOLBAR_BUTTON_CLASS}>
            <ReloadIcon />
          </button>

          <form className="flex min-w-24 flex-1" onSubmit={submitAddress}>
            <input
              type="text"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Enter a URL"
              aria-label="URL"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              hidden={Boolean(activeTab?.loading)}
              className={ADDRESS_INPUT_CLASS}
            />
          </form>

          {activeTab ? (
            <button
              type="button"
              data-testid="browser-shared-with-agent-toggle"
              aria-label={shared ? 'Unshare browser tab from agent' : 'Share browser tab with agent'}
              aria-pressed={shared}
              title={shared ? 'The agent can read and interact with this tab. Click to unshare.' : 'Share this browser tab so the agent can read and interact with it.'}
              disabled={!activeTab.url}
              onClick={() => state.toggleSharedWithAgent(activeTab.id)}
              className={
                shared
                  ? 'inline-flex h-7 shrink-0 items-center gap-1 rounded-medium border border-transparent bg-done-muted px-2 text-caption text-done'
                  : TOOLBAR_BUTTON_CLASS
              }
            >
              {shared ? (
                <>
                  <CheckIcon size={14} className="text-success" />
                  <span className="text-success">Shared</span>
                </>
              ) : (
                <ShareAgentIcon />
              )}
            </button>
          ) : null}

          {activeTab && hasUrl ? (
            <div role="radiogroup" aria-label="Preview color scheme" className="inline-flex h-7 shrink-0 items-center rounded-medium bg-muted p-0.5">
              <button
                type="button"
                role="radio"
                aria-checked={activeTab.colorScheme === 'light'}
                aria-label="Light preview theme"
                title="Light preview theme"
                onClick={() => state.setColorScheme(activeTab.id, 'light')}
                className={`inline-flex size-6 items-center justify-center rounded-small ${activeTab.colorScheme === 'light' ? 'bg-default text-default shadow-floating-small' : 'text-muted'}`}
              >
                <SunIcon size={14} />
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={activeTab.colorScheme === 'dark'}
                aria-label="Dark preview theme"
                title="Dark preview theme"
                onClick={() => state.setColorScheme(activeTab.id, 'dark')}
                className={`inline-flex size-6 items-center justify-center rounded-small ${activeTab.colorScheme === 'dark' ? 'bg-default text-default shadow-floating-small' : 'text-muted'}`}
              >
                <MoonIcon size={14} />
              </button>
            </div>
          ) : null}

          <div className="relative" ref={optionsRef}>
            <button
              type="button"
              aria-label="Browser options"
              title="Browser options"
              aria-expanded={optionsOpen}
              aria-haspopup="menu"
              onClick={() => setOptionsOpen((open) => !open)}
              className={TOOLBAR_BUTTON_CLASS}
            >
              <OptionsIcon />
            </button>
            {optionsOpen ? (
              <div role="menu" aria-label="Browser options" className="absolute right-0 top-full z-10 mt-1 w-56 rounded-medium border border-muted surface-floating p-1 shadow-floating-small">
                <button type="button" role="menuitem" className={MENU_ITEM_CLASS} onClick={() => { setFindOpen(true); setOptionsOpen(false); }}>
                  <SearchIcon size={14} className="text-muted" />
                  Find in page
                </button>
                <button type="button" role="menuitem" className={MENU_ITEM_CLASS} disabled={!activeTab} onClick={() => adjustZoom(-0.1)}>
                  <span aria-hidden="true" className="inline-flex size-3.5 items-center justify-center text-muted">-</span>
                  Zoom out
                </button>
                <button type="button" role="menuitem" className={MENU_ITEM_CLASS} disabled={!activeTab} onClick={() => adjustZoom(0.1)}>
                  <span aria-hidden="true" className="inline-flex size-3.5 items-center justify-center text-muted">+</span>
                  Zoom in
                </button>
                <button type="button" role="menuitem" className={MENU_ITEM_CLASS} disabled={!activeTab} onClick={() => activeTab && state.setZoom(activeTab.id, 1)}>
                  <span aria-hidden="true" className="inline-flex size-3.5 items-center justify-center text-muted tabular-nums">1</span>
                  Reset to 100%
                </button>
                <button type="button" role="menuitem" className={MENU_ITEM_CLASS} disabled={reloadDisabled} onClick={() => { historyAction('reload'); setOptionsOpen(false); }}>
                  <ReloadIcon size={14} className="text-muted" />
                  Hard reload
                </button>
                <button type="button" role="menuitemcheckbox" aria-checked={openGithubLinksInApp} className={MENU_ITEM_CLASS} onClick={() => setOpenGithubLinksInApp((value) => !value)}>
                  <span aria-hidden="true" className="inline-flex size-3.5 items-center justify-center text-muted">
                    {openGithubLinksInApp ? <CheckIcon size={12} /> : null}
                  </span>
                  Open GitHub links in app
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {state.error ? (
        <div className="shrink-0 border-b border-danger-muted bg-danger-muted px-3 py-2 text-caption text-danger" data-selectable="true">
          <p className="break-words">{state.error.message}</p>
          {state.error.recovery ? <p>{state.error.recovery}</p> : null}
        </div>
      ) : null}

      <div className="@container flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col @min-[640px]:flex-row">
          <div className="relative min-h-0 min-w-0 flex-1">
            {!activeTab || !hasUrl ? (
              <div className="absolute inset-0 bg-default">
                <BrowserEmptyState title="Browse the web" description="Enter a URL in the address bar." />
              </div>
            ) : isFileUrl ? (
              <div className="absolute inset-0 bg-default" data-testid="browser-preview-unsupported-local-file-state">
                <BrowserEmptyState
                  icon={<BrowserDefaultIcon size={32} className="text-muted" />}
                  title="This page needs a dev server"
                  description="This page loads server-root assets, which can't run from a local file. Run it with a dev server (for example Vite) to preview it."
                />
              </div>
            ) : isHttpUrl && frameFailed ? (
              <div className="absolute inset-0 bg-default">
                <BrowserEmptyState
                  icon={<GlobeIcon size={32} className="text-muted" />}
                  title="Preview unavailable"
                  description="Unable to open preview."
                  action={
                    <button
                      type="button"
                      onClick={() => openInBrowser(activeTab!.url)}
                      className="mt-4 inline-flex h-8 items-center justify-center rounded-medium border border-muted bg-default px-3 text-body-small text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                    >
                      Open in browser
                    </button>
                  }
                />
              </div>
            ) : (
              <section
                aria-label="Browser preview content"
                className="absolute inset-0 bg-default"
                data-testid="browser-preview-native-host"
                data-browser-preview-id={activeTab.id}
                data-browser-preview-url={activeTab.url}
              >
                <iframe
                  key={`${activeTab.id}:${activeTab.url}:${reloadKey}`}
                  title={activeTab.title || activeTab.url}
                  src={activeTab.url}
                  className="block size-full border-0"
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
                  referrerPolicy="no-referrer"
                  onLoad={() => setFrameLoaded(true)}
                  onError={() => setFrameFailed(true)}
                />
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
