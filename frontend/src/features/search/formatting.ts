import { timeAgo } from '@/lib/utils';

export type StatusTone = 'success' | 'danger' | 'warning' | 'accent' | 'neutral';

const STATUS_TONES: Record<string, StatusTone> = {
  completed: 'success',
  'merge-ready': 'success',
  open: 'success',
  merged: 'success',
  working: 'accent',
  loading: 'accent',
  'agent-merge-updates': 'accent',
  failed: 'danger',
  closed: 'danger',
  'answer-required': 'warning',
  interrupted: 'warning',
  draft: 'warning',
  paused: 'neutral',
  idle: 'neutral',
  public: 'neutral',
  private: 'neutral',
};

export function statusTone(status: string): StatusTone {
  return STATUS_TONES[status.toLowerCase()] ?? 'neutral';
}

export function humanizeStatus(status: string): string {
  const spaced = status.replace(/[-_]+/g, ' ').trim();
  if (!spaced) return '';
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function relativeTimeText(value: string | null | undefined): string {
  if (!value) return '';
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) return '';
  return timeAgo(value);
}

export function timestampOf(value: string | null | undefined): number {
  if (!value) return 0;
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? 0 : timestamp;
}
