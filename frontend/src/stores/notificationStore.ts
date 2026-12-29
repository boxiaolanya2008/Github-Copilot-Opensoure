import type { ComponentType } from 'react';
import {
  DEFAULT_NOTIFICATION_SOUND_PREFERENCES,
  NOTIFICATION_COMMANDS,
  NOTIFICATION_EVENTS,
  NOTIFICATION_SOUND_KEYS,
  TOAST_DEFAULT_LIMIT,
  clampNotificationVolume,
  resolveToastAnnouncement,
  resolveToastTimeout,
  type NotificationDismissResult,
  type NotificationDismissedEvent,
  type NotificationListParams,
  type NotificationListResult,
  type NotificationMarkReadParams,
  type NotificationMarkReadResult,
  type NotificationRecord,
  type NotificationsMarkedReadEvent,
  type NotificationSoundPreferences,
  type ToastStatusRow,
  type ToastTone,
} from '@shared/domain/notifications';
import { createStore, useStore } from '@/lib/store';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import { writeAnnouncement } from '@/features/notifications/ariaLive';

export type ToastIcon = ComponentType<{ size?: number; className?: string }>;

export interface ToastAction {
  label: string;
  onClick: () => void;
  icon?: ToastIcon;
  voiceName?: string;
  ariaLabel?: string;
  danger?: boolean;
  keepOpenOnAction?: boolean;
}

export interface ToastOptions {
  id?: string;
  title: string;
  description?: string;
  type?: ToastTone;
  timeout?: number;
  announce?: boolean;
  announceAssertive?: boolean;
  action?: ToastAction;
  secondAction?: ToastAction;
  keepOpenOnAction?: boolean;
  badge?: string;
  emphasis?: string;
  details?: string;
  statusRows?: ToastStatusRow[];
  diagnosticText?: string;
  descriptionLineClamp?: number;
  toastVariant?: 'default' | 'featured-update';
  version?: string;
  updateMode?: 'manual-download' | 'automatic';
  onClose?: () => void;
  onRemove?: () => void;
}

export interface ToastItem extends ToastOptions {
  id: string;
  type: ToastTone;
  timeout: number;
  createdAt: number;
  transitionStatus?: 'starting' | 'ending';
}

export interface PromiseToastContent {
  title: string;
  description?: string;
}

export interface PromiseToastOptions {
  loading: string | PromiseToastContent;
  success:
    | string
    | PromiseToastContent
    | ((value: unknown) => string | PromiseToastContent);
  error?:
    | string
    | PromiseToastContent
    | ((reason: unknown) => string | PromiseToastContent);
  timeout?: number;
}

export interface NotificationStoreState {
  toasts: ToastItem[];
  toastLimit: number;
  notifications: NotificationRecord[];
  unreadCount: number;
  notificationsLoaded: boolean;
  notificationsLoading: boolean;
  signedIn: boolean | null;
  error: string | null;
  centerOpen: boolean;
  sound: NotificationSoundPreferences;
}

const SOUND_STORAGE_KEY = 'copilot.notification.sound';

function readStoredSoundPreferences(): NotificationSoundPreferences {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_NOTIFICATION_SOUND_PREFERENCES };
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_SOUND_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<NotificationSoundPreferences>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_NOTIFICATION_SOUND_PREFERENCES.enabled,
      volume:
        typeof parsed.volume === 'number'
          ? clampNotificationVolume(parsed.volume)
          : DEFAULT_NOTIFICATION_SOUND_PREFERENCES.volume,
      selectedSound:
        typeof parsed.selectedSound === 'string'
          ? parsed.selectedSound
          : DEFAULT_NOTIFICATION_SOUND_PREFERENCES.selectedSound,
      needsInputSound:
        typeof parsed.needsInputSound === 'string'
          ? parsed.needsInputSound
          : DEFAULT_NOTIFICATION_SOUND_PREFERENCES.needsInputSound,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_SOUND_PREFERENCES };
  }
}

export const notificationStore = createStore<NotificationStoreState>({
  toasts: [],
  toastLimit: TOAST_DEFAULT_LIMIT,
  notifications: [],
  unreadCount: 0,
  notificationsLoaded: false,
  notificationsLoading: false,
  signedIn: null,
  error: null,
  centerOpen: false,
  sound: readStoredSoundPreferences(),
});

export const NOTIFICATION_SOUND_STORAGE_KEYS = NOTIFICATION_SOUND_KEYS;

