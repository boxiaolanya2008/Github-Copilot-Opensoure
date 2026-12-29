export type NotificationKind =
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'mention'
  | 'assignment'
  | 'review_requested'
  | 'comment'
  | 'system';

export const NOTIFICATION_KINDS: readonly NotificationKind[] = [
  'info',
  'success',
  'warning',
  'error',
  'mention',
  'assignment',
  'review_requested',
  'comment',
  'system',
];

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface NotificationListParams {
  unreadOnly?: boolean;
}

export interface NotificationListResult {
  items: AppNotification[];
  unreadCount: number;
}

export interface PushNotificationParams {
  kind?: NotificationKind;
  title: string;
  body?: string;
}

export interface NotificationTargetParams {
  id: string;
}

export interface NotificationMarkAllReadResult {
  updated: number;
  unreadCount: number;
}

export interface NotificationDismissResult {
  dismissed: boolean;
  unreadCount: number;
}

export const NOTIFICATION_EVENT_CREATED = 'notifications.created';

export const NOTIFICATION_RPC = {
  list: 'notifications.list',
  push: 'notifications.push',
  markRead: 'notifications.markRead',
  markAllRead: 'notifications.markAllRead',
  dismiss: 'notifications.dismiss',
} as const;

export type ToastTone = 'info' | 'success' | 'warning' | 'error' | 'loading';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  id?: string;
  tone?: ToastTone;
  title: string;
  description?: string;
  timeout?: number;
  action?: ToastAction;
  onClose?: () => void;
  announce?: boolean;
}

export interface ToastItem {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
  timeout: number;
  createdAt: number;
  action?: ToastAction;
  onClose?: () => void;
  announce: boolean;
}

export interface ToastUpdateOptions {
  tone?: ToastTone;
  title?: string;
  description?: string;
  timeout?: number;
  action?: ToastAction;
}

export interface ToastPromiseMessages<T> {
  loading: string;
  success: string | ((value: T) => string);
  error: string | ((error: unknown) => string);
}

export type NotificationSoundSource = 'builtin' | 'system' | 'custom';

export interface ParsedNotificationSound {
  type: NotificationSoundSource;
  value: string;
}

export interface NotificationSoundPreferences {
  enabled: boolean;
  volume: number;
  selectedSound: string;
  needsInputSound: string;
}

export const NOTIFICATION_SOUND_KEYS = {
  enabled: 'notifications.sound.enabled',
  volume: 'notifications.sound.volume',
  selected: 'notifications.sound.selected',
  needsInput: 'notifications.sound.needsInput',
} as const;

export function parseNotificationSoundId(soundId: string): ParsedNotificationSound {
  if (soundId.startsWith('system:')) return { type: 'system', value: soundId.slice(7) };
  if (soundId.startsWith('custom:')) return { type: 'custom', value: soundId.slice(7) };
  if (soundId.startsWith('builtin:')) return { type: 'builtin', value: soundId.slice(8) || 'stop' };
  return { type: 'builtin', value: 'stop' };
}

export function shouldPlayNotificationSound(preferences: NotificationSoundPreferences): boolean {
  if (!preferences.enabled) return false;
  return preferences.selectedSound !== 'none' || preferences.needsInputSound !== 'none';
}

export function clampNotificationVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 0;
  return Math.max(0, Math.min(1, volume));
}
