export const NOTIFICATION_COMMANDS = {
  list: 'notifications_list',
  markRead: 'notifications_mark_read',
  markAllRead: 'notifications_mark_all_read',
  dismiss: 'notifications_dismiss',
} as const;

export const NOTIFICATION_EVENTS = {
  markedRead: 'notifications_marked_read',
  dismissed: 'notification_dismissed',
} as const;

export const NOTIFICATION_SOURCE_GITHUB = 'github';

export const NOTIFICATION_SIGN_IN_REQUIRED_MESSAGE = 'Connect your GitHub account to see notifications.';

export type ToastTone = 'default' | 'success' | 'error' | 'attention' | 'loading';

export type NotificationCategory =
  | 'system'
  | 'session'
  | 'pull_request'
  | 'issue'
  | 'workflow'
  | 'update'
  | 'mention';

export const TOAST_TONES: readonly ToastTone[] = ['default', 'success', 'error', 'attention', 'loading'];

export const TOAST_DEFAULT_TIMEOUT_MS = 5000;
export const TOAST_LOADING_TIMEOUT_MS = 5000;
export const TOAST_ERROR_TIMEOUT_MS = 8000;

export const TOAST_DEFAULT_LIMIT = 3;
export const TOAST_DEFAULT_DESCRIPTION_LINE_CLAMP = 2;
export const TOAST_ERROR_DESCRIPTION_LINE_CLAMP = 4;

export const TOAST_ANNOUNCE_PREFIX: Record<ToastTone, string> = {
  error: 'Error: ',
  success: 'Success: ',
  attention: 'Warning: ',
  default: '',
  loading: '',
};

export const TOAST_ANNOUNCE_ASSERTIVE: Record<ToastTone, boolean> = {
  error: true,
  success: false,
  attention: false,
  default: false,
  loading: false,
};

export const ALL_NOTIFICATIONS_CLEARED_TEXT = 'All notifications cleared.';

export const SCREEN_READER_NOTICE_POLITE_ID = 'js-global-screen-reader-notice';
export const SCREEN_READER_NOTICE_ASSERTIVE_ID = 'js-global-screen-reader-notice-assertive';
export const SCREEN_READER_COPIED_TEXT = 'Copied to clipboard';
export const SCREEN_READER_ERROR_PREFIX = 'Error: ';

export const ANNOUNCE_DELAY_PER_WORD_MS = 300;
export const ANNOUNCE_MIN_DURATION_MS = 1200;
export const ANNOUNCE_MAX_DURATION_MS = 8000;

export const NOTIFICATION_SOUND_KEYS = {
  enabled: 'notifications.sound.enabled',
  volume: 'notifications.sound.volume',
  selected: 'notifications.sound.selected',
  needsInput: 'notifications.sound.needsInput',
} as const;

export const NOTIFICATION_SOUND_NONE = 'none';

export type NotificationSoundKind = 'system' | 'custom' | 'builtin';

export interface NotificationSoundSource {
  type: NotificationSoundKind;
  value: string;
}

export interface NotificationSoundPreferences {
  enabled: boolean;
  volume: number;
  selectedSound: string;
  needsInputSound: string;
}

export const DEFAULT_NOTIFICATION_SOUND_PREFERENCES: NotificationSoundPreferences = {
  enabled: false,
  volume: 1,
  selectedSound: NOTIFICATION_SOUND_NONE,
  needsInputSound: NOTIFICATION_SOUND_NONE,
};

export function parseNotificationSound(value: string): NotificationSoundSource {
  if (value.startsWith('system:')) return { type: 'system', value: value.slice(7) };
  if (value.startsWith('custom:')) return { type: 'custom', value: value.slice(7) };
  if (value.startsWith('builtin:')) return { type: 'builtin', value: value.slice(8) || 'stop' };
  return { type: 'builtin', value: 'stop' };
}

export function shouldKeepNotificationAudioAlive(preferences: NotificationSoundPreferences): boolean {
  if (preferences.enabled === false) return false;
  return preferences.selectedSound !== NOTIFICATION_SOUND_NONE || preferences.needsInputSound !== NOTIFICATION_SOUND_NONE;
}

export function clampNotificationVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 0;
  return Math.max(0, Math.min(1, volume));
}

export type NotificationSubjectKind =
  | 'pull_request'
  | 'issue'
  | 'discussion'
  | 'release'
  | 'commit'
  | 'workflow'
  | 'security'
  | 'repository'
  | 'other';

export interface NotificationRecord {
  id: string;
  threadId: string;
  title: string;
  description?: string;
  type: ToastTone;
  category: NotificationCategory;
  source: string;
  repository?: string;
  reason?: string;
  subjectKind?: NotificationSubjectKind;
  actionLabel?: string;
  actionTarget?: string;
  read: boolean;
  dismissed: boolean;
  createdAt: string;
  updatedAt?: string;
  readAt?: string;
}

export interface NotificationListParams {
  includeDismissed?: boolean;
  limit?: number;
  unreadOnly?: boolean;
}

export interface NotificationListResult {
  notifications: NotificationRecord[];
  unreadCount: number;
  signedIn: boolean;
  error?: string;
}

export interface NotificationMarkReadParams {
  ids?: string[];
  all?: boolean;
}

export interface NotificationMarkReadResult {
  markedIds: string[];
  unreadCount: number;
  signedIn: boolean;
  error?: string;
}

export interface NotificationDismissParams {
  id: string;
}

export interface NotificationDismissResult {
  dismissedId: string;
  unreadCount: number;
  signedIn: boolean;
  error?: string;
}

export interface NotificationsMarkedReadEvent {
  type: typeof NOTIFICATION_EVENTS.markedRead;
  ids: string[];
  unreadCount: number;
}

export interface NotificationDismissedEvent {
  type: typeof NOTIFICATION_EVENTS.dismissed;
  id: string;
  unreadCount: number;
}

export interface ToastStatusRow {
  label: string;
  value: string;
  tone?: 'success' | 'danger' | 'muted' | 'default';
}

export interface ToastActionDefinition {
  label: string;
  icon?: string;
  voiceName?: string;
  ariaLabel?: string;
  danger?: boolean;
  keepOpenOnAction?: boolean;
}

export function isToastTone(value: unknown): value is ToastTone {
  return typeof value === 'string' && (TOAST_TONES as readonly string[]).includes(value);
}

export function resolveToastAnnouncement(input: {
  type?: ToastTone;
  title: string;
  description?: string;
  announce?: boolean;
  announceAssertive?: boolean;
}): { text: string; assertive: boolean } | null {
  if (input.announce === false) return null;
  const tone = input.type ?? 'default';
  const prefix = TOAST_ANNOUNCE_PREFIX[tone] ?? '';
  const text = `${prefix}${input.title}${input.description ? `. ${input.description}` : ''}`.trim();
  if (!text) return null;
  return { text, assertive: input.announceAssertive ?? TOAST_ANNOUNCE_ASSERTIVE[tone] ?? false };
}

export function resolveToastTimeout(type: ToastTone | undefined, explicitTimeout?: number): number {
  if (type === 'loading') return explicitTimeout ?? TOAST_LOADING_TIMEOUT_MS;
  if (explicitTimeout !== undefined) return explicitTimeout;
  return type === 'error' ? TOAST_ERROR_TIMEOUT_MS : TOAST_DEFAULT_TIMEOUT_MS;
}
