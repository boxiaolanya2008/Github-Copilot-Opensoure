export type ClassValue =
  | string
  | number
  | false
  | null
  | undefined
  | Record<string, boolean | null | undefined>
  | ClassValue[];

export function cx(...values: ClassValue[]): string {
  const classes: string[] = [];
  const append = (value: ClassValue): void => {
    if (!value) return;
    if (typeof value === 'string' || typeof value === 'number') {
      classes.push(String(value));
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) append(item);
      return;
    }
    for (const [key, enabled] of Object.entries(value)) {
      if (enabled) classes.push(key);
    }
  };
  for (const value of values) append(value);
  return classes.join(' ');
}

export function uid(prefix = ''): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}-${raw}` : raw;
}

export type DateInput = Date | string | number;

const DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'UTC',
});

function toDate(value: DateInput): Date {
  return value instanceof Date ? value : new Date(value);
}

export interface FormatDateOptions {
  dateOnly?: boolean;
}

export function formatDate(value: DateInput | null | undefined, options: FormatDateOptions = {}): string {
  if (value === null || value === undefined) return '';
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return options.dateOnly ? 'Invalid Date' : 'Invalid Date · Invalid Date';
  const synthetic = new Date(0);
  synthetic.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  synthetic.setUTCHours(date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
  if (Number.isNaN(synthetic.getTime())) {
    const day = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    if (options.dateOnly) return day;
    return `${day} · ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
  }
  const day = DATE_FORMATTER.format(synthetic);
  return options.dateOnly ? day : `${day} · ${TIME_FORMATTER.format(synthetic)}`;
}

export interface TimeAgoOptions {
  now?: DateInput;
  short?: boolean;
}

export function timeAgo(value: DateInput | null | undefined, options: TimeAgoOptions = {}): string {
  if (value === null || value === undefined) return '';
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return '';
  const now = options.now !== undefined ? toDate(options.now) : new Date();
  if (Number.isNaN(now.getTime())) return '';
  const short = options.short === true;
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return short ? 'now' : 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return short ? `${minutes}m` : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return short ? `${hours}h` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return short ? `${days}d` : `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return short ? `${months}mo` : `${months}mo ago`;
  const years = Math.floor(months / 12);
  return short ? `${years}y` : `${years}y ago`;
}

export interface FormatBytesOptions {
  wholeKilobytes?: boolean;
}

const BYTE_UNITS = ['KB', 'MB', 'GB', 'TB'] as const;

export function formatBytes(bytes: number, options: FormatBytesOptions = {}): string {
  const unit = 1024;
  if (bytes < unit) return `${bytes} B`;
  const wholeKilobytes = options.wholeKilobytes === true;
  const fixed = (value: number, index: number): string => value.toFixed(index === 0 && wholeKilobytes ? 0 : 1);
  let scaled = bytes / unit;
  let index = 0;
  while (index < BYTE_UNITS.length - 1 && Number(fixed(scaled, index)) >= unit) {
    scaled /= unit;
    index += 1;
  }
  return `${fixed(scaled, index)} ${BYTE_UNITS[index]}`;
}

export function truncate(text: string, maxLength: number, ellipsis = '…'): string {
  if (maxLength <= 0) return '';
  if (text.length <= maxLength) return text;
  if (ellipsis.length >= maxLength) return ellipsis.slice(0, maxLength);
  return `${text.slice(0, maxLength - ellipsis.length)}${ellipsis}`;
}

export interface DebouncedFunction<Args extends unknown[]> {
  (...args: Args): void;
  cancel: () => void;
  flush: () => void;
}

export function debounce<Args extends unknown[]>(
  callback: (this: unknown, ...args: Args) => void,
  waitMs: number,
): DebouncedFunction<Args> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: Args | null = null;
  let lastThis: unknown;

  const invoke = (): void => {
    timer = null;
    if (!lastArgs) return;
    const args = lastArgs;
    const context = lastThis;
    lastArgs = null;
    lastThis = undefined;
    callback.apply(context, args);
  };

  const debounced = function (this: unknown, ...args: Args): void {
    lastArgs = args;
    lastThis = this;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(invoke, Math.max(0, waitMs));
  } as DebouncedFunction<Args>;

  debounced.cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    lastArgs = null;
    lastThis = undefined;
  };

  debounced.flush = () => {
    if (timer === null) return;
    clearTimeout(timer);
    invoke();
  };

  return debounced;
}