interface ToastTimerEntry {
  handle: ReturnType<typeof setTimeout>;
  remaining: number;
  startedAt: number;
}

const toastTimers = new Map<string, ToastTimerEntry>();
let toastTimersPaused = false;
let toastSequence = 0;
let toastTransitionHandle: ReturnType<typeof setTimeout> | null = null;

const TOAST_EXIT_TRANSITION_MS = 200;

function nextToastId(prefix: string): string {
  toastSequence += 1;
  return `${prefix}-${Math.random().toString(36).slice(2, 6)}-${toastSequence}`;
}

function clearToastTimer(id: string): void {
  const entry = toastTimers.get(id);
  if (!entry) return;
  clearTimeout(entry.handle);
  toastTimers.delete(id);
}

function scheduleToastTimer(id: string, durationMs: number): void {
  clearToastTimer(id);
  if (durationMs <= 0) return;
  const handle = setTimeout(() => {
    toastTimers.delete(id);
    closeToast(id);
  }, durationMs);
  toastTimers.set(id, { handle, remaining: durationMs, startedAt: Date.now() });
}

function finishToastRemoval(id: string): void {
  const current = notificationStore.getState();
  const toast = current.toasts.find((entry) => entry.id === id);
  if (!toast) return;
  toast.onRemove?.();
  notificationStore.setState({ toasts: current.toasts.filter((entry) => entry.id !== id) });
}

function findDuplicateToastId(options: ToastOptions): string | undefined {
  const type = options.type ?? 'default';
  const existing = notificationStore.getState().toasts.find(
    (toast) =>
      toast.transitionStatus !== 'ending' &&
      toast.title === options.title &&
      toast.type === type &&
      (toast.description ?? '') === (options.description ?? ''),
  );
  return existing?.id;
}

function announceToast(options: ToastOptions): void {
  const announcement = resolveToastAnnouncement({
    type: options.type,
    title: options.title,
    description: options.description,
    announce: options.announce,
    announceAssertive: options.announceAssertive,
  });
  if (announcement) writeAnnouncement(announcement.text, { assertive: announcement.assertive });
}

export function showToast(options: ToastOptions): string {
  const duplicateId = findDuplicateToastId(options);
  if (duplicateId) {
    const timeout = resolveToastTimeout(options.type, options.timeout);
    updateToast(duplicateId, { timeout });
    return duplicateId;
  }
  const type = options.type ?? 'default';
  const timeout = resolveToastTimeout(type, options.timeout);
  const id = options.id ?? nextToastId('toast');
  const item: ToastItem = {
    ...options,
    id,
    type,
    timeout,
    createdAt: Date.now(),
    transitionStatus: 'starting',
  };
  const state = notificationStore.getState();
  notificationStore.setState({ toasts: [item, ...state.toasts] });
  announceToast(options);
  if (type !== 'loading' && timeout > 0 && !toastTimersPaused) scheduleToastTimer(id, timeout);
  if (typeof window !== 'undefined') {
    window.requestAnimationFrame(() => {
      const current = notificationStore.getState();
      const updated = current.toasts.map((toast) =>
        toast.id === id ? { ...toast, transitionStatus: undefined } : toast,
      );
      notificationStore.setState({ toasts: updated });
    });
  }
  return id;
}

export function updateToast(id: string, updates: Partial<ToastOptions>): void {
  const state = notificationStore.getState();
  const existing = state.toasts.find((toast) => toast.id === id);
  if (!existing || existing.transitionStatus === 'ending') return;
  const merged: ToastItem = { ...existing, ...updates };
  notificationStore.setState({
    toasts: state.toasts.map((toast) => (toast.id === id ? merged : toast)),
  });
  announceToast(merged);
  if (updates.timeout !== undefined) {
    if (merged.type !== 'loading' && merged.timeout > 0) {
      if (toastTimersPaused) {
        const entry = toastTimers.get(id);
        if (entry) entry.remaining = merged.timeout;
      } else {
        scheduleToastTimer(id, merged.timeout);
      }
    } else {
      clearToastTimer(id);
    }
  }
}

