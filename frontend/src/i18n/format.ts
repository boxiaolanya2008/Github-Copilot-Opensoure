import { getLocale, normalizeLocale } from './state';
import { resolveMessage } from './catalog';

export type DateInput = string | number | Date;

function toTimestamp(value: DateInput): number {
  return (value instanceof Date ? value : new Date(value)).getTime();
}

export function formatNumber(
  value: number,
  options?: Intl.NumberFormatOptions,
  locale: string = getLocale(),
): string {
  return new Intl.NumberFormat(locale, options).format(value);
}

export function formatCurrency(
  value: number,
  currency = 'USD',
  options?: Intl.NumberFormatOptions,
  locale: string = getLocale(),
): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency, ...options }).format(value);
}

export function formatList(
  items: readonly string[],
  options?: Intl.ListFormatOptions,
  locale: string = getLocale(),
): string {
  return new Intl.ListFormat(locale, { style: options?.style ?? 'long', type: options?.type ?? 'conjunction' }).format(
    items,
  );
}

export interface RelativeTimeOptions {
  now?: DateInput;
  style?: 'long' | 'short';
}

const RELATIVE_UNITS: ReadonlyArray<{ unit: Intl.RelativeTimeFormatUnit; seconds: number }> = [
  { unit: 'year', seconds: 12 * 30 * 24 * 60 * 60 },
  { unit: 'month', seconds: 30 * 24 * 60 * 60 },
  { unit: 'day', seconds: 24 * 60 * 60 },
  { unit: 'hour', seconds: 60 * 60 },
  { unit: 'minute', seconds: 60 },
];

export function formatRelativeTime(
  value: DateInput,
  options: RelativeTimeOptions = {},
  locale: string = getLocale(),
): string {
  const timestamp = toTimestamp(value);
  if (!Number.isFinite(timestamp)) return 'Invalid Date';

  const nowMs = options.now === undefined ? Date.now() : toTimestamp(options.now);
  const elapsedSeconds = Math.floor((nowMs - timestamp) / 1000);
  const short = options.style === 'short';
  const messageLocale = normalizeLocale(locale) ?? 'en';

  if (elapsedSeconds < 60) {
    return resolveMessage(messageLocale, short ? 'time.now' : 'time.justNow');
  }

  for (const { unit, seconds } of RELATIVE_UNITS) {
    const amount = Math.floor(elapsedSeconds / seconds);
    if (amount >= 1) {
      const formatter = new Intl.RelativeTimeFormat(locale, {
        numeric: 'always',
        style: short ? 'narrow' : 'long',
      });
      return formatter.format(-amount, unit);
    }
  }

  return resolveMessage(messageLocale, 'time.justNow');
}

export function formatDuration(milliseconds: number): string {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return '0s';
  const totalSeconds = Math.floor(milliseconds / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  return `${hours}h ${totalMinutes % 60}m`;
}

export function formatElapsed(start: DateInput, end?: DateInput | null, now: number = Date.now()): string {
  const startMs = toTimestamp(start);
  if (!Number.isFinite(startMs)) return '0s';
  const endMs = end === undefined || end === null ? now : toTimestamp(end);
  if (!Number.isFinite(endMs)) return '0s';
  return formatDuration(endMs - startMs);
}

export interface DateTimeFormatOptions {
  dateOnly?: boolean;
  locale?: string;
}

const DATE_ONLY_SHAPE: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };
const TIME_SHAPE: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', hour12: true };

const utcDateFormatters = new Map<string, Intl.DateTimeFormat>();
const utcTimeFormatters = new Map<string, Intl.DateTimeFormat>();

function getUtcDateFormatter(locale: string): Intl.DateTimeFormat {
  let formatter = utcDateFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { ...DATE_ONLY_SHAPE, timeZone: 'UTC' });
    utcDateFormatters.set(locale, formatter);
  }
  return formatter;
}

function getUtcTimeFormatter(locale: string): Intl.DateTimeFormat {
  let formatter = utcTimeFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { ...TIME_SHAPE, timeZone: 'UTC' });
    utcTimeFormatters.set(locale, formatter);
  }
  return formatter;
}

const INVALID_DATE_LABEL = 'Invalid Date';

// Formats the local calendar fields as if they were UTC, so the displayed wall-clock date never shifts
// across time zones the way a plain UTC conversion would.
export function formatDateTime(value: DateInput, options: DateTimeFormatOptions = {}): string {
  const locale = options.locale ?? getLocale();
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return options.dateOnly ? INVALID_DATE_LABEL : `${INVALID_DATE_LABEL} · ${INVALID_DATE_LABEL}`;
  }

  const shifted = new Date(0);
  shifted.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  shifted.setUTCHours(date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());

  let dayLabel: string;
  let timeLabel: string;
  if (Number.isNaN(shifted.getTime())) {
    dayLabel = date.toLocaleDateString(locale, DATE_ONLY_SHAPE);
    timeLabel = date.toLocaleTimeString(locale, TIME_SHAPE);
  } else {
    dayLabel = getUtcDateFormatter(locale).format(shifted);
    timeLabel = getUtcTimeFormatter(locale).format(shifted);
  }

  return options.dateOnly ? dayLabel : `${dayLabel} · ${timeLabel}`;
}

const ABBREVIATION_THRESHOLDS = { thousand: 1e3, million: 1e6, billion: 1e9 } as const;

export type AbbreviationThreshold = keyof typeof ABBREVIATION_THRESHOLDS;

const ABBREVIATION_UNITS = [
  { value: 1e9, suffix: 'B' },
  { value: 1e6, suffix: 'M' },
  { value: 1e3, suffix: 'k' },
] as const;

export interface AbbreviateNumberOptions {
  threshold?: AbbreviationThreshold;
  decimals?: number;
  rounding?: 'floor' | 'round';
  locale?: string;
}

export interface AbbreviatedNumber {
  abbreviated: string;
  full: string;
}

export function abbreviateNumber(value: number, options: AbbreviateNumberOptions = {}): AbbreviatedNumber {
  const { threshold = 'thousand', decimals = 0, rounding = 'floor', locale = getLocale() } = options;
  const magnitude = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  const full = value.toLocaleString(locale);

  if (magnitude < ABBREVIATION_THRESHOLDS[threshold]) {
    return { abbreviated: full, full };
  }

  const truncate = (amount: number): string =>
    (rounding === 'round' ? Math.round(amount) : Math.floor(amount)).toString();
  const fixed = (amount: number): string => amount.toFixed(decimals).replace(/\.?0+$/, '');
  const scale = (amount: number): string => (decimals > 0 ? fixed(amount) : truncate(amount));

  for (let index = 0; index < ABBREVIATION_UNITS.length; index++) {
    const { value: unitValue, suffix } = ABBREVIATION_UNITS[index];
    if (magnitude < unitValue) continue;

    const scaled = magnitude / unitValue;
    const label = scale(scaled);
    if (Number(label) >= 1e3 && index > 0) {
      const previous = ABBREVIATION_UNITS[index - 1];
      const promoted = scale(magnitude / previous.value);
      return { abbreviated: `${sign}${promoted}${previous.suffix}`, full };
    }
    return { abbreviated: `${sign}${label}${suffix}`, full };
  }

  return { abbreviated: full, full };
}

export function stringifyLocale(value: unknown): string {
  if (Array.isArray(value)) return value.map(stringifyLocale).join(',');
  if (value === null || value === undefined) return '';
  return String(value);
}
