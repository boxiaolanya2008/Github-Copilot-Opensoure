import type { ConversationTokenUsage } from './types';

const timeFormatter = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

const STARTED_DATE_OPTIONS: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };
const STARTED_TIME_OPTIONS: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', hour12: true };
const startedDateFormatter = new Intl.DateTimeFormat('en-US', { ...STARTED_DATE_OPTIONS, timeZone: 'UTC' });
const startedTimeFormatter = new Intl.DateTimeFormat('en-US', { ...STARTED_TIME_OPTIONS, timeZone: 'UTC' });

const shortDateFormatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const shortDateYearFormatter = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

function toMillis(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatTimestamp(createdAt: string | undefined): string {
  const ms = toMillis(createdAt);
  if (ms === null) return '';
  return timeFormatter.format(new Date(ms));
}

// Port of the original bundle's time-ago-format `t` (Ng): `Dec 31, 2026 · 3:11 AM` in local time.
export function formatStartedTimestamp(value: string | number | null | undefined): string {
  const ms = toMillis(value);
  if (ms === null) return '';
  const date = new Date(ms);
  const utc = new Date(0);
  utc.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  utc.setUTCHours(date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
  if (Number.isNaN(utc.getTime())) {
    const fallbackDate = date.toLocaleDateString('en-US', STARTED_DATE_OPTIONS);
    const fallbackTime = date.toLocaleTimeString('en-US', STARTED_TIME_OPTIONS);
    return `${fallbackDate} · ${fallbackTime}`;
  }
  return `${startedDateFormatter.format(utc)} · ${startedTimeFormatter.format(utc)}`;
}

export function formatFullTimestamp(createdAt: string | undefined): string {
  return formatStartedTimestamp(createdAt);
}

export function formatThoughtDuration(
  startedAt: string | undefined,
  completedAt: string | undefined,
): string {
  const start = toMillis(startedAt);
  const end = toMillis(completedAt);
  const seconds = start === null || end === null || end <= start ? 1 : Math.max(1, Math.floor((end - start) / 1000));
  return `Thought for ${seconds}s`;
}

export function formatDurationMs(durationMs: number | undefined): string | null {
  if (durationMs === undefined || !Number.isFinite(durationMs) || durationMs <= 0) return null;
  return `Thought for ${Math.max(1, Math.floor(durationMs / 1000))}s`;
}

export function formatDuration(durationMs: number | null | undefined): string | null {
  if (durationMs === null || durationMs === undefined || !Number.isFinite(durationMs) || durationMs < 0) return null;
  if (durationMs < 1000) return `${Math.round(durationMs)}ms`;
  const totalSeconds = durationMs / 1000;
  if (totalSeconds < 60) {
    const seconds = totalSeconds >= 10 ? Math.round(totalSeconds) : Math.round(totalSeconds * 10) / 10;
    return `${seconds}s`;
  }
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) {
    const seconds = Math.floor(totalSeconds % 60);
    return seconds > 0 ? `${totalMinutes}m ${seconds}s` : `${totalMinutes}m`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

export function formatRelativeTime(value: string | number | null | undefined, now: number = Date.now()): string {
  const ms = toMillis(value);
  if (ms === null) return '';
  const diff = Math.max(0, now - ms);
  const seconds = Math.floor(diff / 1000);
  if (seconds < 45) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${Math.max(1, minutes)}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days}d ago`;
  const date = new Date(ms);
  const current = new Date(now);
  return date.getFullYear() === current.getFullYear()
    ? shortDateFormatter.format(date)
    : shortDateYearFormatter.format(date);
}

export function formatTokenCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '0';
  const count = Math.max(0, value);
  if (count >= 1_000_000) {
    const millions = count / 1_000_000;
    return `${millions >= 10 ? Math.round(millions) : Math.round(millions * 10) / 10}m`;
  }
  if (count >= 1000) {
    const thousands = count / 1000;
    return `${thousands >= 10 ? Math.round(thousands) : Math.round(thousands * 10) / 10}k`;
  }
  return `${Math.round(count)}`;
}

export function formatUsage(usage: ConversationTokenUsage | null | undefined): string | null {
  if (!usage) return null;
  if (typeof usage.totalTokens === 'number' && usage.totalTokens > 0) {
    return `${formatTokenCount(usage.totalTokens)} tokens`;
  }
  const input = usage.inputTokens;
  const output = usage.outputTokens;
  if (typeof input === 'number' && typeof output === 'number') {
    return `${formatTokenCount(input)} in · ${formatTokenCount(output)} out`;
  }
  if (typeof input === 'number') return `${formatTokenCount(input)} in`;
  if (typeof output === 'number') return `${formatTokenCount(output)} out`;
  return null;
}

export const formatTokenUsage = formatUsage;

export function formatFileSize(bytes: number | null | undefined): string | null {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return null;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
  let size = bytes;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  if (unitIndex === 0) return `${Math.round(size)} ${units[unitIndex]}`;
  const rounded = size >= 10 ? Math.round(size) : Math.round(size * 10) / 10;
  return `${rounded} ${units[unitIndex]}`;
}

export function truncateCommand(command: string, maxLength = 60): string {
  const firstLine = command.split('\n')[0]?.trim() ?? '';
  return firstLine.length <= maxLength ? firstLine : `${firstLine.slice(0, maxLength)}…`;
}

export function truncateText(text: string, maxLength = 60): string {
  const trimmed = text.trim();
  return trimmed.length <= maxLength ? trimmed : `${trimmed.slice(0, maxLength)}…`;
}

export function capitalizeFirst(value: string): string {
  return value.length > 0 ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

export function formatToolName(toolName: string): string {
  const spaced = toolName.replace(/[_-]+/g, ' ').trim();
  return spaced.length > 0 ? capitalizeFirst(spaced) : '';
}

export function formatModelName(value: unknown): string | null {
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const candidates = [record.displayName, record.name, record.id, record.modelId];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim().length > 0) return candidate.trim();
    }
  }
  return null;
}
