import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  RpcError,
  NOTIFICATION_EVENT_CREATED,
  NOTIFICATION_KINDS,
  NOTIFICATION_RPC,
  type AppNotification,
  type NotificationDismissResult,
  type NotificationKind,
  type NotificationListParams,
  type NotificationListResult,
  type NotificationMarkAllReadResult,
  type NotificationTargetParams,
  type PushNotificationParams,
} from '@copilot-rebuild/shared';
import type { CommandRegistry } from '../registry';

export interface NotificationCommandDeps {
  db: DatabaseSync;
}

interface NotificationRow {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  read: number;
  created_at: string;
}

const DEMO_NOTIFICATIONS: Array<{ kind: NotificationKind; title: string; body: string; read: boolean; minutesAgo: number }> = [
  {
    kind: 'review_requested',
    title: 'Review requested on octocat/copilot-desktop#42',
    body: '@mona requested your review on "Improve notification center".',
    read: false,
    minutesAgo: 12,
  },
  {
    kind: 'mention',
    title: 'You were mentioned in octocat/copilot-desktop#18',
    body: '@hubot mentioned you: "Can you check the toast queue behaviour?"',
    read: false,
    minutesAgo: 95,
  },
  {
    kind: 'system',
    title: 'Welcome to Copilot Desktop',
    body: 'Notifications about sessions and pull requests appear here.',
    read: true,
    minutesAgo: 1440,
  },
];

const KIND_SET = new Set<string>(NOTIFICATION_KINDS);

function normalizeKind(kind: unknown): NotificationKind {
  if (typeof kind === 'string' && KIND_SET.has(kind)) return kind as NotificationKind;
  if (kind === undefined || kind === null || kind === '') return 'info';
  throw new RpcError('BAD_REQUEST', `Unsupported notification kind: ${String(kind)}`);
}

function toNotification(row: NotificationRow): AppNotification {
  return {
    id: row.id,
    kind: KIND_SET.has(row.kind) ? (row.kind as NotificationKind) : 'info',
    title: row.title,
    body: row.body ?? '',
    read: row.read === 1,
    createdAt: row.created_at,
  };
}

function requireId(params: unknown): string {
  const id = (params as Partial<NotificationTargetParams> | null | undefined)?.id;
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new RpcError('BAD_REQUEST', 'Notification id is required');
  }
  return id;
}

function countUnread(db: DatabaseSync): number {
  const row = db.prepare('SELECT COUNT(*) AS count FROM notifications WHERE read = 0').get() as { count: number } | undefined;
  return Number(row?.count ?? 0);
}

function seedNotifications(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) AS count FROM notifications').get() as { count: number } | undefined;
  if (Number(row?.count ?? 0) > 0) return;
  const insert = db.prepare(
    'INSERT INTO notifications (id, kind, title, body, read, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const now = Date.now();
  for (const entry of DEMO_NOTIFICATIONS) {
    insert.run(
      randomUUID(),
      entry.kind,
      entry.title,
      entry.body,
      entry.read ? 1 : 0,
      new Date(now - entry.minutesAgo * 60_000).toISOString(),
    );
  }
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as NotificationCommandDeps;
  seedNotifications(db);

  registry.register<NotificationListParams | undefined, NotificationListResult>(NOTIFICATION_RPC.list, (params) => {
    const unreadOnly = params?.unreadOnly === true;
    const statement = unreadOnly
      ? db.prepare('SELECT * FROM notifications WHERE read = 0 ORDER BY created_at DESC, rowid DESC')
      : db.prepare('SELECT * FROM notifications ORDER BY created_at DESC, rowid DESC');
    const rows = statement.all() as unknown as NotificationRow[];
    return { items: rows.map(toNotification), unreadCount: countUnread(db) };
  });

  registry.register<PushNotificationParams, AppNotification>(NOTIFICATION_RPC.push, (params, ctx) => {
    const title = typeof params?.title === 'string' ? params.title.trim() : '';
    if (!title) throw new RpcError('BAD_REQUEST', 'Notification title is required');
    const body = typeof params?.body === 'string' ? params.body : '';
    const kind = normalizeKind(params?.kind);
    const notification: AppNotification = {
      id: randomUUID(),
      kind,
      title,
      body,
      read: false,
      createdAt: new Date().toISOString(),
    };
    db.prepare(
      'INSERT INTO notifications (id, kind, title, body, read, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(notification.id, notification.kind, notification.title, notification.body, 0, notification.createdAt);
    ctx.broadcast(NOTIFICATION_EVENT_CREATED, notification);
    return notification;
  });

  registry.register<NotificationTargetParams, AppNotification>(NOTIFICATION_RPC.markRead, (params) => {
    const id = requireId(params);
    const row = db.prepare('SELECT * FROM notifications WHERE id = ?').get(id) as unknown as NotificationRow | undefined;
    if (!row) throw new RpcError('NOT_FOUND', `Notification not found: ${id}`);
    if (row.read !== 1) {
      db.prepare('UPDATE notifications SET read = 1 WHERE id = ?').run(id);
    }
    return toNotification({ ...row, read: 1 });
  });

  registry.register<undefined, NotificationMarkAllReadResult>(NOTIFICATION_RPC.markAllRead, () => {
    const result = db.prepare('UPDATE notifications SET read = 1 WHERE read = 0').run();
    return { updated: Number(result.changes), unreadCount: countUnread(db) };
  });

  registry.register<NotificationTargetParams, NotificationDismissResult>(NOTIFICATION_RPC.dismiss, (params) => {
    const id = requireId(params);
    const result = db.prepare('DELETE FROM notifications WHERE id = ?').run(id);
    if (Number(result.changes) === 0) {
      throw new RpcError('NOT_FOUND', `Notification not found: ${id}`);
    }
    return { dismissed: true, unreadCount: countUnread(db) };
  });
}
