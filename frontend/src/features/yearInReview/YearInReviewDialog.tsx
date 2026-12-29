import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Spinner } from '@/components/ui';
import type { YearInReviewStats } from '@shared/domain/diagnostics';
import { useRpcQuery } from '@/features/diagnostics';
import { cx } from '@/lib/utils';
import { YearInReviewSnow } from './YearInReviewSnow';
import './yearInReview.css';

const SHARE_LINK = 'https://gh.io/app';

type ChapterId = 'story' | 'sessions' | 'repositories' | 'models' | 'habits' | 'share';

interface RecapChapter {
  id: ChapterId;
  label: string;
}

const CHAPTER_LABELS: Record<ChapterId, string> = {
  story: 'Your story',
  sessions: 'Big ideas',
  repositories: 'Your regular haunts',
  models: 'Your lineup',
  habits: 'Your habits',
  share: 'Share your recap',
};

function buildChapters(stats: YearInReviewStats): RecapChapter[] {
  if (stats.sessions === 0) return [{ id: 'story', label: CHAPTER_LABELS.story }];
  const ids: ChapterId[] = ['story', 'sessions', 'repositories', 'models', 'habits', 'share'];
  return ids.map((id) => ({ id, label: CHAPTER_LABELS[id] }));
}

function pluralizeSessions(count: number): string {
  return `${count.toLocaleString()} ${count === 1 ? 'session' : 'sessions'}`;
}

function pluralizeDays(count: number): string {
  return `${count.toLocaleString()} ${count === 1 ? 'day' : 'days'}`;
}

function formatBusiestDay(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(parsed);
}

function describeFavoriteHour(hour: number, tied: boolean): string {
  if (tied) return 'You kept your own hours';
  if (hour < 5 || hour >= 21) return 'Night owl energy';
  if (hour < 12) return 'Early bird energy';
  return 'You found your rhythm';
}

function formatHour(hour: number): string {
  return new Date(Date.UTC(2026, 0, 4, hour)).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function describeFavoriteWeekday(weekday: number, tied: boolean): string {
  if (tied) return 'Every day looked a little like you';
  return new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 4 + weekday)));
}

export function buildShareText(stats: YearInReviewStats): string {
  return `I got GitHub App'd! ${pluralizeSessions(stats.sessions)} across ${pluralizeDays(stats.daysWithSessions)} in ${stats.year}. Get your year in the GitHub Copilot app: ${SHARE_LINK}`;
}

export function buildShareUrl(channel: 'x' | 'linkedin', stats: YearInReviewStats): string {
  const text = buildShareText(stats);
  if (channel === 'linkedin') {
    const url = new URL('https://www.linkedin.com/feed/');
    url.searchParams.set('shareActive', 'true');
    url.searchParams.set('text', `${text} ${SHARE_LINK}`);
    return url.toString();
  }
  const url = new URL('https://twitter.com/intent/tweet');
  url.searchParams.set('text', text);
  url.searchParams.set('url', SHARE_LINK);
  return url.toString();
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="yir-stat-tile">
      <span className="yir-stat-value">{value}</span>
      <span className="yir-stat-label">{label}</span>
    </div>
  );
}

