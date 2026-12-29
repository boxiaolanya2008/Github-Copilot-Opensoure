import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import type { YearActivityRanking, YearInReviewStats } from '@shared/domain/diagnostics';
import { useRpcQuery } from '@/features/diagnostics';
import { YearInReviewDialog } from './YearInReviewDialog';
import './yearInReview.css';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const WEEKDAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatBusiestDay(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(parsed);
}

function formatHour(hour: number): string {
  return new Date(Date.UTC(2026, 0, 4, hour)).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function ActivityMiniList({ title, items, emptyLabel }: { title: string; items: YearActivityRanking[]; emptyLabel: string }) {
  return (
    <div className="yir-view-panel">
      <h3 className="yir-view-panel-title">{title}</h3>
      {items.length === 0 ? (
        <p className="yir-muted">{emptyLabel}</p>
      ) : (
        <ol className="yir-view-ranking">
          {items.map((item) => (
            <li key={item.name} className="yir-view-ranking-row">
              <span className="yir-view-ranking-name">{item.name}</span>
              <span className="yir-view-ranking-bar" aria-hidden="true">
                <span style={{ width: `${Math.max(6, Math.round((item.sessions / items[0].sessions) * 100))}%` }} />
              </span>
              <span className="yir-view-ranking-count">{item.sessions.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function YearInReviewContent({ stats }: { stats: YearInReviewStats }) {
  const maxMonth = Math.max(1, ...stats.sessionsByMonth.map((entry) => entry.count));
  return (
    <div className="yir-view-content">
      <div className="yir-view-stats">
        <div className="yir-view-stat">
          <span className="yir-view-stat-value">{stats.sessions.toLocaleString()}</span>
          <span className="yir-view-stat-label">Sessions started</span>
        </div>
        <div className="yir-view-stat">
          <span className="yir-view-stat-value">{stats.daysWithSessions.toLocaleString()}</span>
          <span className="yir-view-stat-label">Active days</span>
        </div>
        <div className="yir-view-stat">
          <span className="yir-view-stat-value">{stats.longestStreak.toLocaleString()}</span>
          <span className="yir-view-stat-label">Longest streak</span>
        </div>
        <div className="yir-view-stat">
          <span className="yir-view-stat-value">{stats.repositoryCount.toLocaleString()}</span>
          <span className="yir-view-stat-label">Repositories</span>
        </div>
        <div className="yir-view-stat">
          <span className="yir-view-stat-value">{stats.pullRequestCount.toLocaleString()}</span>
          <span className="yir-view-stat-label">Pull requests</span>
        </div>
        <div className="yir-view-stat">
          <span className="yir-view-stat-value">{stats.commitCount.toLocaleString()}</span>
          <span className="yir-view-stat-label">Commits</span>
        </div>
      </div>

      <div className="yir-view-panel">
        <h3 className="yir-view-panel-title">Sessions by month</h3>
        <div className="yir-month-chart" role="img" aria-label={`Sessions by month for ${stats.year}`}>
          {stats.sessionsByMonth.map((entry) => (
            <div key={entry.month} className="yir-month-column">
              <span className="yir-month-count">{entry.count > 0 ? entry.count : ''}</span>
              <div className="yir-month-track">
                <div
                  className="yir-month-bar"
                  style={{ height: `${Math.round((entry.count / maxMonth) * 100)}%` }}
                  title={`${MONTH_LABELS[entry.month - 1]}: ${entry.count} sessions`}
                />
              </div>
              <span className="yir-month-label">{MONTH_LABELS[entry.month - 1]}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="yir-view-columns">
        <ActivityMiniList
          title="Most-used repositories"
          items={stats.repositories}
          emptyLabel="Sessions weren't linked to repositories yet."
        />
        <ActivityMiniList title="Top models" items={stats.models} emptyLabel="No saved model data for this year." />
      </div>

      <div className="yir-view-panel yir-view-facts">
        <div className="yir-view-fact">
          <span className="yir-view-fact-label">Busiest day</span>
          <span className="yir-view-fact-value">
            {stats.busiestDay
              ? `${formatBusiestDay(stats.busiestDay.date)} · ${stats.busiestDay.sessions.toLocaleString()} sessions`
              : '—'}
          </span>
        </div>
        <div className="yir-view-fact">
          <span className="yir-view-fact-label">Favorite hour</span>
          <span className="yir-view-fact-value">
            {stats.favoriteHour ? (stats.favoriteHour.tied ? 'Spread across the day' : formatHour(stats.favoriteHour.hour)) : '—'}
          </span>
        </div>
        <div className="yir-view-fact">
          <span className="yir-view-fact-label">Favorite weekday</span>
          <span className="yir-view-fact-value">
            {stats.favoriteWeekday
              ? stats.favoriteWeekday.tied
                ? 'Every day'
                : WEEKDAY_LABELS[stats.favoriteWeekday.weekday]
              : '—'}
          </span>
        </div>
      </div>
    </div>
  );
}

export interface YearInReviewViewProps {
  year?: number;
  onOpenRecap?: () => void;
  className?: string;
}

export function YearInReviewView({ year, onOpenRecap, className }: YearInReviewViewProps) {
  const resolvedYear = year ?? new Date().getFullYear();
  const query = useRpcQuery<YearInReviewStats>('yearInReview.get', { year: resolvedYear });
  const [dialogOpen, setDialogOpen] = useState(false);
  const stats = query.data;

  const openRecap = () => {
    if (onOpenRecap) onOpenRecap();
    else setDialogOpen(true);
  };

  return (
    <section className={className ? `yir-view ${className}` : 'yir-view'}>
      <header className="yir-view-header">
        <div>
          <h2 className="yir-view-title">Your year in review</h2>
          <p className="yir-view-subtitle">A snapshot of your {resolvedYear}.</p>
        </div>
        <Button variant="primary" size="sm" onClick={openRecap} disabled={!stats}>
          Open recap
        </Button>
      </header>

      {!stats && !query.error && (
        <div className="yir-view-loading" aria-busy="true" aria-label="Loading year in review">
          <Skeleton height={56} />
          <Skeleton height={160} />
          <Skeleton height={96} />
        </div>
      )}

      {query.error && !stats && (
        <ErrorState title="Your recap couldn't load" description={query.error} onRetry={query.refresh} />
      )}

      {stats && stats.sessions === 0 && (
        <EmptyState
          title={`No activity in ${resolvedYear} yet`}
          description="Start a session and your year in review will take shape."
          action={
            <Link to="/new" className="ui-btn ui-btn--primary ui-btn--sm">
              New session
            </Link>
          }
        />
      )}

      {stats && stats.sessions > 0 && <YearInReviewContent stats={stats} />}

      {!onOpenRecap && <YearInReviewDialog open={dialogOpen} onOpenChange={setDialogOpen} year={resolvedYear} />}
    </section>
  );
}
