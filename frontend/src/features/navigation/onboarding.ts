import { useSyncExternalStore } from 'react';
import { appStore, useAppStore } from '@/stores/appStore';

export const ONBOARDED_STORAGE_KEY = 'copilot-rebuild.onboarded';
export const ONBOARDING_ROUTE = '/onboarding';

const listeners = new Set<() => void>();

function readStoredFlag(): boolean | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ONBOARDED_STORAGE_KEY);
    if (raw === null) return null;
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return null;
  } catch {
    return null;
  }
}

function readBootstrapFlag(): boolean | null {
  const bootstrap = appStore.getState().bootstrap;
  if (!bootstrap) return null;
  if (typeof bootstrap.onboarding?.completed === 'boolean') return bootstrap.onboarding.completed;
  const setting = bootstrap.settings?.['onboarding.completed'];
  return typeof setting === 'boolean' ? setting : null;
}

export function isOnboarded(): boolean {
  const stored = readStoredFlag();
  const bootstrap = readBootstrapFlag();
  if (stored === true || bootstrap === true) return true;
  if (stored === false || bootstrap === false) return false;
  return true;
}

export function subscribeOnboarding(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function markOnboarded(completed = true): void {
  try {
    localStorage.setItem(ONBOARDED_STORAGE_KEY, String(completed));
  } catch {
    return;
  }
  for (const listener of listeners) listener();
}

export function useIsOnboarded(): boolean {
  useAppStore((state) => state.bootstrap);
  return useSyncExternalStore(subscribeOnboarding, isOnboarded, () => true);
}
