import {
  NOTIFICATION_EVENT_CREATED,
  NOTIFICATION_RPC,
  clampNotificationVolume,
  type AppNotification,
  type NotificationDismissResult,
  type NotificationListParams,
  type NotificationListResult,
  type NotificationMarkAllReadResult,
  type NotificationSoundPreferences,
  type PushNotificationParams,
  type ToastItem,
  type ToastOptions,
  type ToastPromiseMessages,
  type ToastTone,
  type ToastUpdateOptions,
} from '@shared/domain/notifications';
import { createStore, useStore } from '../lib/store';
import {
  getTransportStatus,
  invoke,
  rpcErrorMessage,
  subscribe,
  subscribeTransportStatus,
} from '../lib/transport';
import { uid } from '../lib/utils';
import { announce } from '../components/feedback/announcer';

export interface NotificationState {
  toasts: ToastItem[];
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  sound: NotificationSoundPreferences;
}

export type ToastShortcutOptions = Omit<ToastOptions, 'title' | 'tone'>;

export interface ToastApi {
  (options: ToastOptions): string;
  success(title: string, options?: ToastShortcutOptions): string;
  error(title: string, options?: ToastShortcutOptions): string;
  info(title: string, options?: ToastShortcutOptions): string;
  warning(title: string, options?: ToastShortcutOptions): string;
  loading(title: string, options?: ToastShortcutOptions): string;
  promise<T>(promise: Promise<T>, messages: ToastPromiseMessages<T>): Promise<T>;
  update(id: string, updates: ToastUpdateOptions): void;
  dismiss(id?: string): void;
  clear(): void;
}

export const TOAST_DEFAULT_TIMEOUT_MS = 5000;
export const TOAST_ERROR_TIMEOUT_MS = 8000;
export const TOAST_LOADING_TIMEOUT_MS = 5000;

const SOUND_STORAGE_KEY = 'copilot-rebuild.notificationSound';

export const DEFAULT_SOUND_PREFERENCES: NotificationSoundPreferences = {
  enabled: true,
  volume: 0.7,
  selectedSound: 'builtin:stop',
  needsInputSound: 'builtin:stop',
};

function loadSoundPreferences(): NotificationSoundPreferences {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_SOUND_PREFERENCES };
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SOUND_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<NotificationSoundPreferences>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_SOUND_PREFERENCES.enabled,
      volume:
        typeof parsed.volume === 'number'
          ? clampNotificationVolume(parsed.volume)
          : DEFAULT_SOUND_PREFERENCES.volume,
      selectedSound:
        typeof parsed.selectedSound === 'string' ? parsed.selectedSound : DEFAULT_SOUND_PREFERENCES.selectedSound,
      needsInputSound:
        typeof parsed.needsInputSound === 'string' ? parsed.needsInputSound : DEFAULT_SOUND_PREFERENCES.needsInputSound,
    };
  } catch {
    return { ...DEFAULT_SOUND_PREFERENCES };
  }
}

const initialState: NotificationState = {
  toasts: [],
  notifications: [],
  unreadCount: 0,
  loading: false,
  error: null,
  sound: loadSoundPreferences(),
};

export const notificationStore = createStore<NotificationState>(initialState);

export function useNotificationStore<U>(selector: (state: NotificationState) => U): U {
  return useStore(notificationStore, selector);
}

const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearToastTimer(id: string): void {
  const timer = toastTimers.get(id);
  if (timer !== undefined) {
    clearTimeout(timer);
    toastTimers.delete(id);
  }
}

function scheduleToastDismiss(id: string, timeout: number): void {
  clearToastTimer(id);
  if (!Number.isFinite(timeout) || timeout <= 0) return;
  const timer = setTimeout(() => {
    toastTimers.delete(id);
    dismissToast(id);
  }, timeout);
  toastTimers.set(id, timer);
}

function resolveToastTimeout(tone: ToastTone, timeout: number | undefined): number {
  if (timeout !== undefined) return Number.isFinite(timeout) ? Math.max(0, timeout) : 0;
  if (tone === 'error') return TOAST_ERROR_TIMEOUT_MS;
  if (tone === 'loading') return TOAST_LOADING_TIMEOUT_MS;
  return TOAST_DEFAULT_TIMEOUT_MS;
}

