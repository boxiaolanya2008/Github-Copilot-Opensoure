import type { OfficeKind } from './types';

const STORAGE_PREFIX = 'copilot-rebuild.office.';

function storageKey(kind: OfficeKind, id: string): string {
  return `${STORAGE_PREFIX}${kind}.${id}`;
}

export function loadOfficeDocument<T>(kind: OfficeKind, id: string): T | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(storageKey(kind, id));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : null;
  } catch {
    return null;
  }
}

export function saveOfficeDocument<T>(kind: OfficeKind, id: string, value: T): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(storageKey(kind, id), JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
