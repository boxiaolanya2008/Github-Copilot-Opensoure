import type { ReactNode } from 'react';
import { useShellState } from '../../app/shellState';
import { NotificationsOverlay } from '../../features/notifications';
import { ConnectionBanner } from './ConnectionBanner';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { WorkspaceDetailsPanel } from './SidePanel';

export interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const sidebarCollapsed = useShellState((state) => state.sidebarCollapsed);
  const rightPanelOpen = useShellState((state) => state.rightPanelOpen);

  return (
    <div
      className={`shell-root${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}${rightPanelOpen ? ' has-right-panel' : ''}`}
      data-sidebar-collapsed={sidebarCollapsed}
    >
      <Sidebar />
      <div className="shell-stage">
        <ConnectionBanner />
        <main className="shell-main" data-app-shell-main="">
          <Topbar />
          <div className="shell-content">{children}</div>
        </main>
      </div>
      {rightPanelOpen ? <WorkspaceDetailsPanel /> : null}
      <NotificationsOverlay />
    </div>
  );
}
