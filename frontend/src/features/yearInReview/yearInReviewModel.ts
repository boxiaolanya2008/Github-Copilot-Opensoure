import type { ReactNode } from 'react';
import type { YearInReviewNamedCount, YearInReviewReview } from '@shared/domain/diagnostics';
import { yearInReviewToneColors } from './YearInReviewSnow';

function capitalize(value: string): string {
  return value.length > 0 ? `${value[0].toUpperCase()}${value.slice(1)}` : value;
}

export function formatModelName(modelId: string): string {
  if (modelId === 'hydrafusion-max') return 'HydraFusion Max';
  if (modelId.startsWith('hydrafusion')) return 'HydraFusion';

  const claude = /^claude-(opus|sonnet|haiku)-(\d+(?:\.\d+)?)$/.exec(modelId);
  if (claude) return `Claude ${capitalize(claude[1])} ${claude[2]}`;

  const gpt = /^gpt-(\d+(?:\.\d+)?[a-z]?)(?:-(sol|astra|luna|terra|codex)(-fast)?)?$/.exec(modelId);
  if (gpt) {
    if (!gpt[2]) return `GPT-${gpt[1]}`;
    const separator = gpt[2] === 'codex' ? '-' : ' ';
    return `GPT-${gpt[1]}${separator}${capitalize(gpt[2])}${gpt[3] ? ' Fast' : ''}`;
  }

  const gemini = /^gemini-(\d+(?:\.\d+)?)-(neon|hydrogen|carbon|argon|flash|pro)$/.exec(modelId);
  if (gemini) return `Gemini ${gemini[1]} ${capitalize(gemini[2])}`;

  const grok = /^grok-(\d+(?:\.\d+)?)$/.exec(modelId);
  if (grok) return `Grok ${grok[1]}`;

  const mai = /^mai-code-(\d+(?:\.\d+)?)(-flash)?$/.exec(modelId);
  if (mai) return `MAI Code ${mai[1]}${mai[2] ? ' Flash' : ''}`;

  return modelId;
}

export function formatSessionCount(count: number): string {
  return `${count.toLocaleString()} session${count === 1 ? '' : 's'}`;
}

export function formatMessageCount(count: number): string {
  return `${count.toLocaleString()} message${count === 1 ? '' : 's'}`;
}

export function formatModelLineup(models: YearInReviewNamedCount[]): string {
  return models.map((model) => `${model.name}: ${formatSessionCount(model.sessions)}`).join('. ');
}

export function cleanConversationTitle(title: string | null | undefined): string | null {
  const trimmed = title?.trim();
  if (!trimmed || trimmed.startsWith('<')) return null;
  return trimmed;
}

export function truncateShareModelName(name: string): string {
  const characters = Array.from(name);
  return characters.length > 20 ? `${characters.slice(0, 19).join('')}…` : name;
}

export function formatReviewHour(hour: number): string {
  return new Date(Date.UTC(2026, 0, 4, hour)).toLocaleTimeString(undefined, { hour: 'numeric', timeZone: 'UTC' });
}

export function formatReviewWeekday(weekday: number): string {
  return new Date(Date.UTC(2026, 0, 4 + weekday)).toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' });
}

export function formatReviewDate(date: string, includeYear = true): string {
  const formatter = new Intl.DateTimeFormat(undefined, {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
    ...(includeYear ? { year: 'numeric' } : {}),
  });
  return formatter.format(new Date(`${date}T00:00:00Z`));
}

export interface ReviewStat {
  label: string;
  value: number;
  color: 'sessions' | 'days' | 'streak' | 'repositories';
}

export function reviewStats(review: YearInReviewReview): ReviewStat[] {
  return [
    { label: 'Sessions started', value: review.sessions, color: 'sessions' },
    { label: 'Active days', value: review.days_with_sessions, color: 'days' },
    { label: 'Longest streak', value: review.longest_streak, color: 'streak' },
    { label: 'Repositories', value: review.repository_count, color: 'repositories' },
  ];
}

export interface ReviewActivityStat {
  label: string;
  value: number;
}

export function githubStatsTotal(review: YearInReviewReview): number {
  const github = review.github;
  if (!github || github.status !== 'ok') return 0;
  return github.pull_requests + github.issues + github.commits;
}

export function hasReviewActivity(review: YearInReviewReview): boolean {
  return (
    review.sessions > 0 ||
    (review.message_count ?? 0) > 0 ||
    (review.workspace_count ?? 0) > 0 ||
    githubStatsTotal(review) > 0
  );
}

export function reviewActivityStats(review: YearInReviewReview): ReviewActivityStat[] {
  const stats: ReviewActivityStat[] = [
    { label: 'Messages', value: review.message_count ?? 0 },
    { label: 'Workspaces', value: review.workspace_count ?? 0 },
  ];
  const github = review.github;
  if (github && github.status === 'ok') {
    stats.push(
      { label: 'Pull requests', value: github.pull_requests },
      { label: 'Issues', value: github.issues },
      { label: 'Commits', value: github.commits },
    );
  }
  return stats;
}

export function reviewSummaryAnnouncement(review: YearInReviewReview): string {
  return `A snapshot of your ${review.year}. ${reviewStats(review)
    .map((stat) => `${stat.label}: ${stat.value.toLocaleString()}.`)
    .join(' ')} Messages: ${(review.message_count ?? 0).toLocaleString()}. Workspaces: ${(review.workspace_count ?? 0).toLocaleString()}.`;
}

export function habitHeadline(review: YearInReviewReview): string {
  const hour = review.favorite_hour;
  if (!hour) return 'Your regular haunts';
  if (hour.tied) return 'You kept your own hours';
  if (hour.value < 5 || hour.value >= 21) return 'Night owl energy';
  if (hour.value < 12) return 'Early bird energy';
  return 'You found your rhythm';
}

export function habitDescription(review: YearInReviewReview): string {
  const parts: string[] = [];
  if (review.favorite_hour) {
    const hour = review.favorite_hour;
    parts.push(
      `${hour.tied ? 'One of your busiest hours was' : 'Your sessions peaked around'} ${formatReviewHour(hour.value)}.`,
    );
  }
  if (review.favorite_weekday) {
    const weekday = review.favorite_weekday;
    parts.push(`${weekday.tied ? 'Often active' : 'Most active'} on ${formatReviewWeekday(weekday.value)}.`);
  }
  return parts.join(' ');
}

export function statColorForTone(tone: 'light' | 'dark', color: ReviewStat['color']): string {
  return yearInReviewToneColors(tone)[color];
}

export interface ReviewSlideAction {
  label: string;
  onClick: () => void;
}

export interface ReviewSlide {
  id: string;
  name: string;
  title: string;
  description: string;
  descriptionHidden?: boolean;
  details?: ReactNode;
  artwork: ReactNode;
  layout?: 'wide';
  skipArtworkTransition?: boolean;
  action?: ReviewSlideAction;
  secondaryAction?: ReviewSlideAction;
  additionalActions?: ReactNode;
}

export type ReviewFeatureEntry = ReviewSlide | ({ kind: 'loading' | 'default' } & Record<string, unknown>);

export function hasKind(entry: ReviewFeatureEntry): entry is { kind: 'loading' | 'default' } & Record<string, unknown> {
  return 'kind' in entry;
}
