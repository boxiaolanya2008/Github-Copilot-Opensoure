import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import './navigation.css';

export interface BreadcrumbEntry {
  label: string;
  to?: string;
  current?: boolean;
}

export interface BreadcrumbsProps {
  items?: BreadcrumbEntry[];
  variant?: 'default' | 'view-header';
  className?: string;
  children?: ReactNode;
}

export interface BreadcrumbItemProps {
  children?: ReactNode;
  to?: string;
  current?: boolean;
  className?: string;
  trailingIcon?: ReactNode;
  title?: string;
}

export interface BreadcrumbSeparatorProps {
  children?: ReactNode;
  className?: string;
}

const SECTION_LABELS: Record<string, string> = {
  chats: 'Chats',
  workspaces: 'Workspaces',
  spaces: 'Spaces',
  recent: 'Recent',
  pulls: 'Pull requests',
  issues: 'Issues',
  commits: 'Commits',
  code: 'Code',
  mywork: 'My work',
  inbox: 'Inbox',
  extensions: 'Extensions',
  pulse: 'Pulse',
  security: 'Security',
  activity: 'Activity',
  grid: 'Grid',
  health: 'Health',
  templates: 'Templates',
  workflows: 'Workflows',
  'cloud-projects': 'Cloud projects',
  cloud: 'Cloud',
  'software-factories': 'Software factories',
  projects: 'Projects',
  takeoff: 'Takeoff',
  dashboards: 'Dashboards',
  dashboard: 'Dashboard',
  dreaming: 'Dreaming',
  groups: 'Group',
  'preview-repositories': 'Preview repositories',
  search: 'Search',
  'workflow-runs': 'Workflow run',
  onboarding: 'Onboarding',
  new: 'New session',
  settings: 'Settings',
  customize: 'Customize',
  owners: 'Owner',
  repositories: 'Repository',
  'my-copilot': 'My Copilot',
};

const PARAM_LABELS: Record<string, string> = {
  chatId: 'Chat',
  workspaceId: 'Workspace',
  spaceId: 'Space',
  number: 'Item',
  sha: 'Commit',
  runId: 'Run',
  projectId: 'Project',
  automationId: 'Automation',
  draftId: 'Draft',
  dashboardTabId: 'Dashboard',
  workflowId: 'Workflow',
  groupId: 'Group',
  instanceId: 'Canvas',
  accountId: 'Account',
  scope: 'Scope',
  name: 'Repository',
};

const RESERVED_TOP_SEGMENTS = new Set([
  ...Object.keys(SECTION_LABELS),
  'pulls',
  'issues',
  'commits',
  'code',
  'mywork',
  'inbox',
  'takeoff',
  'spaces',
  'templates',
  'activity',
  'recent',
]);

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function humanizeSegment(segment: string): string {
  const decoded = safeDecode(segment);
  if (decoded.length <= 16) return decoded;
  if (/^[0-9a-f-]{16,}$/i.test(decoded)) return decoded.slice(0, 8);
  return decoded;
}

function buildLabel(segment: string, previous: string): string {
  if (PARAM_LABELS[segment]) return PARAM_LABELS[segment];
  const paramPattern = /^(:[A-Za-z]+)/;
  const match = segment.match(paramPattern);
  if (match) return PARAM_LABELS[match[1].slice(1)] ?? humanizeSegment(segment);
  switch (previous) {
    case 'pulls':
      return `Pull request #${safeDecode(segment)}`;
    case 'issues':
      return `Issue #${safeDecode(segment)}`;
    case 'commits':
      return `Commit ${humanizeSegment(segment)}`;
    case 'chats':
      return 'Chat';
    case 'workspaces':
      return 'Workspace';
    case 'spaces':
      return 'Space';
    case 'workflow-runs':
      return 'Run';
    case 'dashboards':
      return humanizeSegment(segment);
    default:
      break;
  }
  return humanizeSegment(segment);
}

