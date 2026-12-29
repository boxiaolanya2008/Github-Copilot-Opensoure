export type SidebarNavItemId =
  | 'home'
  | 'my-copilot'
  | 'pulls'
  | 'issues'
  | 'security'
  | 'spaces'
  | 'workflows'
  | 'extensions';

export interface SidebarNavItem {
  id: SidebarNavItemId;
  label: string;
  path: string;
  commandId: string;
}

export const SIDEBAR_NAV_ITEM_ATTRIBUTE = 'data-sidebar-nav-item';

export const SIDEBAR_NAV_ITEMS: readonly SidebarNavItem[] = [
  { id: 'home', label: 'New', path: '/', commandId: 'navigation.home' },
  { id: 'my-copilot', label: 'My Copilot', path: '/my-copilot', commandId: 'navigation.my-copilot' },
  { id: 'pulls', label: 'Pull requests', path: '/pulls', commandId: 'navigation.pulls' },
  { id: 'issues', label: 'Issues', path: '/issues', commandId: 'navigation.issues' },
  { id: 'security', label: 'Security', path: '/security', commandId: 'navigation.security' },
  { id: 'spaces', label: 'Dashboards', path: '/spaces', commandId: 'navigation.dashboards' },
  { id: 'workflows', label: 'Automations', path: '/workflows', commandId: 'navigation.automations' },
  { id: 'extensions', label: 'Customize', path: '/extensions', commandId: 'navigation.customize' },
];

export const SIDEBAR_NAV_COMMAND_BY_ID: Partial<Record<SidebarNavItemId, { id: string }>> = {
  home: { id: 'navigation.home' },
  pulls: { id: 'navigation.pulls' },
  issues: { id: 'navigation.issues' },
  security: { id: 'navigation.security' },
  workflows: { id: 'navigation.automations' },
  extensions: { id: 'navigation.customize' },
};

export function isCommandSidebarNavItem(id: string): boolean {
  return id in SIDEBAR_NAV_COMMAND_BY_ID;
}

export function getSidebarNavItem(id: SidebarNavItemId): SidebarNavItem | undefined {
  return SIDEBAR_NAV_ITEMS.find((item) => item.id === id);
}

export function isSidebarNavItemActive(id: SidebarNavItemId, pathname: string): boolean {
  switch (id) {
    case 'home':
      return pathname === '/' || pathname === '/new' || pathname.startsWith('/new/');
    case 'my-copilot':
      return pathname.startsWith('/my-copilot');
    case 'pulls':
      return pathname.startsWith('/pulls');
    case 'issues':
      return pathname.startsWith('/issues');
    case 'security':
      return pathname.startsWith('/security');
    case 'spaces':
      return pathname.startsWith('/spaces') || pathname.startsWith('/dashboard');
    case 'workflows':
      return (
        pathname.startsWith('/workflows') ||
        pathname.startsWith('/cloud') ||
        pathname.startsWith('/software-factories') ||
        pathname.startsWith('/templates')
      );
    case 'extensions':
      return pathname.startsWith('/extensions');
    default:
      return false;
  }
}

export function activeSidebarNavItemId(pathname: string): SidebarNavItemId | null {
  const match = SIDEBAR_NAV_ITEMS.find((item) => isSidebarNavItemActive(item.id, pathname));
  return match ? match.id : null;
}
