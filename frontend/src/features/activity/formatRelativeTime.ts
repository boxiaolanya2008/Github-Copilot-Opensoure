const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const MONTH_MS = 30 * DAY_MS;
const YEAR_MS = 12 * MONTH_MS;

export function formatRelativeTime(value: string | number | Date, now: number = Date.now(), compact = false): string {
  const timestamp = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(timestamp)) return '';
  const seconds = Math.floor((now - timestamp) / SECOND_MS);
  if (seconds < 60) return compact ? 'now' : 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return compact ? `${minutes}m` : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return compact ? `${hours}h` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return compact ? `${days}d` : `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return compact ? `${months}mo` : `${months}mo ago`;
  const years = Math.floor(months / 12);
  return compact ? `${years}y` : `${years}y ago`;
}

const MONTH_DAY_FORMAT = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function formatMonthDayRange(startMs: number, endMs: number): string {
  return MONTH_DAY_FORMAT.formatRange(new Date(startMs), new Date(endMs));
}

export function formatTimestampTitle(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Invalid Date';
  return `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} · ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' })}`;
}