function announceToast(toast: ToastItem): void {
  const prefix =
    toast.tone === 'error'
      ? 'Error: '
      : toast.tone === 'success'
        ? 'Success: '
        : toast.tone === 'warning'
          ? 'Warning: '
          : '';
  const text = `${prefix}${toast.title}${toast.description ? `. ${toast.description}` : ''}`;
  announce(text, { assertive: toast.tone === 'error' });
}

export function addToast(options: ToastOptions): string {
  const tone = options.tone ?? 'info';
  const description = options.description;
  const currentToasts = notificationStore.getState().toasts;
  if (!options.id) {
    const duplicate = currentToasts.find(
      (toast) => toast.tone === tone && toast.title === options.title && (toast.description ?? '') === (description ?? ''),
    );
    if (duplicate) return duplicate.id;
  }
  const id = options.id ?? uid('toast');
  const timeout = resolveToastTimeout(tone, options.timeout);
  const item: ToastItem = {
    id,
    tone,
    title: options.title,
    description,
    timeout,
    createdAt: Date.now(),
    action: options.action,
    onClose: options.onClose,
    announce: options.announce !== false,
  };
  notificationStore.setState((state) => ({
    toasts: [...state.toasts.filter((toast) => toast.id !== id), item],
  }));
  scheduleToastDismiss(id, timeout);
  if (item.announce) announceToast(item);
  return id;
}

export function updateToast(id: string, updates: ToastUpdateOptions): void {
  const existing = notificationStore.getState().toasts.find((toast) => toast.id === id);
  if (!existing) return;
  const next: ToastItem = { ...existing, ...updates };
  notificationStore.setState((state) => ({
    toasts: state.toasts.map((toast) => (toast.id === id ? next : toast)),
  }));
  if (updates.timeout !== undefined) scheduleToastDismiss(id, next.timeout);
}

export function dismissToast(id?: string): void {
  if (id === undefined) {
    for (const item of [...notificationStore.getState().toasts]) dismissToast(item.id);
    return;
  }
  const item = notificationStore.getState().toasts.find((toast) => toast.id === id);
  if (!item) return;
  clearToastTimer(id);
  notificationStore.setState((state) => ({
    toasts: state.toasts.filter((toast) => toast.id !== id),
  }));
  item.onClose?.();
}

function promiseToast<T>(promise: Promise<T>, messages: ToastPromiseMessages<T>): Promise<T> {
  const id = addToast({ tone: 'loading', title: messages.loading, timeout: 0, announce: false });
  return promise.then(
    (value) => {
      const title = typeof messages.success === 'function' ? messages.success(value) : messages.success;
      updateToast(id, { tone: 'success', title, timeout: TOAST_DEFAULT_TIMEOUT_MS });
      return value;
    },
    (error: unknown) => {
      const title = typeof messages.error === 'function' ? messages.error(error) : messages.error;
      updateToast(id, { tone: 'error', title, timeout: TOAST_ERROR_TIMEOUT_MS });
      return Promise.reject(error);
    },
  );
}

function toastEntry(options: ToastOptions): string {
  return addToast(options);
}

export const toast: ToastApi = Object.assign(toastEntry, {
  success: (title: string, options?: ToastShortcutOptions) => addToast({ ...options, title, tone: 'success' }),
  error: (title: string, options?: ToastShortcutOptions) => addToast({ ...options, title, tone: 'error' }),
  info: (title: string, options?: ToastShortcutOptions) => addToast({ ...options, title, tone: 'info' }),
  warning: (title: string, options?: ToastShortcutOptions) => addToast({ ...options, title, tone: 'warning' }),
  loading: (title: string, options?: ToastShortcutOptions) => addToast({ ...options, title, tone: 'loading' }),
  promise: promiseToast,
  update: updateToast,
  dismiss: dismissToast,
  clear: () => dismissToast(),
}) as ToastApi;

export function useToast(): ToastApi {
  return toast;
}

function isAppNotification(value: unknown): value is AppNotification {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<AppNotification>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.kind === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.body === 'string' &&
    typeof candidate.read === 'boolean' &&
    typeof candidate.createdAt === 'string'
  );
}

