import { getLocale } from './localeStore';
import type { Locale } from './types';

export type DateInput = Date | number | string;

export interface RelativeTimeOptions {
  short?: boolean;
  now?: number;
  locale?: Locale;
}

const DAYS_BEFORE_MONTHS = 30;
const DAYS_IN_MONTH = 30;

function toTimestamp(value: DateInput): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

function formatEnglishRelativeTime(elapsedSeconds: number, short: boolean): string {
  if (elapsedSeconds < 60) return short ? 'now' : 'just now';
  const minutes = Math.floor(elapsedSeconds / 60);
  if (minutes < 60) return short ? `${minutes}m` : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return short ? `${hours}h` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return short ? `${days}d` : `${days}d ago`;
  const months = Math.floor(days / DAYS_IN_MONTH);
  if (months < 12) return short ? `${months}mo` : `${months}mo ago`;
  const years = Math.floor(months / 12);
  return short ? `${years}y` : `${years}y ago`;
}

function formatLocalizedRelativeTime(
  locale: Locale,
  elapsedSeconds: number,
  short: boolean,
): string {
  const formatter = new Intl.RelativeTimeFormat(locale, {
    numeric: 'auto',
    style: short ? 'short' : 'long',
  });
  const seconds = Math.floor(elapsedSeconds);
  if (seconds < 60) return formatter.format(-seconds, 'second');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return formatter.format(-minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return formatter.format(-hours, 'hour');
  const days = Math.floor(hours / 24);
  if (days < DAYS_BEFORE_MONTHS) return formatter.format(-days, 'day');
  const months = Math.floor(days / DAYS_IN_MONTH);
  if (months < 12) return formatter.format(-months, 'month');
  return formatter.format(-Math.floor(months / 12), 'year');
}

export function formatRelativeTime(value: DateInput, options: RelativeTimeOptions = {}): string {
  const { short = false, now = Date.now(), locale = getLocale() } = options;
  const timestamp = toTimestamp(value);
  if (!Number.isFinite(timestamp)) return locale === 'en' ? 'just now' : formatLocalizedRelativeTime(locale, 0, short);
  const elapsedSeconds = Math.floor((now - timestamp) / 1000);
  if (locale === 'en') return formatEnglishRelativeTime(elapsedSeconds, short);
  return formatLocalizedRelativeTime(locale, elapsedSeconds, short);
}

const UTC_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const UTC_TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'UTC',
});

const INVALID_DATE = 'Invalid Date';

/**
 * Original `time-ago-format` calendar formatter: the wall-clock fields of the
 * local date are relabelled as UTC so all clients render the same string.
 */
export function formatDateTime(value: DateInput, options: { dateOnly?: boolean } = {}): string {
  const { dateOnly = false } = options;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return dateOnly ? INVALID_DATE : `${INVALID_DATE} · ${INVALID_DATE}`;

  const shifted = new Date(0);
  shifted.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  shifted.setUTCHours(date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());

  if (Number.isNaN(shifted.getTime())) {
    const fallbackDate = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    if (dateOnly) return fallbackDate;
    const fallbackTime = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    return `${fallbackDate} · ${fallbackTime}`;
  }

  const formattedDate = UTC_DATE_FORMATTER.format(shifted);
  return dateOnly ? formattedDate : `${formattedDate} · ${UTC_TIME_FORMATTER.format(shifted)}`;
}

export type AbbreviationThreshold = 'thousand' | 'million' | 'billion';

export type NumberRounding = 'floor' | 'round';

export interface AbbreviatedNumber {
  abbreviated: string;
  full: string;
}

const ABBREVIATION_THRESHOLDS: Record<AbbreviationThreshold, number> = {
  thousand: 1e3,
  million: 1e6,
  billion: 1e9,
};

const ABBREVIATION_UNITS = [
  { value: 1e9, suffix: 'B' },
  { value: 1e6, suffix: 'M' },
  { value: 1e3, suffix: 'k' },
] as const;

export function abbreviateNumber(
  value: number,
  threshold: AbbreviationThreshold = 'thousand',
  decimals = 0,
  rounding: NumberRounding = 'floor',
): AbbreviatedNumber {
  const absolute = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  const full = value.toLocaleString();
  if (absolute < ABBREVIATION_THRESHOLDS[threshold]) return { abbreviated: full, full };

  const rawUnit = (amount: number): string =>
    (rounding === 'round' ? Math.round(amount) : Math.floor(amount)).toString();
  const scaledUnit = (amount: number): string =>
    decimals > 0 ? amount.toFixed(decimals).replace(/\.?0+$/, '') : rawUnit(amount);

  for (let index = 0; index < ABBREVIATION_UNITS.length; index += 1) {
    const unit = ABBREVIATION_UNITS[index];
    if (absolute >= unit.value) {
      const scaled = absolute / unit.value;
      const text = scaledUnit(scaled);
      if (Number(text) >= 1000 && index > 0) {
        const previous = ABBREVIATION_UNITS[index - 1];
        return {
          abbreviated: `${sign}${scaledUnit(absolute / previous.value)}${previous.suffix}`,
          full,
        };
      }
      return { abbreviated: `${sign}${text}${unit.suffix}`, full };
    }
  }
  return { abbreviated: full, full };
}

export interface NumberFormatOptions {
  abbreviated?: boolean;
  threshold?: AbbreviationThreshold;
  decimals?: number;
  rounding?: NumberRounding;
  locale?: string;
}

export function formatNumber(value: number, options: NumberFormatOptions = {}): string {
  const {
    abbreviated = false,
    threshold = 'thousand',
    decimals = 0,
    rounding = 'floor',
    locale,
  } = options;
  if (abbreviated) return abbreviateNumber(value, threshold, decimals, rounding).abbreviated;
  return new Intl.NumberFormat(locale ?? getLocale()).format(value);
}

/**
 * Original `formatElapsed`: whole seconds under a minute, whole minutes under
 * an hour, then `Xh Ym`. Negative or invalid ranges collapse to `0s`.
 */
export function formatDuration(start: DateInput, end?: DateInput, now: number = Date.now()): string {
  const startMs = new Date(start).getTime();
  if (!Number.isFinite(startMs)) return '0s';
  const endMs = end === undefined ? now : new Date(end).getTime();
  const elapsed = endMs - startMs;
  if (elapsed < 0) return '0s';
  const seconds = Math.floor(elapsed / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
