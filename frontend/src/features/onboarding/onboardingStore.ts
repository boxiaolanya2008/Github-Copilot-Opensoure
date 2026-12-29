import { createStore, useStore } from '@/lib/store';
import { appStore } from '@/stores/appStore';
import { updateSetting } from '@/stores/settingsStore';

export const ONBOARDING_STORAGE_KEY = 'copilot-rebuild.onboarded';
export const ONBOARDING_STORE_NAME = 'copilot-onboarding';
export const ONBOARDING_STORE_VERSION = 2;

interface PersistedOnboarding {
  state?: { hasCompletedOnboarding?: boolean };
  version?: number;
}

export interface OnboardingState {
  hasCompletedOnboarding: boolean;
  completeOnboarding: () => void;
  resetOnboarding: () => void;
}

function readPersistedOnboarding(): boolean {
  try {
    if (localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true') return true;
    const raw = localStorage.getItem(ONBOARDING_STORE_NAME);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as PersistedOnboarding;
    if (typeof parsed.version === 'number' && parsed.version < ONBOARDING_STORE_VERSION) return false;
    return parsed.state?.hasCompletedOnboarding === true;
  } catch {
    return false;
  }
}

function persistOnboarding(completed: boolean): void {
  try {
    if (completed) localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
    else localStorage.removeItem(ONBOARDING_STORAGE_KEY);
    localStorage.setItem(
      ONBOARDING_STORE_NAME,
      JSON.stringify({ state: { hasCompletedOnboarding: completed }, version: ONBOARDING_STORE_VERSION }),
    );
  } catch {
    // storage can be unavailable in restricted browser contexts
  }
  void updateSetting('onboarding.completed', completed).catch(() => {});
}

export const onboardingStore = createStore<OnboardingState>({
  hasCompletedOnboarding: readPersistedOnboarding(),
  completeOnboarding: () => {
    onboardingStore.setState({ hasCompletedOnboarding: true });
    appStore.getState().completeOnboarding();
    persistOnboarding(true);
  },
  resetOnboarding: () => {
    onboardingStore.setState({ hasCompletedOnboarding: false });
    appStore.getState().resetOnboarding();
    persistOnboarding(false);
  },
});

export function useOnboardingStore<T>(selector: (state: OnboardingState) => T): T {
  return useStore(onboardingStore, selector);
}

export function isOnboardingHydrated(): boolean {
  return typeof window !== 'undefined';
}