export function receiveNotification(notification: AppNotification): void {
  const state = notificationStore.getState();
  if (state.notifications.some((item) => item.id === notification.id)) return;
  notificationStore.setState({
    notifications: [notification, ...state.notifications],
    unreadCount: state.unreadCount + (notification.read ? 0 : 1),
  });
}

let fetchSequence = 0;

export async function fetchNotifications(params: NotificationListParams = {}): Promise<boolean> {
  const requestId = ++fetchSequence;
  notificationStore.setState({ loading: true, error: null });
  try {
    const result = await invoke<NotificationListResult>(NOTIFICATION_RPC.list, params);
    if (requestId !== fetchSequence) return true;
    notificationStore.setState({
      notifications: result.items,
      unreadCount: result.unreadCount,
      loading: false,
    });
    return true;
  } catch (err) {
    if (requestId !== fetchSequence) return false;
    notificationStore.setState({ loading: false, error: rpcErrorMessage(err) });
    return false;
  }
}

export async function pushNotification(params: PushNotificationParams): Promise<AppNotification | null> {
  try {
    const notification = await invoke<AppNotification>(NOTIFICATION_RPC.push, params);
    receiveNotification(notification);
    return notification;
  } catch (err) {
    notificationStore.setState({ error: rpcErrorMessage(err) });
    return null;
  }
}

export async function markNotificationRead(id: string): Promise<boolean> {
  try {
    const updated = await invoke<AppNotification>(NOTIFICATION_RPC.markRead, { id });
    const state = notificationStore.getState();
    const previous = state.notifications.find((item) => item.id === id);
    const notifications = state.notifications.map((item) => (item.id === id ? updated : item));
    const unreadCount =
      previous && !previous.read && updated.read ? Math.max(0, state.unreadCount - 1) : state.unreadCount;
    notificationStore.setState({ notifications, unreadCount, error: null });
    return true;
  } catch (err) {
    notificationStore.setState({ error: rpcErrorMessage(err) });
    return false;
  }
}

export async function markAllNotificationsRead(): Promise<boolean> {
  try {
    const result = await invoke<NotificationMarkAllReadResult>(NOTIFICATION_RPC.markAllRead);
    notificationStore.setState((state) => ({
      notifications: state.notifications.map((item) => (item.read ? item : { ...item, read: true })),
      unreadCount: result.unreadCount,
      error: null,
    }));
    return true;
  } catch (err) {
    notificationStore.setState({ error: rpcErrorMessage(err) });
    return false;
  }
}

export async function dismissNotification(id: string): Promise<boolean> {
  try {
    const result = await invoke<NotificationDismissResult>(NOTIFICATION_RPC.dismiss, { id });
    notificationStore.setState((state) => ({
      notifications: state.notifications.filter((item) => item.id !== id),
      unreadCount: result.unreadCount,
      error: null,
    }));
    return true;
  } catch (err) {
    notificationStore.setState({ error: rpcErrorMessage(err) });
    return false;
  }
}

export function clearNotificationError(): void {
  notificationStore.setState({ error: null });
}

export function updateNotificationSoundPreferences(patch: Partial<NotificationSoundPreferences>): void {
  const next: NotificationSoundPreferences = {
    ...notificationStore.getState().sound,
    ...patch,
  };
  next.volume = clampNotificationVolume(next.volume);
  notificationStore.setState({ sound: next });
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage can be unavailable in private mode; the in-memory preference still applies.
    }
  }
}

let syncRefCount = 0;
let unsubscribeCreated: (() => void) | null = null;
let unsubscribeStatus: (() => void) | null = null;

export function startNotificationSync(): () => void {
  syncRefCount += 1;
  if (syncRefCount === 1) {
    unsubscribeCreated = subscribe(NOTIFICATION_EVENT_CREATED, (payload) => {
      if (isAppNotification(payload)) receiveNotification(payload);
      else void fetchNotifications();
    });
    unsubscribeStatus = subscribeTransportStatus((status) => {
      if (status === 'online') void fetchNotifications();
    });
    if (getTransportStatus() === 'online') void fetchNotifications();
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    syncRefCount -= 1;
    if (syncRefCount === 0) {
      unsubscribeCreated?.();
      unsubscribeStatus?.();
      unsubscribeCreated = null;
      unsubscribeStatus = null;
    }
  };
}
