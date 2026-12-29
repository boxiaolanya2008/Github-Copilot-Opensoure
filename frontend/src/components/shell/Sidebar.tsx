import { Link, useLocation } from 'react-router-dom';
import { NAV_SECTIONS, type NavItem } from '../../router/nav';
import { useAppStore } from '../../stores/appStore';
import { toggleSidebar, useShellState } from '../../app/shellState';

function isNavItemActive(pathname: string, item: NavItem): boolean {
  if (item.to === '/') return pathname === '/';
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

const CONNECTION_LABEL: Record<string, string> = {
  online: 'Connected',
  connecting: 'Connecting…',
  offline: 'Offline',
};

export function Sidebar() {
  const location = useLocation();
  const collapsed = useShellState((state) => state.sidebarCollapsed);
  const connection = useAppStore((state) => state.connection);

  return (
    <aside
      className={`shell-sidebar${collapsed ? ' is-collapsed' : ''}`}
      aria-label="Primary navigation"
      data-sidebar-collapsed={collapsed}
    >
      <div className="shell-brand">
        <span className="shell-brand-mark" aria-hidden="true">
          ◈
        </span>
        {collapsed ? null : <span className="shell-brand-name">Copilot</span>}
        <button
          type="button"
          className="shell-sidebar-toggle ui-icon-btn"
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? '»' : '«'}
        </button>
      </div>

      <nav className="shell-nav">
        {NAV_SECTIONS.map((section) => (
          <div className="shell-nav-section" key={section.id} role="group" aria-label={section.title}>
            {collapsed ? (
              <div className="shell-nav-divider" aria-hidden="true" />
            ) : (
              <div className="shell-nav-title">{section.title}</div>
            )}
            {section.items.map((item) => {
              const active = isNavItemActive(location.pathname, item);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`shell-nav-item${active ? ' is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  title={collapsed ? item.label : undefined}
                >
                  <span className="shell-nav-glyph" aria-hidden="true">
                    {item.glyph}
                  </span>
                  {collapsed ? null : <span className="shell-nav-label">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className={`shell-connection is-${connection}`} title={CONNECTION_LABEL[connection]}>
        <span className="shell-connection-dot" aria-hidden="true" />
        {collapsed ? null : <span>{CONNECTION_LABEL[connection]}</span>}
      </div>
    </aside>
  );
}
