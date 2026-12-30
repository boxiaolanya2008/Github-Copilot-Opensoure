import { describe, expect, it, vi } from 'vitest';
import {
  GLOBAL_SESSION_KEY,
  TOOL_DISCLOSURE_STORAGE_KEY,
  TOOL_DISCLOSURE_VERSION,
  clearToolGroupExpanded,
  getToolGroupExpanded,
  normalizeToolDisclosure,
  readToolDisclosure,
  reset,
  resolveToolGroupExpanded,
  setToolGroupExpanded,
  subscribe,
  toggleToolGroupExpanded,
  writeToolDisclosure,
} from '../frontend/src/features/conversation/toolDisclosureStore';
import {
  DEFAULT_REASONING_VISIBILITY,
  REASONING_VISIBILITY_STORAGE_KEY,
  hasExpandedReasoning,
  markReasoningExpanded,
  readReasoningVisibility,
  resetReasoningVisibility,
  setReasoningExpanded,
  subscribeReasoningExpansion,
  toggleReasoningExpanded,
} from '../frontend/src/features/conversation/reasoningVisibility';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string): string | null {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
  };
}

describe('toolDisclosureStore defaults', () => {
  it('collapses completed groups by default', () => {
    const storage = memoryStorage();
    expect(resolveToolGroupExpanded({ sessionId: 's1', groupKey: 'g1' }, storage)).toBe(false);
    expect(getToolGroupExpanded('s1', 'g1', storage)).toBeUndefined();
  });

  it('auto-expands running groups and the last group', () => {
    const storage = memoryStorage();
    expect(resolveToolGroupExpanded({ sessionId: 's1', groupKey: 'g1' }, storage)).toBe(false);
    expect(
      resolveToolGroupExpanded({ sessionId: 's1', groupKey: 'g1', running: true }, storage),
    ).toBe(true);
    expect(
      resolveToolGroupExpanded({ sessionId: 's1', groupKey: 'g1', isLast: true }, storage),
    ).toBe(true);
    expect(
      resolveToolGroupExpanded({ sessionId: 's1', groupKey: 'g1', forceOpen: true }, storage),
    ).toBe(true);
    expect(
      resolveToolGroupExpanded({ sessionId: 's1', groupKey: 'g1', shouldOpen: true }, storage),
    ).toBe(true);
    expect(readToolDisclosure(storage).sessions).toEqual({});
  });

  it('lets a stored user choice override running/last auto rules', () => {
    const storage = memoryStorage();
    setToolGroupExpanded('s1', 'g1', false, storage);
    expect(
      resolveToolGroupExpanded({ sessionId: 's1', groupKey: 'g1', running: true }, storage),
    ).toBe(false);
    setToolGroupExpanded('s1', 'g1', true, storage);
    expect(
      resolveToolGroupExpanded({ sessionId: 's1', groupKey: 'g1', running: false }, storage),
    ).toBe(true);
  });
});

