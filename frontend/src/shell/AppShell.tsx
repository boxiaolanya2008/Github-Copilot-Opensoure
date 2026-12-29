import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cx } from '@/lib/utils';
import { PATHS } from '@/router/paths';
import { accountStore, bindAccountEvents, requestAccountsList, useAccountStore } from '@/stores/accountStore';
import { Sidebar } from './Sidebar';
import { sidebarActions, useSidebarStore } from './sidebarStore';
import { useSidebarData, type SidebarUser } from './useSidebarData';
import { WorkspaceHeader } from './WorkspaceHeader';

const SIGNED_OUT_USER: SidebarUser = { login: '', name: '', avatarUrl: '', signedIn: false };

function applyDefaultDocumentChrome(): void {
  const html = document.documentElement;
  if (html.hasAttribute('data-color-mode')) return;
  html.setAttribute('data-visual-refresh', '');
  html.setAttribute('data-theme-source', 'github');
  html.setAttribute('data-color-mode', 'light');
  html.setAttribute('data-light-theme', 'light');
  html.setAttribute('data-theme-tone', 'light');
  html.setAttribute('data-platform', 'windows');
  html.setAttribute('data-windows-custom-titlebar', '');
  html.setAttribute('data-highlight-origin', 'pointer');
  html.setAttribute('data-motion-preference', 'system');
  html.style.colorScheme = 'light';
}

