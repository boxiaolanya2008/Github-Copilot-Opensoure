import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { openCommandPalette } from '@/features/navigation';
import { cx } from '@/lib/utils';
import { GHOST_ICON_BUTTON_CLASS } from './classes';
import { ChevronLeftIcon, ChevronRightIcon, SearchIcon, SidebarPanelIcon } from './icons';
import { sidebarActions, useSidebarStore } from './sidebarStore';

const COLLAPSED_BAR_WIDTH = 44;

function useNavigationHistory() {
  const location = useLocation();
  const navigate = useNavigate();
  const entries = useRef<string[]>([]);
  const cursor = useRef(-1);
  const traversing = useRef(false);
  const [availability, setAvailability] = useState({ canGoBack: false, canGoForward: false });

  useEffect(() => {
    const key = `${location.pathname}${location.search}`;
    if (traversing.current) {
      traversing.current = false;
      return;
    }
    const current = entries.current[cursor.current];
    if (current === key) return;
    const truncated = cursor.current < 0 ? [] : entries.current.slice(0, cursor.current + 1);
    entries.current = [...truncated, key];
    cursor.current = entries.current.length - 1;
    setAvailability({ canGoBack: cursor.current > 0, canGoForward: false });
  }, [location.pathname, location.search]);

  const goBack = useCallback(() => {
    if (cursor.current <= 0) return;
    cursor.current -= 1;
    traversing.current = true;
    navigate(-1);
    setAvailability({ canGoBack: cursor.current > 0, canGoForward: cursor.current < entries.current.length - 1 });
  }, [navigate]);

  const goForward = useCallback(() => {
    if (cursor.current >= entries.current.length - 1) return;
    cursor.current += 1;
    traversing.current = true;
    navigate(1);
    setAvailability({ canGoBack: cursor.current > 0, canGoForward: cursor.current < entries.current.length - 1 });
  }, [navigate]);

  return { ...availability, goBack, goForward };
}

export function SidebarHeaderBar() {
  const collapsed = useSidebarStore((state) => state.collapsed);
  const width = useSidebarStore((state) => state.width);
  const hoverRevealed = useSidebarStore((state) => state.hoverRevealed);
  const { canGoBack, canGoForward, goBack, goForward } = useNavigationHistory();
  const expanded = !collapsed || hoverRevealed;

  const openSearch = useCallback(() => {
    openCommandPalette();
  }, []);

  const toggleSidebar = useCallback(() => {
    sidebarActions.toggleCollapsed();
  }, []);

  return (
    <div
      data-testid="sidebar-header-bar"
      data-sidebar-live-width=""
      className="absolute top-0 left-0 z-50 flex h-11 items-center gap-0.5 overflow-visible pr-[13px] pl-[var(--traffic-light-padding)]"
      data-tauri-drag-region="true"
      style={{ width: expanded ? width : COLLAPSED_BAR_WIDTH, minWidth: COLLAPSED_BAR_WIDTH }}
    >
      <div data-testid="sidebar-toggle-wrapper" data-tauri-drag-region="false" className="ml-1">
        <button
          type="button"
          tabIndex={0}
          aria-label="Toggle sidebar, Ctrl + B"
          data-variant="invisible"
          data-size="small"
          aria-pressed={collapsed}
          data-command="navigation.sidebar.toggle"
          className={cx(
            GHOST_ICON_BUTTON_CLASS,
            'pointer-events-auto aria-pressed:!bg-button-invisible-rest aria-pressed:hover:!bg-button-invisible-hover',
          )}
          onClick={toggleSidebar}
        >
          <span className="flex items-center justify-center" aria-hidden="true">
            <SidebarPanelIcon collapsed={collapsed} />
          </span>
        </button>
      </div>
      <div className="flex-1" data-tauri-drag-region="true" />
      {expanded ? (
        <div
          data-testid="sidebar-header-actions"
          className="flex shrink-0 items-center"
          data-tauri-drag-region="false"
        >
          <button
            type="button"
            tabIndex={0}
            aria-label="Search, Ctrl + K"
            data-variant="invisible"
            data-size="small"
            className={GHOST_ICON_BUTTON_CLASS}
            onClick={openSearch}
          >
            <span className="flex items-center justify-center" aria-hidden="true">
              <SearchIcon />
            </span>
          </button>
          <button
            type="button"
            aria-label="Back, Ctrl + Left bracket"
            disabled={!canGoBack}
            data-testid="navigation-back-button"
            data-command="navigation.history.back"
            className={cx(GHOST_ICON_BUTTON_CLASS, '!cursor-default')}
            onClick={goBack}
          >
            <span className="flex items-center justify-center" aria-hidden="true">
              <ChevronLeftIcon />
            </span>
          </button>
          <button
            type="button"
            aria-label="Forward, Ctrl + Right bracket"
            disabled={!canGoForward}
            data-testid="navigation-forward-button"
            data-command="navigation.history.forward"
            className={cx(GHOST_ICON_BUTTON_CLASS, '!cursor-default')}
            onClick={goForward}
          >
            <span className="flex items-center justify-center" aria-hidden="true">
              <ChevronRightIcon />
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
