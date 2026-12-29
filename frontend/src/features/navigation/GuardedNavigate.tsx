import type { ReactNode } from 'react';
import {
  Navigate,
  useLocation,
  useNavigate,
  useResolvedPath,
  type NavigateProps,
  type RelativeRoutingType,
} from 'react-router-dom';
import { ErrorState } from './ErrorState';

export const ONBOARDING_STORAGE_KEY = 'copilot-rebuild.onboarded';

const SETTINGS_STORAGE_KEYS = ['copilot-rebuild.settings', 'copilot:settings'] as const;
const ONBOARDING_SETTING_FIELDS = [
  'onboardingComplete',
  'hasCompletedOnboarding',
  'onboarding_completed',
  'onboarded',
] as const;

function hasTruthyValue(value: unknown): boolean {
  return value === true || value === 'true' || value === 1 || value === '1';
}

export function isOnboardingComplete(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const stored = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (hasTruthyValue(stored)) return true;
  } catch {
    return false;
  }
  for (const key of SETTINGS_STORAGE_KEYS) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') continue;
      const record = parsed as Record<string, unknown>;
      const candidates = [record, ...(record.settings && typeof record.settings === 'object' ? [record.settings as Record<string, unknown>] : [])];
      for (const candidate of candidates) {
        if (ONBOARDING_SETTING_FIELDS.some((field) => hasTruthyValue(candidate[field]))) return true;
      }
    } catch {
      continue;
    }
  }
  return false;
}

export function markOnboardingComplete(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
  } catch {
    return;
  }
}

function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.replace(/\/+$/, '');
  return pathname;
}

interface RedirectToSelfStateProps {
  onGoHome: () => void;
}

function RedirectToSelfState({ onGoHome }: RedirectToSelfStateProps): ReactNode {
  return (
    <div className="flex h-full flex-col bg-default text-default">
      <div data-tauri-drag-region="" className="h-[44px] w-full shrink-0" />
      <ErrorState
        title="Something went wrong"
        description="This page tried to redirect to itself. Go home to continue."
        actionLabel="Go home"
        onAction={onGoHome}
      />
    </div>
  );
}

export interface GuardedNavigateProps extends NavigateProps {
  relative?: RelativeRoutingType;
  requireOnboarding?: boolean;
}

export function GuardedNavigate({ to, replace, state, relative, requireOnboarding }: GuardedNavigateProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const resolved = useResolvedPath(to, relative ? { relative } : undefined);
  const currentPath = `${normalizePath(location.pathname)}${location.search}`;
  const targetPath = `${normalizePath(resolved.pathname)}${resolved.search}`;

  if (currentPath === targetPath) {
    return <RedirectToSelfState onGoHome={() => navigate('/', { replace: true })} />;
  }

  if (requireOnboarding && location.pathname !== '/onboarding' && !isOnboardingComplete()) {
    return <Navigate to="/onboarding" replace />;
  }

  return <Navigate to={to} replace={replace} state={state} relative={relative} />;
}

export default GuardedNavigate;