function RankingList({ title, items, emptyLabel }: { title: string; items: { name: string; sessions: number }[]; emptyLabel: string }) {
  return (
    <div className="yir-ranking">
      <h3 className="yir-ranking-title">{title}</h3>
      {items.length === 0 ? (
        <p className="yir-muted">{emptyLabel}</p>
      ) : (
        <ol className="yir-ranking-list">
          {items.map((item, index) => (
            <li key={item.name} className="yir-ranking-item">
              <span className="yir-ranking-index">{index + 1}</span>
              <span className="yir-ranking-name">{item.name}</span>
              <span className="yir-ranking-count">{pluralizeSessions(item.sessions)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function ChapterBody({
  chapter,
  stats,
  shareFeedback,
  onCopySummary,
  onShare,
}: {
  chapter: ChapterId;
  stats: YearInReviewStats;
  shareFeedback: string | null;
  onCopySummary: () => void;
  onShare: (channel: 'x' | 'linkedin') => void;
}) {
  if (stats.sessions === 0) {
    return (
      <div className="yir-chapter">
        <span className="yir-eyebrow">GitHub Copilot app · In review</span>
        <h2 className="yir-chapter-title">Your next idea starts the story</h2>
        <p className="yir-chapter-text">
          We couldn&apos;t find any sessions in {stats.year} yet. Start a new session and come back later.
        </p>
        <div className="yir-chapter-actions">
          <Button variant="primary" onClick={() => window.location.assign('/new')}>
            New session
          </Button>
        </div>
      </div>
    );
  }

  if (chapter === 'story') {
    return (
      <div className="yir-chapter">
        <span className="yir-eyebrow">GitHub Copilot app · In review</span>
        <h2 className="yir-chapter-title">Your {stats.year} in review</h2>
        <p className="yir-chapter-text">A snapshot of your {stats.year}.</p>
        <div className="yir-stat-grid">
          <StatTile label="Sessions started" value={stats.sessions.toLocaleString()} />
          <StatTile label="Active days" value={stats.daysWithSessions.toLocaleString()} />
          <StatTile label="Longest streak" value={stats.longestStreak.toLocaleString()} />
          <StatTile label="Repositories" value={stats.repositoryCount.toLocaleString()} />
        </div>
      </div>
    );
  }

  if (chapter === 'sessions') {
    return (
      <div className="yir-chapter">
        <span className="yir-eyebrow">Big ideas</span>
        <h2 className="yir-chapter-title">You made space for ideas</h2>
        <p className="yir-chapter-text">
          You started {pluralizeSessions(stats.sessions)} across {pluralizeDays(stats.daysWithSessions)}, and kept the
          conversation going with {stats.messageCount.toLocaleString()} messages.
        </p>
        <div className="yir-highlight">
          <span className="yir-highlight-label">Big day energy</span>
          {stats.busiestDay ? (
            <>
              <span className="yir-highlight-value">{formatBusiestDay(stats.busiestDay.date)}</span>
              <span className="yir-highlight-caption">
                On {formatBusiestDay(stats.busiestDay.date)}, you started {pluralizeSessions(stats.busiestDay.sessions)},
                more than any other day this year.
              </span>
            </>
          ) : (
            <span className="yir-highlight-caption">No sessions recorded this year yet.</span>
          )}
        </div>
        <div className="yir-stat-grid yir-stat-grid--compact">
          <StatTile label="Pull requests" value={stats.pullRequestCount.toLocaleString()} />
          <StatTile label="Commits" value={stats.commitCount.toLocaleString()} />
          <StatTile label="Issues" value={stats.issueCount.toLocaleString()} />
        </div>
      </div>
    );
  }

  if (chapter === 'repositories') {
    return (
      <div className="yir-chapter">
        <span className="yir-eyebrow">Your regular haunts</span>
        <h2 className="yir-chapter-title">Your most-used repositories</h2>
        <p className="yir-chapter-text">
          Your year touched {stats.repositoryCount.toLocaleString()} {stats.repositoryCount === 1 ? 'repository' : 'repositories'}.
        </p>
        <RankingList
          title="Repositories"
          items={stats.repositories}
          emptyLabel="Sessions weren't linked to repositories yet."
        />
      </div>
    );
  }

  if (chapter === 'models') {
    return (
      <div className="yir-chapter">
        <span className="yir-eyebrow">Your lineup</span>
        <h2 className="yir-chapter-title">Your most-used models</h2>
        {stats.models.length > 0 ? (
          <p className="yir-chapter-text">Your most-saved model was {stats.models[0].name}.</p>
        ) : (
          <p className="yir-chapter-text">No saved models to rank this year.</p>
        )}
        <RankingList title="Your model lineup" items={stats.models} emptyLabel="No saved model data" />
      </div>
    );
  }

  if (chapter === 'habits') {
    return (
      <div className="yir-chapter">
        <span className="yir-eyebrow">Your habits</span>
        <h2 className="yir-chapter-title">
          {stats.favoriteHour
            ? describeFavoriteHour(stats.favoriteHour.hour, stats.favoriteHour.tied)
            : 'You found your rhythm'}
        </h2>
        <div className="yir-habit-grid">
          <div className="yir-habit-card">
            <span className="yir-habit-label">Favorite hour</span>
            <span className="yir-habit-value">
              {stats.favoriteHour ? (stats.favoriteHour.tied ? 'Spread out' : formatHour(stats.favoriteHour.hour)) : '—'}
            </span>
          </div>
          <div className="yir-habit-card">
            <span className="yir-habit-label">Favorite weekday</span>
            <span className="yir-habit-value">
              {stats.favoriteWeekday
                ? describeFavoriteWeekday(stats.favoriteWeekday.weekday, stats.favoriteWeekday.tied)
                : '—'}
            </span>
          </div>
          <div className="yir-habit-card">
            <span className="yir-habit-label">Longest streak</span>
            <span className="yir-habit-value">{pluralizeDays(stats.longestStreak)}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="yir-chapter">
      <span className="yir-eyebrow">Share your recap</span>
      <h2 className="yir-chapter-title">You&apos;ve been GitHub App&apos;d</h2>
      <p className="yir-chapter-text">{buildShareText(stats)}</p>
      <div className="yir-chapter-actions">
        <Button variant="primary" onClick={onCopySummary}>
          Copy summary
        </Button>
        <Button onClick={() => onShare('x')}>Share on X</Button>
        <Button onClick={() => onShare('linkedin')}>Share on LinkedIn</Button>
      </div>
      {shareFeedback && (
        <p className="yir-share-feedback" role="status">
          {shareFeedback}
        </p>
      )}
    </div>
  );
}

export interface YearInReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  year?: number;
}

export function YearInReviewDialog({ open, onOpenChange, year }: YearInReviewDialogProps) {
  const resolvedYear = year ?? new Date().getFullYear();
  const query = useRpcQuery<YearInReviewStats>('yearInReview.get', { year: resolvedYear }, open);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const stats = query.data;

  const chapters = useMemo<RecapChapter[]>(
    () => (stats ? buildChapters(stats) : [{ id: 'story', label: CHAPTER_LABELS.story }]),
    [stats],
  );
  const safeIndex = Math.min(chapterIndex, chapters.length - 1);
  const currentChapter = chapters[safeIndex];
  const isLast = safeIndex >= chapters.length - 1;

  useEffect(() => {
    if (open) {
      setChapterIndex(0);
      setShareFeedback(null);
    }
  }, [open, resolvedYear]);

  const close = useCallback(() => onOpenChange(false), [onOpenChange]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      else if (event.key === 'ArrowRight') setChapterIndex((index) => Math.min(index + 1, chapters.length - 1));
      else if (event.key === 'ArrowLeft') setChapterIndex((index) => Math.max(index - 1, 0));
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, close, chapters.length]);

  if (!open) return null;

  const copySummary = async () => {
    if (!stats) return;
    try {
      await navigator.clipboard.writeText(buildShareText(stats));
      setShareFeedback('Copied to clipboard. Paste it into your post.');
    } catch {
      setShareFeedback('Clipboard write failed. Try again.');
    }
  };

  const share = (channel: 'x' | 'linkedin') => {
    if (!stats) return;
    window.open(buildShareUrl(channel, stats), '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className="yir-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="yir-dialog" role="dialog" aria-modal="true" aria-label={`Year in review ${resolvedYear}`}>
        <YearInReviewSnow />
        <aside className="yir-chapters" aria-label="Your year chapters">
          <div className="yir-chapters-heading">Your year chapters</div>
          <ol className="yir-chapter-list">
            {chapters.map((chapter, index) => (
              <li key={chapter.id}>
                <button
                  type="button"
                  className={cx('yir-chapter-link', index === safeIndex && 'is-active')}
                  onClick={() => setChapterIndex(index)}
                >
                  <span className="yir-chapter-number">{String(index + 1).padStart(2, '0')}</span>
                  {chapter.label}
                </button>
              </li>
            ))}
          </ol>
        </aside>

        <section className="yir-main">
          <header className="yir-main-header">
            <span className="yir-main-brand">GitHub Copilot app</span>
            <button type="button" className="yir-close" aria-label="Close year in review" onClick={close}>
              ✕
            </button>
          </header>

          <div className="yir-main-body">
            {!stats && !query.error && (
              <div className="yir-state" aria-busy="true">
                <Spinner size="lg" />
                <p>Cooking up your recap…</p>
              </div>
            )}

            {query.error && !stats && (
              <div className="yir-state yir-state--error" role="alert">
                <h2 className="yir-chapter-title">Your recap couldn&apos;t load</h2>
                <p className="yir-chapter-text">{query.error}</p>
                <div className="yir-chapter-actions">
                  <Button variant="primary" onClick={query.refresh}>
                    Try again
                  </Button>
                  <Button onClick={close}>Close</Button>
                </div>
              </div>
            )}

            {stats && currentChapter && (
              <ChapterBody
                chapter={currentChapter.id}
                stats={stats}
                shareFeedback={shareFeedback}
                onCopySummary={copySummary}
                onShare={share}
              />
            )}
          </div>

          <footer className="yir-footer">
            <Button size="sm" disabled={safeIndex === 0} onClick={() => setChapterIndex((index) => Math.max(index - 1, 0))}>
              Back
            </Button>
            <span className="yir-footer-progress">
              {safeIndex + 1} / {chapters.length}
            </span>
            {isLast ? (
              <Button size="sm" variant="primary" onClick={close}>
                Done
              </Button>
            ) : (
              <Button
                size="sm"
                variant="primary"
                disabled={!stats}
                onClick={() => setChapterIndex((index) => Math.min(index + 1, chapters.length - 1))}
              >
                Next
              </Button>
            )}
          </footer>
        </section>
      </div>
    </div>
  );
}
