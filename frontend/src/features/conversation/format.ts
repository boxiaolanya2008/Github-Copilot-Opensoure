const timeFormatter = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

const fullFormatter = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
});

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

export function formatFullTimestamp(createdAt: string | undefined): string {
  const ms = toMillis(createdAt);
  if (ms === null) return '';
  return fullFormatter.format(new Date(ms));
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

export function truncateCommand(command: string, maxLength = 60): string {
  const firstLine = command.split('\n')[0]?.trim() ?? '';
  return firstLine.length <= maxLength ? firstLine : `${firstLine.slice(0, maxLength)}…`;
}

export function capitalizeFirst(value: string): string {
  return value.length > 0 ? value.charAt(0).toUpperCase() + value.slice(1) : value;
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
