import { Link } from 'react-router-dom';
import { HomeSectionHeader } from './HomeSectionHeader';

interface QuickAction {
  id: string;
  title: string;
  description: string;
  href: string;
  glyph: string;
}

export const HOME_QUICK_ACTIONS: QuickAction[] = [
  {
    id: 'new-session',
    title: 'Start a new session',
    description: 'Ask Copilot to build, fix, or explain something.',
    href: '/new',
    glyph: '✦',
  },
  {
    id: 'search',
    title: 'Search everything',
    description: 'Jump to sessions, repositories, pull requests, and issues.',
    href: '/search',
    glyph: '⌕',
  },
  {
    id: 'workspaces',
    title: 'Open a workspace',
    description: 'Open a terminal or browser, run commands or preview your app.',
    href: '/workspaces',
    glyph: '▤',
  },
  {
    id: 'pulls',
    title: 'Create a pull request',
    description: "Ship a session's changes for review.",
    href: '/pulls',
    glyph: '⇄',
  },
  {
    id: 'spaces',
    title: 'Create your own canvas',
    description: 'Build a custom canvas or dashboard in Spaces.',
    href: '/spaces',
    glyph: '◇',
  },
  {
    id: 'extensions',
    title: 'Customize the app',
    description: 'Connect your tools and add skills and extensions.',
    href: '/extensions',
    glyph: '⧉',
  },
];

export function HomeQuickActions() {
  return (
    <section className="home-section" aria-labelledby="home-quick-actions-title">
      <HomeSectionHeader
        headingId="home-quick-actions-title"
        label="Quick actions"
        description="Jump straight into common workflows."
      />
      <div className="home-quick-grid">
        {HOME_QUICK_ACTIONS.map((action) => (
          <Link key={action.id} to={action.href} className="home-quick-card">
            <span className="home-quick-glyph" aria-hidden="true">
              {action.glyph}
            </span>
            <span className="home-quick-body">
              <span className="home-quick-title">{action.title}</span>
              <span className="home-quick-description">{action.description}</span>
            </span>
            <span className="home-quick-arrow" aria-hidden="true">
              →
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
