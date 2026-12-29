import { Link } from 'react-router-dom';
import type { AccountSummary } from '@/features/search/searchSources';

interface HomeHeroProps {
  account: AccountSummary | null;
  counts: { sessions: number; workspaces: number; repositories: number };
  repositoryHref: string | null;
  loading: boolean;
}

export function HomeHero({ account, counts, repositoryHref, loading }: HomeHeroProps) {
  const displayName = account ? account.name || account.login : '';
  const countText = (value: number) => (loading ? '…' : String(value));

  return (
    <section className="home-hero" aria-labelledby="home-hero-title">
      <div className="home-hero-mark" aria-hidden="true">
        ◈
      </div>
      <div className="home-hero-copy">
        <span className="home-hero-eyebrow">{displayName ? `Welcome back, ${displayName}` : 'Welcome to Copilot'}</span>
        <h1 id="home-hero-title" className="home-hero-title">
          What will you build today?
        </h1>
        <p className="home-hero-subtitle">
          Ask Copilot to build, fix, or explain something — start a new session or jump straight into a repository.
        </p>
        <div className="home-hero-actions">
          <Link to="/new" className="home-button home-button--primary">
            Start new session
          </Link>
          <Link to={repositoryHref ?? '/workspaces'} className="home-button">
            Open a repository
          </Link>
          <Link to="/search" className="home-button home-button--ghost">
            Search everything
          </Link>
        </div>
        <div className="home-hero-stats">
          <Link to="/chats" className="home-hero-stat">
            <span className="home-hero-stat-value">{countText(counts.sessions)}</span>
            <span className="home-hero-stat-label">{counts.sessions === 1 ? 'Session' : 'Sessions'}</span>
          </Link>
          <Link to="/workspaces" className="home-hero-stat">
            <span className="home-hero-stat-value">{countText(counts.workspaces)}</span>
            <span className="home-hero-stat-label">{counts.workspaces === 1 ? 'Workspace' : 'Workspaces'}</span>
          </Link>
          <Link to="/recent" className="home-hero-stat">
            <span className="home-hero-stat-value">{countText(counts.repositories)}</span>
            <span className="home-hero-stat-label">{counts.repositories === 1 ? 'Repository' : 'Repositories'}</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
