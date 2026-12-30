import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { cx } from '@/lib/utils';
import { SessionWorkspaceTree } from './SessionWorkspaceTree';
import { SidebarFooter } from './SidebarFooter';
import { SidebarHeaderBar } from './SidebarHeaderBar';
import { SidebarNav } from './SidebarNav';
import { SidebarProjects } from './SidebarProjects';
import { sidebarActions, sidebarStore, SIDEBAR_WIDTH_LIMITS, useSidebarStore } from './sidebarStore';
import type { SidebarProjectRow, SidebarUser } from './useSidebarData';

const SCROLL_AREA_STYLE = {
  '--sidebar-scroll-fade-bg': 'var(--background-color-default)',
  '--sidebar-scroll-fade-size': '2.5rem',
} as CSSProperties;

function useStateScrollFade(): readonly [{ top: boolean; bottom: boolean }, (next: { top: boolean; bottom: boolean }) => void] {
  const [fade, setFade] = useState({ top: false, bottom: false });
  return [fade, setFade] as const;
}

function sidebarStoreWidth(): number {
  return sidebarStore.getState().width;
}

export interface SidebarProps {
  signedIn?: boolean;
  projects: SidebarProjectRow[];
  user: SidebarUser;
  repositoryNames: Record<string, string>;
  workspaceNames: Record<string, string>;
  onNewSessionInWorkspace?: (workspaceId: string) => void;
}

