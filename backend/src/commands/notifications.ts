import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  NOTIFICATION_COLLECTION,
  NOTIFICATION_COMMANDS,
  NOTIFICATION_EVENTS,
  isToastTone,
  type NotificationCategory,
  type NotificationDismissResult,
  type NotificationListResult,
  type NotificationMarkReadResult,
  type NotificationPushResult,
  type NotificationRecord,
  type ToastTone,
} from '../../../shared/src/domain/notifications';
import type { CommandRegistry } from '../registry';

export interface NotificationCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function readAll(db: DatabaseSync): NotificationRecord[] {
  const rows = db
    .prepare('SELECT data FROM records WHERE collection = ? ORDER BY updated_at DESC')
    .all(NOTIFICATION_COLLECTION) as Array<{ data: string }>;
  const records: NotificationRecord[] = [];
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.data) as NotificationRecord;
      if (parsed && typeof parsed.id === 'string' && typeof parsed.title === 'string') records.push(parsed);
    } catch {
      continue;
    }
  }
  records.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return records;
}

function writeRecord(db: DatabaseSync, record: NotificationRecord): void {
  db.prepare(
    'INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
  ).run(NOTIFICATION_COLLECTION, record.id, JSON.stringify(record), new Date().toISOString());
}

function countUnread(records: NotificationRecord[]): number {
  return records.filter((record) => !record.read && !record.dismissed).length;
}

function seedNotifications(db: DatabaseSync): void {
  const existing = db
    .prepare('SELECT COUNT(*) AS total FROM records WHERE collection = ?')
    .get(NOTIFICATION_COLLECTION) as { total: number } | undefined;
  if (existing && existing.total > 0) return;
  const now = Date.now();
  const seeds: NotificationRecord[] = [
    {
      id: 'notification-seed-session',
      title: 'Session needs your input',
      description: 'The Copilot agent is waiting for a response to continue.',
      type: 'attention',
      category: 'session',
      source: 'sessions',
      read: false,
      dismissed: false,
      createdAt: new Date(now - 60_000).toISOString(),
    },
    {
      id: 'notification-seed-pull-request',
      title: 'Review requested',
      description: 'A pull request is waiting for your review.',
      type: 'default',
      category: 'pull_request',
      source: 'pullRequests',
      actionLabel: 'View pull request',
      actionTarget: '/pulls',
      read: false,
      dismissed: false,
      createdAt: new Date(now - 5 * 60_000).toISOString(),
    },
    {
      id: 'notification-seed-workflow',
      title: 'Workflow run completed',
      description: 'The latest workflow run finished successfully.',
      type: 'success',
      category: 'workflow',
      source: 'workflows',
      read: true,
      dismissed: false,
      createdAt: new Date(now - 30 * 60_000).toISOString(),
      readAt: new Date(now - 25 * 60_000).toISOString(),
    },
  ];
  for (const record of seeds) writeRecord(db, record);
}

function requireTitle(params: Record<string, unknown>): string {
  const title = params.title;
  if (typeof title !== 'string' || title.trim().length === 0) {
    throw commandError('title must be a non-empty string', 'invalid_params');
  }
  return title.trim();
}

function optionalString(params: Record<string, unknown>, field: string): string | undefined {
  const value = params[field];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw commandError(`${field} must be a string`, 'invalid_params');
  return value;
}

function optionalTone(params: Record<string, unknown>): ToastTone {
  const value = params.type;
  if (value === undefined) return 'default';
  if (!isToastTone(value)) throw commandError('type must be one of default, success, error, attention, loading', 'invalid_params');
  return value;
}

function optionalCategory(params: Record<string, unknown>): NotificationCategory {
  const value = params.category;
  const allowed: NotificationCategory[] = ['system', 'session', 'pull_request', 'issue', 'workflow', 'update', 'mention'];
  if (value === undefined) return 'system';
  if (typeof value !== 'string' || !allowed.includes(value as NotificationCategory)) {
    throw commandError(`category must be one of ${allowed.join(', ')}`, 'invalid_params');
  }
  return value as NotificationCategory;
}

function optionalLimit(params: Record<string, unknown>): number {
  const value = params.limit;
  if (value === undefined || value === null) return 50;
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw commandError('limit must be a positive integer', 'invalid_params');
  }
  return Math.min(value, 500);
}

export function registerCommands(registry: CommandRegistry, deps: NotificationCommandDeps): void {
  const { db, broadcast } = deps;
  seedNotifications(db);

  registry.register(NOTIFICATION_COMMANDS.list, (params): NotificationListResult => {
    const includeDismissed = params.includeDismissed === true;
    const limit = optionalLimit(params);
    const all = readAll(db);
    const visible = includeDismissed ? all : all.filter((record) => !record.dismissed);
    return {
      notifications: visible.slice(0, limit),
      unreadCount: countUnread(all),
    };
  });

  registry.register(NOTIFICATION_COMMANDS.push, (params): NotificationPushResult => {
    const record: NotificationRecord = {
      id: typeof params.id === 'string' && params.id.length > 0 ? params.id : `notification-${randomUUID()}`,
      title: requireTitle(params),
      description: optionalString(params, 'description'),
      type: optionalTone(params),
      category: optionalCategory(params),
      source: optionalString(params, 'source'),
      actionLabel: optionalString(params, 'actionLabel'),
      actionTarget: optionalString(params, 'actionTarget'),
      read: false,
      dismissed: false,
      createdAt: new Date().toISOString(),
    };
    writeRecord(db, record);
    const unreadCount = countUnread(readAll(db));
    broadcast({ type: NOTIFICATION_EVENTS.pushed, notification: record, unreadCount });
    return { notification: record, unreadCount };
  });

  registry.register(NOTIFICATION_COMMANDS.markRead, (params): NotificationMarkReadResult => {
    const all = readAll(db);
    const requestedIds = Array.isArray(params.ids)
      ? params.ids.filter((id): id is string => typeof id === 'string')
      : [];
    const markAll = params.all === true;
    if (!markAll && requestedIds.length === 0) {
      throw commandError('ids or all is required', 'invalid_params');
    }
    const targets = markAll ? all : all.filter((record) => requestedIds.includes(record.id));
    const markedIds: string[] = [];
    const now = new Date().toISOString();
    for (const record of targets) {
      if (record.read) continue;
      const updated: NotificationRecord = { ...record, read: true, readAt: now };
      writeRecord(db, updated);
      markedIds.push(record.id);
    }
    const unreadCount = countUnread(readAll(db));
    broadcast({ type: NOTIFICATION_EVENTS.markedRead, ids: markedIds, unreadCount });
    return { markedIds, unreadCount };
  });

  registry.register(NOTIFICATION_COMMANDS.dismiss, (params): NotificationDismissResult => {
    const id = params.id;
    if (typeof id !== 'string' || id.length === 0) throw commandError('id must be a non-empty string', 'invalid_params');
    const record = readAll(db).find((entry) => entry.id === id);
    if (!record) throw commandError(`Unknown notification: ${id}`, 'not_found');
    const updated: NotificationRecord = {
      ...record,
      dismissed: true,
      read: true,
      readAt: record.readAt ?? new Date().toISOString(),
    };
    writeRecord(db, updated);
    const unreadCount = countUnread(readAll(db));
    broadcast({ type: NOTIFICATION_EVENTS.dismissed, id, unreadCount });
    return { dismissedId: id, unreadCount };
  });
}