describe('toolDisclosureStore persistence', () => {
  it('persists toggles into localStorage-shaped storage with version', () => {
    const storage = memoryStorage();
    setToolGroupExpanded('s1', 'g1', true, storage);
    const raw = storage.getItem(TOOL_DISCLOSURE_STORAGE_KEY);
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw as string) as { state: unknown; version: number };
    expect(parsed.version).toBe(TOOL_DISCLOSURE_VERSION);
    expect(parsed.state).toEqual({ sessions: { s1: { g1: true } } });
    expect(getToolGroupExpanded('s1', 'g1', storage)).toBe(true);
  });

  it('toggles from resolved state and clears a single group', () => {
    const storage = memoryStorage();
    expect(toggleToolGroupExpanded('s1', 'g1', {}, storage)).toBe(true);
    expect(getToolGroupExpanded('s1', 'g1', storage)).toBe(true);
    expect(toggleToolGroupExpanded('s1', 'g1', {}, storage)).toBe(false);
    expect(getToolGroupExpanded('s1', 'g1', storage)).toBe(false);
    clearToolGroupExpanded('s1', 'g1', storage);
    expect(getToolGroupExpanded('s1', 'g1', storage)).toBeUndefined();
    expect(readToolDisclosure(storage).sessions).toEqual({});
  });

  it('isolates state between sessions and keeps the global bucket separate', () => {
    const storage = memoryStorage();
    setToolGroupExpanded('s1', 'g1', true, storage);
    setToolGroupExpanded('s2', 'g1', false, storage);
    setToolGroupExpanded(null, 'g1', true, storage);
    expect(getToolGroupExpanded('s1', 'g1', storage)).toBe(true);
    expect(getToolGroupExpanded('s2', 'g1', storage)).toBe(false);
    expect(getToolGroupExpanded(undefined, 'g1', storage)).toBe(true);
    expect(readToolDisclosure(storage).sessions[GLOBAL_SESSION_KEY]).toEqual({ g1: true });

    reset('s1', storage);
    expect(getToolGroupExpanded('s1', 'g1', storage)).toBeUndefined();
    expect(getToolGroupExpanded('s2', 'g1', storage)).toBe(false);
    expect(readToolDisclosure(storage).sessions.s1).toBeUndefined();
  });

  it('reset() without a session clears everything', () => {
    const storage = memoryStorage();
    setToolGroupExpanded('s1', 'g1', true, storage);
    setToolGroupExpanded('s2', 'g2', true, storage);
    reset(undefined, storage);
    expect(readToolDisclosure(storage).sessions).toEqual({});
  });

  it('normalizes and recovers from corrupt or partial stored payloads', () => {
    expect(normalizeToolDisclosure(null)).toEqual({ sessions: {} });
    expect(normalizeToolDisclosure({ sessions: { s1: { a: true, b: 'yes', c: false }, s2: null } })).toEqual({
      sessions: { s1: { a: true, c: false } },
    });
    const corrupt = memoryStorage({ [TOOL_DISCLOSURE_STORAGE_KEY]: '{not json' });
    expect(readToolDisclosure(corrupt)).toEqual({ sessions: {} });
    writeToolDisclosure({ sessions: { s1: { g1: true } } }, corrupt);
    expect(readToolDisclosure(corrupt)).toEqual({ sessions: { s1: { g1: true } } });
  });

  it('notifies subscribers on writes and resets', () => {
    const storage = memoryStorage();
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);
    setToolGroupExpanded('s1', 'g1', true, storage);
    expect(listener).toHaveBeenCalledTimes(1);
    setToolGroupExpanded('s1', 'g1', true, storage);
    expect(listener).toHaveBeenCalledTimes(1);
    reset('s1', storage);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    setToolGroupExpanded('s1', 'g1', false, storage);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('reasoningVisibility alignment with reasoningVisibilityStore', () => {
  it('defaults to visible and not expanded with version 4 payload', () => {
    const storage = memoryStorage();
    expect(readReasoningVisibility(storage)).toEqual(DEFAULT_REASONING_VISIBILITY);
    expect(hasExpandedReasoning(storage)).toBe(false);
    markReasoningExpanded(storage);
    const parsed = JSON.parse(storage.getItem(REASONING_VISIBILITY_STORAGE_KEY) as string) as {
      state: unknown;
      version: number;
    };
    expect(parsed).toEqual({ state: { isVisible: true, hasExpandedReasoning: true }, version: 4 });
    expect(hasExpandedReasoning(storage)).toBe(true);
    expect(markReasoningExpanded(storage)).toBe(false);
  });

  it('switches expanded state and notifies listeners once per change', () => {
    const storage = memoryStorage();
    const listener = vi.fn();
    const unsubscribe = subscribeReasoningExpansion(listener);
    expect(setReasoningExpanded(true, storage)).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(setReasoningExpanded(true, storage)).toBe(false);
    expect(toggleReasoningExpanded(storage)).toBe(false);
    expect(hasExpandedReasoning(storage)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(toggleReasoningExpanded(storage)).toBe(true);
    expect(hasExpandedReasoning(storage)).toBe(true);
    expect(listener).toHaveBeenCalledTimes(3);
    resetReasoningVisibility(storage);
    expect(hasExpandedReasoning(storage)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(4);
    unsubscribe();
  });

  it('coerces legacy payloads tolerantly', () => {
    const legacy = memoryStorage({
      [REASONING_VISIBILITY_STORAGE_KEY]: JSON.stringify({ state: { hasExpandedReasoning: true }, version: 1 }),
    });
    expect(readReasoningVisibility(legacy)).toEqual({ isVisible: true, hasExpandedReasoning: true });
    const invalid = memoryStorage({ [REASONING_VISIBILITY_STORAGE_KEY]: JSON.stringify({ state: 'nope' }) });
    expect(readReasoningVisibility(invalid)).toEqual(DEFAULT_REASONING_VISIBILITY);
  });
});