export function Sidebar({
  signedIn = true,
  projects,
  user,
  repositoryNames,
  workspaceNames,
  onNewSessionInWorkspace,
}: SidebarProps) {
  const navigate = useNavigate();
  const collapsed = useSidebarStore((state) => state.collapsed);
  const width = useSidebarStore((state) => state.width);
  const resizing = useSidebarStore((state) => state.resizing);
  const hoverRevealed = useSidebarStore((state) => state.hoverRevealed);
  const expanded = !collapsed || hoverRevealed;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollFade, setScrollFade] = useStateScrollFade();

  const updateScrollFade = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    const canScroll = element.scrollHeight > element.clientHeight + 1;
    const atTop = element.scrollTop <= 0;
    const atBottom = element.scrollTop + element.clientHeight >= element.scrollHeight - 1;
    setScrollFade({ top: canScroll && !atTop, bottom: canScroll && !atBottom });
  }, [setScrollFade]);

  useEffect(() => {
    updateScrollFade();
  }, [projects, repositoryNames, updateScrollFade]);

  const beginResize = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      sidebarActions.setResizing(true);
      const onMove = (moveEvent: PointerEvent) => {
        sidebarActions.setWidth(moveEvent.clientX);
      };
      const onUp = () => {
        sidebarActions.setResizing(false);
        sidebarActions.commitWidth();
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [],
  );

  const onResizeKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 48 : 16;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      sidebarActions.setWidth(sidebarStoreWidth() - step);
      sidebarActions.commitWidth();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      sidebarActions.setWidth(sidebarStoreWidth() + step);
      sidebarActions.commitWidth();
    } else if (event.key === 'Home') {
      event.preventDefault();
      sidebarActions.setWidth(SIDEBAR_WIDTH_LIMITS.minWidth);
      sidebarActions.commitWidth();
    } else if (event.key === 'End') {
      event.preventDefault();
      sidebarActions.setWidth(SIDEBAR_WIDTH_LIMITS.maxWidth);
      sidebarActions.commitWidth();
    }
  }, []);

  const surfaceClasses = cx(
    'h-full bg-muted',
    expanded ? 'pointer-events-auto' : 'pointer-events-none',
    resizing ? 'transition-none' : 'transition-[opacity,translate] ease-out duration-200',
    collapsed
      ? hoverRevealed
        ? 'translate-x-0 opacity-100 shadow-small'
        : '-translate-x-1 opacity-0 shadow-small'
      : '',
  );

  return (
    <section
      aria-labelledby="sidebar-heading"
      className="relative z-10 h-full min-w-0 overflow-visible"
      data-f6-nav=""
      tabIndex={-1}
      onPointerEnter={() => {
        if (collapsed) sidebarActions.setHoverRevealed(true);
      }}
      onPointerLeave={() => {
        if (collapsed) sidebarActions.setHoverRevealed(false);
      }}
    >
      <h2 id="sidebar-heading" className="sr-only">
        Sidebar
      </h2>
      <SidebarHeaderBar />
      <div className="h-full overflow-visible">
        <div
          data-testid="sidebar-floating-surface"
          data-sidebar-root=""
          data-native-webview-occluder="below-dialog"
          data-preview-phase={collapsed ? 'closed' : 'open'}
          className={surfaceClasses}
          data-sidebar-live-width=""
          aria-hidden={!expanded}
          style={{ width, contain: 'layout' }}
        >
          <div
            className="group/sidebar relative isolate flex h-full flex-col border-r border-muted bg-muted pt-2 select-none"
            data-sidebar-live-width=""
            style={{ width, contain: 'layout' }}
          >
            <div aria-hidden="true" className="home-glass-sidebar">
              <div />
            </div>
            <div
              className="absolute -right-2 top-0 z-10 h-full w-2 touch-none outline-none cursor-col-resize before:content-[''] before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:-translate-x-1/2 before:w-2 before:bg-accent-muted before:opacity-0 before:transition-opacity before:duration-180 before:ease-out hover:before:opacity-100 after:content-[''] after:pointer-events-none after:absolute after:inset-y-0 after:left-0 after:-translate-x-1/2 after:w-0.5 after:rounded-full after:opacity-0 after:transition-opacity after:bg-[var(--color-focus-outline)] focus-visible:after:opacity-100"
              role="separator"
              tabIndex={0}
              aria-orientation="vertical"
              aria-label="Resize sidebar"
              aria-valuenow={width}
              aria-valuemin={SIDEBAR_WIDTH_LIMITS.minWidth}
              aria-valuemax={SIDEBAR_WIDTH_LIMITS.maxWidth}
              onPointerDown={beginResize}
              onKeyDown={onResizeKeyDown}
            />
            <div className="h-11 shrink-0" data-tauri-drag-region="true" />
            <div className="relative isolate flex-1 overflow-hidden min-h-0" style={SCROLL_AREA_STYLE}>
              <div
                aria-hidden="true"
                className={cx(
                  'pointer-events-none absolute inset-x-0 z-10 transition-opacity duration-150 ease-out top-0 bg-[linear-gradient(to_bottom,var(--sidebar-scroll-fade-bg),transparent)]',
                  scrollFade.top ? 'opacity-100' : 'opacity-0',
                )}
                style={{ height: 'var(--sidebar-scroll-fade-size)' }}
              />
              <div
                ref={scrollRef}
                data-testid="sidebar-scroll-viewport"
                data-offscreen-pause-root="true"
                data-sidebar-scroll-mask={expanded ? '' : undefined}
                data-fade-top={expanded && scrollFade.top ? '' : undefined}
                data-fade-bottom={expanded && scrollFade.bottom ? '' : undefined}
                className={cx(
                  'relative z-base h-full overflow-x-hidden overflow-y-auto overscroll-x-none scroll-pb-(--sidebar-scroll-fade-size) rounded-none',
                  expanded && 'scroll-pt-(--sidebar-scroll-fade-size)',
                )}
                onScroll={updateScrollFade}
              >
                <div className="pt-0.5 pb-4">
                  <SidebarNav signedIn={signedIn} onEditSidebar={() => undefined} />
                  {signedIn ? (
                    <div>
                      <SidebarProjects projects={projects} />
                      <SessionWorkspaceTree
                        repositoryNames={repositoryNames}
                        workspaceNames={workspaceNames}
                        onNewSessionInWorkspace={
                          onNewSessionInWorkspace ??
                          ((workspaceId) => navigate(`/new?workspace=${encodeURIComponent(workspaceId)}`))
                        }
                      />
                    </div>
                  ) : null}
                </div>
              </div>
              <div
                aria-hidden="true"
                className={cx(
                  'pointer-events-none absolute inset-x-0 z-10 transition-opacity duration-150 ease-out bottom-0 bg-[linear-gradient(to_top,var(--sidebar-scroll-fade-bg),transparent)]',
                  scrollFade.bottom ? 'opacity-100' : 'opacity-0',
                )}
                style={{ height: 'var(--sidebar-scroll-fade-size)' }}
              />
            </div>
            <SidebarFooter user={user} signedIn={signedIn} />
          </div>
        </div>
      </div>
    </section>
  );
}
