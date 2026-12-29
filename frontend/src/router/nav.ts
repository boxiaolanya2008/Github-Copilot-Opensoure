export interface NavItem {
  to: string;
  label: string;
  glyph: string;
  keywords?: string[];
}

export interface NavSection {
  id: string;
  title: string;
  items: NavItem[];
}

export interface NavLocation {
  pathname: string;
  search?: string;
}

export const NAV_SECTIONS: NavSection[] = [
  {
    id: 'work',
    title: 'Work',
    items: [
      { to: '/', label: 'Home', glyph: '⌂', keywords: ['start', 'home'] },
      { to: '/chats', label: 'Chats', glyph: '✦', keywords: ['chat', 'sessions', 'conversation'] },
      { to: '/workspaces', label: 'Workspaces', glyph: '▤', keywords: ['workspace', 'branches'] },
      { to: '/spaces', label: 'Spaces', glyph: '◇', keywords: ['space', 'canvas'] },
      { to: '/recent', label: 'Recent', glyph: '◷', keywords: ['history', 'recent sessions'] },
    ],
  },
  {
    id: 'code',
    title: 'Code',
    items: [
      { to: '/pulls', label: 'Pull requests', glyph: '⇄', keywords: ['pr', 'pulls', 'review'] },
      { to: '/issues', label: 'Issues', glyph: '◎', keywords: ['issue', 'bugs'] },
      { to: '/commits', label: 'Commits', glyph: '⋯', keywords: ['commit', 'history'] },
      { to: '/mywork', label: 'My work', glyph: '☑', keywords: ['my work', 'inbox', 'tasks'] },
      { to: '/inbox', label: 'Inbox', glyph: '✉', keywords: ['notifications', 'inbox'] },
    ],
  },
  {
    id: 'cloud',
    title: 'Automate',
    items: [
      { to: '/workflows', label: 'Workflows', glyph: '⟳', keywords: ['automation', 'automations', 'runs'] },
      { to: '/cloud-projects', label: 'Cloud projects', glyph: '☁', keywords: ['cloud', 'projects', 'agents'] },
      { to: '/software-factories', label: 'Software factories', glyph: '⛭', keywords: ['factory', 'automation', 'pipelines'] },
      { to: '/takeoff', label: 'Takeoff', glyph: '▲', keywords: ['takeoff', 'project'] },
      { to: '/templates', label: 'Templates', glyph: '▦', keywords: ['template', 'starter'] },
      { to: '/extensions', label: 'Extensions', glyph: '⧉', keywords: ['extensions', 'mcp', 'plugins', 'skills'] },
    ],
  },
  {
    id: 'insights',
    title: 'Insights',
    items: [
      { to: '/activity', label: 'Activity', glyph: '∿', keywords: ['activity', 'ticker'] },
      { to: '/pulse', label: 'Pulse', glyph: '♥', keywords: ['pulse', 'metrics'] },
      { to: '/security', label: 'Security', glyph: '⛨', keywords: ['security', 'alerts', 'dependabot'] },
      { to: '/health', label: 'Health', glyph: '✚', keywords: ['health', 'status', 'diagnostics'] },
    ],
  },
  {
    id: 'settings',
    title: 'Settings',
    items: [
      { to: '/settings', label: 'Settings', glyph: '⚙', keywords: ['settings', 'preferences', 'account', 'appearance', 'accessibility'] },
    ],
  },
];

export function isNavItemActive(location: NavLocation, item: NavItem): boolean {
  const { pathname } = location;
  if (item.to === '/') return pathname === '/';
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export function findActiveNavItem(location: NavLocation): NavItem | null {
  let best: NavItem | null = null;
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      if (!isNavItemActive(location, item)) continue;
      if (!best || item.to.length > best.to.length) best = item;
    }
  }
  return best;
}

export function findNavItemByTo(to: string): NavItem | null {
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      if (item.to === to) return item;
    }
  }
  return null;
}