export function closeToast(id?: string): void {
  const state = notificationStore.getState();
  if (id === undefined) {
    const active = state.toasts;
    for (const toast of active) clearToastTimer(toast.id);
    if (active.length === 0) return;
    notificationStore.setState({
      toasts: active.map((toast) => ({ ...toast, transitionStatus: 'ending' })),
    });
    if (toastTransitionHandle) clearTimeout(toastTransitionHandle);
    toastTransitionHandle = setTimeout(() => {
      toastTransitionHandle = null;
      for (const toast of active) finishToastRemoval(toast.id);
    }, TOAST_EXIT_TRANSITION_MS);
    return;
  }
  const target = state.toasts.find((toast) => toast.id === id);
  if (!target || target.transitionStatus === 'ending') return;
  clearToastTimer(id);
  notificationStore.setState({
    toasts: state.toasts.map((toast) =>
      toast.id === id ? { ...toast, transitionStatus: 'ending' } : toast,
    ),
  });
  setTimeout(() => finishToastRemoval(id), TOAST_EXIT_TRANSITION_MS);
}

export function setToastLimit(limit: number): void {
  notificationStore.setState({ toastLimit: Math.max(1, Math.trunc(limit)) });
}

export function pauseToastTimers(): void {
  if (toastTimersPaused) return;
  toastTimersPaused = true;
  const now = Date.now();
  for (const [id, entry] of toastTimers) {
    clearTimeout(entry.handle);
    entry.remaining = Math.max(0, entry.remaining - (now - entry.startedAt));
    toastTimers.set(id, entry);
  }
}

export function resumeToastTimers(): void {
  if (!toastTimersPaused) return;
  toastTimersPaused = false;
  for (const [id, entry] of toastTimers) {
    scheduleToastTimer(id, entry.remaining);
  }
}

function resolvePromiseContent(
  content: string | PromiseToastContent | ((value: unknown) => string | PromiseToastContent),
  value: unknown,
): PromiseToastContent {
  const resolved = typeof content === 'function' ? content(value) : content;
  return typeof resolved === 'string' ? { title: resolved } : resolved;
}

export function promiseToast<T>(promise: Promise<T>, options: PromiseToastOptions): Promise<T> {
  const loading = resolvePromiseContent(options.loading, undefined);
  const id = showToast({
    title: loading.title,
    description: loading.description,
    type: 'loading',
    timeout: options.timeout ?? 0,
  });
  promise.then(
    (value) => {
      const success = resolvePromiseContent(options.success, value);
      updateToast(id, { title: success.title, description: success.description, type: 'success', timeout: 5000 });
    },
    (reason: unknown) => {
      const message = reason instanceof Error ? reason.message : String(reason);
      const fallback = { title: 'Error', description: message };
      const failure = options.error ? resolvePromiseContent(options.error, reason) : fallback;
      updateToast(id, {
        title: failure.title,
        description: failure.description,
        type: 'error',
        timeout: 8000,
        diagnosticText: reason instanceof Error ? reason.stack ?? message : message,
      });
    },
  );
  return promise;
}

export function useToast() {
  const toasts = useStore(notificationStore, (state) => state.toasts);
  return {
    toasts,
    add: showToast,
    close: closeToast,
    update: updateToast,
    promise: promiseToast,
    showToast,
  };
}

function persistSoundPreferences(next: NotificationSoundPreferences): void {
  notificationStore.setState({ sound: next });
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.error('Failed to save notification sound preference', err);
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  persistSoundPreferences({ ...notificationStore.getState().sound, enabled });
}

export function setNotificationSoundVolume(volume: number): void {
  persistSoundPreferences({
    ...notificationStore.getState().sound,
    volume: clampNotificationVolume(volume),
  });
}

export function setNotificationSoundSelected(sound: string): void {
  persistSoundPreferences({ ...notificationStore.getState().sound, selectedSound: sound });
}

export function setNotificationSoundNeedsInputSound(sound: string): void {
  persistSoundPreferences({ ...notificationStore.getState().sound, needsInputSound: sound });
}