function removeStartupLoader(): void {
  document.getElementById('startup-loader')?.remove();
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export interface AppShellProps {
  children: ReactNode;
}

interface ShellFrameProps {
  collapsed: boolean;
  resizing: boolean;
  width: number;
  sidebar: ReactNode;
  children: ReactNode;
}

function ShellFrame({ collapsed, resizing, width, sidebar, children }: ShellFrameProps) {
  const shellStyle = {
    '--sidebar-expanded-width': `${width}px`,
    '--sidebar-settled-width': `${width}px`,
  } as CSSProperties;

  return (
    <div className="h-screen min-h-0">
      <div className="h-full min-h-0" data-window-chrome-content="true">
        <div className="contents">
          <div className="h-full">
            <div
              className={cx('app-layout-shell grid h-full grid-rows-[minmax(0,1fr)] bg-default text-default')}
              data-sidebar-collapsed={collapsed ? '' : undefined}
              data-sidebar-resizing={resizing ? '' : undefined}
              style={shellStyle}
            >
              <div
                data-testid="app-sidebar-reveal"
                data-app-sidebar-reveal=""
                className="col-start-1 row-start-1 h-full min-w-0"
              >
                {sidebar}
              </div>
              <main
                className="col-start-2 row-start-1 z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
                data-app-shell-main="true"
                data-f6-nav=""
                tabIndex={-1}
              >
                <div className="contents" data-app-shell-banner="true" />
                <div className="min-h-0 flex-1">{children}</div>
              </main>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AccountGate({ pathname }: { pathname: string }) {
  return (
    <div
      data-testid="auth-gate"
      className="flex h-full min-h-0 w-full items-center justify-center overflow-y-auto bg-default px-6 py-12 text-default"
    >
      <div className="w-full max-w-[420px] rounded-large border border-default surface-overlay p-6 shadow-floating-medium md:p-8">
        <div className="flex flex-col gap-4">
          <h1 className="text-title-small font-semibold text-default">Sign in to GitHub</h1>
          <p className="text-body-ui text-muted">
            Sign in to GitHub to view your sessions, projects, and conversations.
          </p>
          <div className="flex items-center gap-2">
            <Link
              to={PATHS.signIn}
              state={{ from: pathname }}
              data-testid="auth-gate-sign-in"
              className="flex h-10 select-none items-center rounded-medium border border-button-primary-rest bg-button-primary-rest px-4 text-body-medium font-semibold text-button-primary-rest shadow-button-default-rest hover:border-button-primary-hover hover:bg-button-primary-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            >
              Sign in to GitHub
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function AuthenticatedShell({ pathname, children }: { pathname: string; children: ReactNode }) {
  const collapsed = useSidebarStore((state) => state.collapsed);
  const width = useSidebarStore((state) => state.width);
  const resizing = useSidebarStore((state) => state.resizing);
  const sidebarData = useSidebarData();
  const workspaceId = /^\/workspaces\/([^/]+)/.exec(pathname)?.[1] ?? null;
  const pageContentRef = useRef<HTMLDivElement | null>(null);
  const [pageRendersWorkspaceHeader, setPageRendersWorkspaceHeader] = useState(false);

  useLayoutEffect(() => {
    const container = pageContentRef.current;
    if (!container || !workspaceId) {
      setPageRendersWorkspaceHeader(false);
      return;
    }
    const check = () => {
      setPageRendersWorkspaceHeader(container.querySelector('[data-testid="workspace-header"]') !== null);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [workspaceId, pathname]);

  const activeWorkspaceTitle = useMemo(() => {
    if (!workspaceId) return null;
    return sidebarData.workspaceTitles[workspaceId] ?? null;
  }, [sidebarData.workspaceTitles, workspaceId]);

  const handleRun = useCallback(() => {
    if (!workspaceId) return;
    window.dispatchEvent(new CustomEvent('copilot:workspace-run', { detail: { workspaceId } }));
  }, [workspaceId]);

  return (
    <ShellFrame
      collapsed={collapsed}
      resizing={resizing}
      width={width}
      sidebar={
        <Sidebar
          signedIn
          projects={sidebarData.projects}
          user={sidebarData.user}
          repositoryNames={sidebarData.repositoryNames}
          workspaceNames={sidebarData.workspaceTitles}
        />
      }
    >
      {workspaceId && !pageRendersWorkspaceHeader ? (
        <div className="relative flex h-full min-h-0 flex-col">
          <WorkspaceHeader
            workspaceId={workspaceId}
            title={activeWorkspaceTitle ?? 'New session'}
            onRun={handleRun}
          />
          <div
            ref={pageContentRef}
            className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            {children}
          </div>
        </div>
      ) : (
        <div ref={pageContentRef} className="h-full min-h-0">
          {children}
        </div>
      )}
    </ShellFrame>
  );
}

export function AppShell({ children }: AppShellProps) {
  const { pathname } = useLocation();
  const width = useSidebarStore((state) => state.width);
  const isAuthenticated = useAccountStore((state) => state.isAuthenticated);
  const isLoadingAuth = useAccountStore((state) => state.isLoadingAuth);
  const bare = pathname === PATHS.signIn || pathname === PATHS.onboarding;

  useLayoutEffect(() => {
    applyDefaultDocumentChrome();
    removeStartupLoader();
  }, []);

  useEffect(() => {
    removeStartupLoader();
  }, []);

  useEffect(() => {
    const unbind = bindAccountEvents();
    if (!accountStore.getState().accountsLoaded) {
      void requestAccountsList().catch(() => accountStore.getState().setAuthLoaded());
    }
    return unbind;
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'b') {
        if (isEditableTarget(event.target)) return;
        event.preventDefault();
        sidebarActions.toggleCollapsed();
      }
    };
    const onToggleSidebar = () => {
      sidebarActions.toggleCollapsed();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('copilot:toggle-sidebar', onToggleSidebar);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('copilot:toggle-sidebar', onToggleSidebar);
    };
  }, []);

  if (bare) {
    return (
      <div className="h-screen min-h-0">
        <div className="h-full min-h-0" data-window-chrome-content="true">
          {children}
        </div>
      </div>
    );
  }

  if (isLoadingAuth) {
    return (
      <div className="h-screen min-h-0">
        <div
          data-testid="auth-gate-loading"
          role="status"
          className="flex h-full items-center justify-center bg-default text-body-ui text-muted"
        >
          Checking sign-in status…
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <ShellFrame
        collapsed={false}
        resizing={false}
        width={width}
        sidebar={
          <Sidebar
            signedIn={false}
            projects={[]}
            user={SIGNED_OUT_USER}
            repositoryNames={{}}
            workspaceNames={{}}
          />
        }
      >
        <AccountGate pathname={pathname} />
      </ShellFrame>
    );
  }

  return <AuthenticatedShell pathname={pathname}>{children}</AuthenticatedShell>;
}
