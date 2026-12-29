export const SUPPORTED_LOCALES = [
  'en',
  'zh-CN',
  'zh-TW',
  'ja',
  'de',
  'fr',
  'es',
  'pt-BR',
  'ru',
  'ko',
] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const LOCALE_STORAGE_KEY = 'copilot-rebuild.locale';

export interface LocaleDescriptor {
  code: SupportedLocale;
  nativeName: string;
  englishName: string;
  direction: 'ltr' | 'rtl';
}

export const LOCALE_DESCRIPTORS: Record<SupportedLocale, LocaleDescriptor> = {
  en: { code: 'en', nativeName: 'English', englishName: 'English', direction: 'ltr' },
  'zh-CN': { code: 'zh-CN', nativeName: '简体中文', englishName: 'Chinese (Simplified)', direction: 'ltr' },
  'zh-TW': { code: 'zh-TW', nativeName: '繁體中文', englishName: 'Chinese (Traditional)', direction: 'ltr' },
  ja: { code: 'ja', nativeName: '日本語', englishName: 'Japanese', direction: 'ltr' },
  de: { code: 'de', nativeName: 'Deutsch', englishName: 'German', direction: 'ltr' },
  fr: { code: 'fr', nativeName: 'Français', englishName: 'French', direction: 'ltr' },
  es: { code: 'es', nativeName: 'Español', englishName: 'Spanish', direction: 'ltr' },
  'pt-BR': { code: 'pt-BR', nativeName: 'Português (Brasil)', englishName: 'Portuguese (Brazil)', direction: 'ltr' },
  ru: { code: 'ru', nativeName: 'Русский', englishName: 'Russian', direction: 'ltr' },
  ko: { code: 'ko', nativeName: '한국어', englishName: 'Korean', direction: 'ltr' },
};

export const LOCALE_OPTIONS: readonly LocaleDescriptor[] = SUPPORTED_LOCALES.map(
  (code) => LOCALE_DESCRIPTORS[code],
);

const EXACT_LOCALE_INDEX = new Map<string, SupportedLocale>(
  SUPPORTED_LOCALES.map((code) => [code.toLowerCase(), code]),
);

const BASE_LANGUAGE_LOCALE: Record<string, SupportedLocale> = {
  en: 'en',
  zh: 'zh-CN',
  ja: 'ja',
  de: 'de',
  fr: 'fr',
  es: 'es',
  pt: 'pt-BR',
  ru: 'ru',
  ko: 'ko',
};

export function isSupportedLocale(value: string): value is SupportedLocale {
  return EXACT_LOCALE_INDEX.has(value.toLowerCase());
}

export function normalizeLocale(candidate: string | null | undefined): SupportedLocale | null {
  if (!candidate) return null;
  const tag = candidate.trim().replace(/_/g, '-').toLowerCase();
  if (!tag) return null;

  const exact = EXACT_LOCALE_INDEX.get(tag);
  if (exact) return exact;

  const parts = tag.split('-');
  const base = parts[0];

  if (base === 'zh') {
    const isTraditional = parts.some((part) => part === 'hant' || part === 'tw' || part === 'hk' || part === 'mo');
    return isTraditional ? 'zh-TW' : 'zh-CN';
  }

  const baseMatch = BASE_LANGUAGE_LOCALE[base];
  return baseMatch ?? null;
}

function readStoredLocale(): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(LOCALE_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function writeStoredLocale(locale: SupportedLocale): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Storage can be unavailable in private or sandboxed contexts; locale still applies for the session.
  }
}

function readNavigatorLocale(): string | null {
  if (typeof navigator === 'undefined') return null;
  return navigator.language || navigator.languages?.[0] || null;
}

export function detectLocale(): SupportedLocale {
  return normalizeLocale(readStoredLocale()) ?? normalizeLocale(readNavigatorLocale()) ?? 'en';
}

function applyDocumentLocale(locale: SupportedLocale): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const descriptor = LOCALE_DESCRIPTORS[locale];
  document.documentElement.lang = descriptor.code;
  document.documentElement.dir = descriptor.direction;
}

let currentLocale: SupportedLocale = detectLocale();
applyDocumentLocale(currentLocale);

const localeListeners = new Set<() => void>();

export function getLocale(): SupportedLocale {
  return currentLocale;
}

export function subscribeLocale(listener: () => void): () => void {
  localeListeners.add(listener);
  return () => {
    localeListeners.delete(listener);
  };
}

export function setLocale(locale: SupportedLocale): void {
  if (locale === currentLocale) return;
  currentLocale = locale;
  writeStoredLocale(locale);
  applyDocumentLocale(locale);
  for (const listener of [...localeListeners]) {
    if (localeListeners.has(listener)) listener();
  }
}
