import { getSetting, settingsStore } from '@/stores/settingsStore';

export const REASONING_VISIBILITY_STORAGE_KEY = 'reasoning-visibility';
export const REASONING_VISIBILITY_VERSION = 4;
export const REASONING_COLLAPSED_SETTING_KEY = 'conversation.reasoning.collapsed';

export interface ReasoningVisibilityState {
  isVisible: boolean;
  hasExpandedReasoning: boolean;
}

export type ReasoningVisibilityStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const DEFAULT_REASONING_VISIBILITY: ReasoningVisibilityState = {
  isVisible: true,
  hasExpandedReasoning: false,
};

const expansionListeners = new Set<() => void>();

function resolveStorage(storage?: ReasoningVisibilityStorage | null): ReasoningVisibilityStorage | null {
  if (storage !== undefined) return storage;
  return typeof localStorage === 'undefined' ? null : localStorage;
}

export function normalizeReasoningVisibility(value: unknown): ReasoningVisibilityState {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  return { isVisible: true, hasExpandedReasoning: record?.hasExpandedReasoning === true };
}

export function readReasoningVisibility(storage?: ReasoningVisibilityStorage | null): ReasoningVisibilityState {
  const target = resolveStorage(storage);
  if (!target) return { ...DEFAULT_REASONING_VISIBILITY };
  try {
    const raw = target.getItem(REASONING_VISIBILITY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_REASONING_VISIBILITY };
    const parsed = JSON.parse(raw) as { state?: unknown } | null;
    return normalizeReasoningVisibility(parsed?.state);
  } catch {
    return { ...DEFAULT_REASONING_VISIBILITY };
  }
}

export function writeReasoningVisibility(
  state: ReasoningVisibilityState,
  storage?: ReasoningVisibilityStorage | null,
): void {
  const target = resolveStorage(storage);
  if (!target) return;
  const normalized = normalizeReasoningVisibility(state);
  try {
    target.setItem(
      REASONING_VISIBILITY_STORAGE_KEY,
      JSON.stringify({ state: normalized, version: REASONING_VISIBILITY_VERSION }),
    );
  } catch {
    return;
  }
}

export function hasExpandedReasoning(storage?: ReasoningVisibilityStorage | null): boolean {
  return readReasoningVisibility(storage).hasExpandedReasoning;
}

export function setReasoningExpanded(
  expanded: boolean,
  storage?: ReasoningVisibilityStorage | null,
): boolean {
  const current = readReasoningVisibility(storage);
  const next = expanded === true;
  if (current.hasExpandedReasoning === next) return false;
  writeReasoningVisibility({ isVisible: true, hasExpandedReasoning: next }, storage);
  for (const listener of Array.from(expansionListeners)) listener();
  return true;
}

export function toggleReasoningExpanded(storage?: ReasoningVisibilityStorage | null): boolean {
  const next = !hasExpandedReasoning(storage);
  setReasoningExpanded(next, storage);
  return next;
}

export function markReasoningExpanded(storage?: ReasoningVisibilityStorage | null): boolean {
  return setReasoningExpanded(true, storage);
}

export function resetReasoningVisibility(storage?: ReasoningVisibilityStorage | null): void {
  const target = resolveStorage(storage);
  if (!target) return;
  const hadExpanded = hasExpandedReasoning(target);
  try {
    target.setItem(
      REASONING_VISIBILITY_STORAGE_KEY,
      JSON.stringify({ state: { ...DEFAULT_REASONING_VISIBILITY }, version: REASONING_VISIBILITY_VERSION }),
    );
  } catch {
    return;
  }
  if (hadExpanded) {
    for (const listener of Array.from(expansionListeners)) listener();
  }
}

export function subscribeReasoningExpansion(listener: () => void): () => void {
  expansionListeners.add(listener);
  return () => {
    expansionListeners.delete(listener);
  };
}

export function isReasoningCollapsedByDefault(): boolean {
  return getSetting<boolean>(REASONING_COLLAPSED_SETTING_KEY) !== false;
}

export function installReasoningExpandedTracking(): () => void {
  let collapsed = getSetting<boolean>(REASONING_COLLAPSED_SETTING_KEY) !== false;
  return settingsStore.subscribe(() => {
    const next = getSetting<boolean>(REASONING_COLLAPSED_SETTING_KEY) !== false;
    if (collapsed && !next) markReasoningExpanded();
    collapsed = next;
  });
}
