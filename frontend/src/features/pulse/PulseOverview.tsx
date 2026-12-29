import { cx, formatNumber, timeAgo } from '@/lib/utils';
import type { PulseSummary } from './types';

export interface PulseOverviewProps {
  summary: PulseSummary;
  loading: boolean;
}

interface PulseStatCard {
  id: string;
  label: string;
  value: number;
  caption: string;
  tone: 'accent' | 'purple' | 'success' | 'danger' | 'neutral';
}

function statCards(summary: PulseSummary): PulseStatCard[] {
  const { stats, contributors } = summary;
  return [
    {
      id: 'merged-pulls',
      label: 'Merged pull requests',
      value: stats.mergedPullRequests,
      caption: `${formatNumber(stats.openedPullRequests)} opened in this period`,
      tone: 'purple',
    },
    {
      id: 'opened-issues',
      label: 'Opened issues',
      value: stats.openedIssues,
      caption: 'New issues filed by contributors',
      tone: 'success',
    },
    {
      id: 'closed-issues',
      label: 'Closed issues',
      value: stats.closedIssues,
      caption: 'Issues resolved in this period',
      tone: 'danger',
    },
    {
      id: 'commits',
      label: 'Commits',
      value: stats.commits,
      caption: 'Pushed to the default branch',
      tone: 'neutral',
    },
    {
      id: 'contributors',
      label: 'Contributors',
      value: contributors.length,
      caption: 'People who pushed commits',
      tone: 'accent',
    },
  ];
}

function ContributorBars({ summary }: { summary: PulseSummary }) {
  if (summary.contributors.length === 0) {
    return (
      <div className="pulse-empty-inline">
        <p className="muted">No contributors in this period yet.</p>
      </div>
    );
  }
  const maxCommits = Math.max(...summary.contributors.map((contributor) => contributor.commits), 1);
  return (
    <ul className="pulse-contributor-list">
      {summary.contributors.map((contributor) => {
        const width = Math.max(4, Math.round((contributor.commits / maxCommits) * 100));
        const initial = contributor.login.slice(0, 1).toUpperCase();
        return (
          <li className="pulse-contributor-row" key={contributor.login}>
            <span className="pulse-contributor-avatar" aria-hidden="true">
              {initial}
            </span>
            <span className="pulse-contributor-login" title={contributor.login}>
              {contributor.login}
            </span>
            <span
              className="pulse-contributor-track"
              role="img"
              aria-label={`${contributor.login}: ${contributor.commits} commits`}
            >
              <span className="pulse-contributor-bar" style={{ width: `${width}%` }} />
            </span>
            <span className="pulse-contributor-count">{formatNumber(contributor.commits)}</span>
          </li>
        );
      })}
    </ul>
  );
}

function MergedPullList({ summary }: { summary: PulseSummary }) {
  if (summary.recentMergedPulls.length === 0) {
    return (
      <div className="pulse-empty-inline">
        <p className="muted">No pull requests were merged in this period.</p>
      </div>
    );
  }
  return (
    <ul className="pulse-merged-list">
      {summary.recentMergedPulls.map((pull) => (
        <li className="pulse-merged-row" key={pull.id}>
          <span className="pulse-merged-glyph" aria-hidden="true">
            ⇄
          </span>
          <div className="grow">
            <div className="pulse-merged-title-line">
              <span className="pulse-merged-title">{pull.title}</span>
              {pull.number != null ? <span className="pulse-merged-number mono">#{pull.number}</span> : null}
            </div>
            <div className="pulse-merged-meta">
              <span>{pull.author}</span>
              <span aria-hidden="true">·</span>
              <time dateTime={pull.mergedAt}>{timeAgo(pull.mergedAt)}</time>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function PulseOverview({ summary, loading }: PulseOverviewProps) {
  if (loading) {
    return (
      <div className="pulse-loading" aria-busy="true" aria-label="Loading repository pulse">
        <div className="pulse-stat-grid">
          {Array.from({ length: 5 }, (_, index) => (
            <div className="pulse-stat-card is-skeleton" key={index}>
              <span className="pulse-skeleton-line is-label" />
              <span className="pulse-skeleton-line is-value" />
              <span className="pulse-skeleton-line" />
            </div>
          ))}
        </div>
        <div className="pulse-panels">
          <div className="pulse-panel is-skeleton">
            <span className="pulse-skeleton-line is-heading" />
            {Array.from({ length: 5 }, (_, index) => (
              <span className="pulse-skeleton-line is-bar" key={index} />
            ))}
          </div>
          <div className="pulse-panel is-skeleton">
            <span className="pulse-skeleton-line is-heading" />
            {Array.from({ length: 3 }, (_, index) => (
              <span className="pulse-skeleton-line is-row" key={index} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pulse-overview">
      <div className="pulse-stat-grid">
        {statCards(summary).map((card) => (
          <article className={cx('pulse-stat-card', `is-${card.tone}`)} key={card.id}>
            <span className="pulse-stat-label">{card.label}</span>
            <span className="pulse-stat-value">{formatNumber(card.value)}</span>
            <span className="pulse-stat-caption">{card.caption}</span>
          </article>
        ))}
      </div>

      <div className="pulse-panels">
        <section className="pulse-panel" aria-label="Contributors">
          <header className="pulse-panel-head">
            <h2>Contributors</h2>
            <span className="pulse-panel-hint">{summary.contributors.length} active</span>
          </header>
          <ContributorBars summary={summary} />
        </section>

        <section className="pulse-panel" aria-label="Recently merged pull requests">
          <header className="pulse-panel-head">
            <h2>Recently merged</h2>
            <span className="pulse-panel-hint">{summary.stats.mergedPullRequests} merged</span>
          </header>
          <MergedPullList summary={summary} />
        </section>
      </div>
    </div>
  );
}

export default PulseOverview;
