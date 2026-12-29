import type { IssueState } from '@shared/domain/workItems';

const MONTH_DAY: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };

export function formatRelativeTime(iso: string, now: number = Date.now()): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '';
  const diff = Math.max(0, now - parsed);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return new Date(parsed).toLocaleDateString('en-US', MONTH_DAY);
}

export function issueStatusLabel(state: IssueState): string {
  return state === 'open' ? 'Open' : 'Closed';
}

export function issueStatusAria(issue: { title: string; number: number; state: IssueState }): string {
  return `${issue.title} #${issue.number}, ${issueStatusLabel(issue.state)} issue.`;
}

export function errorText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return 'Something went wrong.';
}

export function errorCodeOf(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code) return code;
  }
  return null;
}

export function isSignInRequired(code: string | null | undefined, message?: string | null): boolean {
  if (code === 'github_unauthorized' || code === 'unauthorized') return true;
  return typeof message === 'string' && message.includes('Sign in to GitHub');
}

export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
