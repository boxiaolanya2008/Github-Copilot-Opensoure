const FLAG_STORAGE_KEYS = ['feature-flags', 'featureFlags', 'copilot:feature-flags'];

export function readFeatureFlag(flag: string): boolean {
  if (typeof localStorage === 'undefined') return false;
  for (const key of FLAG_STORAGE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        if (parsed.includes(flag)) return true;
        continue;
      }
      if (parsed && typeof parsed === 'object') {
        const record = parsed as Record<string, unknown>;
        const nested = record.flags ?? record.state ?? parsed;
        if (nested && typeof nested === 'object' && (nested as Record<string, unknown>)[flag] === true) return true;
        if ((parsed as Record<string, unknown>)[flag] === true) return true;
      }
    } catch {
      continue;
    }
  }
  return false;
}

export function useHomeFeatureFlag(flag: string): boolean {
  return readFeatureFlag(flag);
}