export function useNotificationSoundPreferences(): NotificationSoundPreferences {
  return useStore(notificationStore, (state) => state.sound);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function applyNotificationSnapshot(
  notifications: NotificationRecord[],
  unreadCount: number,
  signedIn: boolean,
  error: string | null,
): void {
  notificationStore.setState({
    notifications,
    unreadCount,
    signedIn,
    error,
    notificationsLoaded: true,
    notificationsLoading: false,
  });
}

export async function loadNotifications(params: NotificationListParams = {}): Promise<NotificationListResult | null> {
  notificationStore.setState({ notificationsLoading: true });
  try {
    const result = await wsInvoke<NotificationListResult>(NOTIFICATION_COMMANDS.list, { ...params });
    const signedIn = result.signedIn !== false;
    applyNotificationSnapshot(
      signedIn ? result.notifications ?? [] : [],
      signedIn ? result.unreadCount ?? 0 : 0,
      signedIn,
      result.error ?? null,
    );
    return result;
  } catch (error) {
    notificationStore.setState({
      notificationsLoaded: true,
      notificationsLoading: false,
      error: errorMessage(error),
    });
    return null;
  }
}

export async function markNotificationsRead(
  params: NotificationMarkReadParams,
): Promise<NotificationMarkReadResult | null> {
  const command = params.all ? NOTIFICATION_COMMANDS.markAllRead : NOTIFICATION_COMMANDS.markRead;
  try {
    const result = await wsInvoke<NotificationMarkReadResult>(command, { ...params });
    if (result.signedIn === false) {
      applyNotificationSnapshot([], 0, false, result.error ?? null);
      return result;
    }
    if (result.error) {
      notificationStore.setState({ error: result.error });
      return result;
    }
    const marked = new Set(result.markedIds ?? []);
    const now = new Date().toISOString();
    const state = notificationStore.getState();
    const notifications = state.notifications.map((entry) =>
      (params.all || marked.has(entry.id)) && !entry.read ? { ...entry, read: true, readAt: now } : entry,
    );
    applyNotificationSnapshot(notifications, result.unreadCount ?? state.unreadCount, true, null);
    return result;
  } catch (error) {
    notificationStore.setState({ error: errorMessage(error) });
    return null;
  }
}

export async function dismissNotification(id: string): Promise<NotificationDismissResult | null> {
  try {
    const result = await wsInvoke<NotificationDismissResult>(NOTIFICATION_COMMANDS.dismiss, { id });
    if (result.signedIn === false) {
      applyNotificationSnapshot([], 0, false, result.error ?? null);
      return result;
    }
    if (result.error) {
      notificationStore.setState({ error: result.error });
      return result;
    }
    const state = notificationStore.getState();
    const notifications = state.notifications.filter((entry) => entry.id !== id);
    applyNotificationSnapshot(notifications, result.unreadCount ?? state.unreadCount, true, null);
    return result;
  } catch (error) {
    notificationStore.setState({ error: errorMessage(error) });
    return null;
  }
}

export function setNotificationCenterOpen(open: boolean): void {
  notificationStore.setState({ centerOpen: open });
}

export function toggleNotificationCenter(): void {
  notificationStore.setState({ centerOpen: !notificationStore.getState().centerOpen });
}

export function installNotificationEvents(): () => void {
  return onServerEvent((event) => {
    if (event.type === NOTIFICATION_EVENTS.markedRead) {
      const payload = event as unknown as NotificationsMarkedReadEvent;
      const marked = new Set(payload.ids ?? []);
      const now = new Date().toISOString();
      const state = notificationStore.getState();
      const notifications = state.notifications.map((entry) =>
        marked.has(entry.id) && !entry.read ? { ...entry, read: true, readAt: now } : entry,
      );
      notificationStore.setState({
        notifications,
        unreadCount: payload.unreadCount ?? state.unreadCount,
        notificationsLoaded: true,
      });
      return;
    }
    if (event.type === NOTIFICATION_EVENTS.dismissed) {
      const payload = event as unknown as NotificationDismissedEvent;
      const state = notificationStore.getState();
      const notifications = state.notifications.filter((entry) => entry.id !== payload.id);
      notificationStore.setState({
        notifications,
        unreadCount: payload.unreadCount ?? state.unreadCount,
        notificationsLoaded: true,
      });
    }
  });
}

export function useNotificationUnreadCount(): number {
  return useStore(notificationStore, (state) => state.unreadCount);
}

export function useNotifications(): NotificationRecord[] {
  return useStore(notificationStore, (state) => state.notifications);
}

export function useNotificationCenterOpen(): boolean {
  return useStore(notificationStore, (state) => state.centerOpen);
}

export function useNotificationsSignedIn(): boolean | null {
  return useStore(notificationStore, (state) => state.signedIn);
}

export function useNotificationsError(): string | null {
  return useStore(notificationStore, (state) => state.error);
}

export function useNotificationsLoading(): boolean {
  return useStore(notificationStore, (state) => state.notificationsLoading);
}