export function deriveBreadcrumbTrail(pathname: string, labelOverrides: Record<string, string> = {}): BreadcrumbEntry[] {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return [{ label: 'Home', to: '/', current: true }];

  const trail: BreadcrumbEntry[] = [{ label: 'Home', to: '/' }];

  const first = segments[0];
  const isRepositoryLayout = !RESERVED_TOP_SEGMENTS.has(first) && segments.length >= 2 && !first.includes('.');

  if (isRepositoryLayout) {
    const owner = safeDecode(first);
    const repo = safeDecode(segments[1]);
    trail.push({ label: owner });
    const repoBase = `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    trail.push({ label: repo, to: segments.length > 2 ? repoBase : undefined });
    let path = repoBase;
    for (let index = 2; index < segments.length; index += 1) {
      const segment = segments[index];
      const previous = segments[index - 1];
      if (segment === 'code' && index === 2) {
        trail.push({ label: 'Code' });
        continue;
      }
      path = `${path}/${segment}`;
      const label = labelOverrides[path] ?? buildLabel(segment, previous);
      trail.push({ label, to: index < segments.length - 1 ? path : undefined });
    }
  } else {
    let path = '';
    for (let index = 0; index < segments.length; index += 1) {
      const segment = segments[index];
      const previous = segments[index - 1] ?? '';
      path = `${path}/${segment}`;
      const label =
        labelOverrides[path] ??
        labelOverrides[`${previous}:${segment}`] ??
        (index === 0 ? SECTION_LABELS[segment] ?? humanizeSegment(segment) : buildLabel(segment, previous));
      trail.push({ label, to: index < segments.length - 1 ? path : undefined });
    }
  }

  const last = trail[trail.length - 1];
  if (last && segments.length > 0) last.current = true;
  return trail;
}

export function Breadcrumbs({ items, variant = 'default', className, children }: BreadcrumbsProps) {
  const classes = [
    'nav-breadcrumbs',
    variant === 'view-header' ? 'nav-breadcrumbs--view-header' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  if (children !== undefined) {
    return (
      <nav aria-label="Breadcrumb" className={classes}>
        {children}
      </nav>
    );
  }

  const entries = items ?? [];
  return (
    <nav aria-label="Breadcrumb" className={classes}>
      <ol className="nav-breadcrumbs-list">
        {entries.map((entry, index) => (
          <li key={`${entry.label}-${index}`} className="nav-breadcrumbs-list-item">
            <BreadcrumbItem to={entry.current ? undefined : entry.to} current={entry.current}>
              {entry.label}
            </BreadcrumbItem>
            {index < entries.length - 1 && <BreadcrumbSeparator />}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function BreadcrumbItem({ children, to, current, className, trailingIcon, title }: BreadcrumbItemProps) {
  const classes = ['nav-breadcrumb-item', className ?? ''].filter(Boolean).join(' ');
  const content = (
    <>
      <span className="nav-breadcrumb-item-label">{children}</span>
      {trailingIcon && <span className="nav-breadcrumb-item-trailing">{trailingIcon}</span>}
    </>
  );

  if (to && !current) {
    return (
      <Link to={to} className={`${classes} nav-breadcrumb-item--link`} title={title}>
        {content}
      </Link>
    );
  }

  return (
    <span className={classes} aria-current={current ? 'page' : undefined} title={title}>
      {content}
    </span>
  );
}

export function BreadcrumbSeparator({ children = '/', className }: BreadcrumbSeparatorProps) {
  return (
    <span className={`nav-breadcrumb-separator ${className ?? ''}`.trim()} aria-hidden="true">
      {children}
    </span>
  );
}

export function useBreadcrumbs(labelOverrides?: Record<string, string>): BreadcrumbEntry[] {
  const location = useLocation();
  return deriveBreadcrumbTrail(location.pathname, labelOverrides);
}

export function AutoBreadcrumbs({ labelOverrides, variant, className }: Omit<BreadcrumbsProps, 'items'> & { labelOverrides?: Record<string, string> }) {
  const items = useBreadcrumbs(labelOverrides);
  return <Breadcrumbs items={items} variant={variant} className={className} />;
}
