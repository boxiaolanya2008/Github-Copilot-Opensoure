import { useMemo, useSyncExternalStore } from 'react';
import { interpolate, resolveMessage, type MessageKey, type TranslateParams } from './catalog';
import { getLocale, setLocale, subscribeLocale, type SupportedLocale } from './state';

export * from './state';
export * from './catalog';
export * from './format';
export { useElapsedLabel, getElapsedClock } from './useElapsedLabel';

export function translate(
  key: MessageKey,
  params?: TranslateParams,
  locale: SupportedLocale = getLocale(),
): string {
  return interpolate(resolveMessage(locale, key), params);
}

export interface Translator {
  locale: SupportedLocale;
  t: (key: MessageKey, params?: TranslateParams) => string;
}

export interface Translation extends Translator {
  setLocale: (locale: SupportedLocale) => void;
}

export function createTranslator(locale: SupportedLocale): Translator {
  return {
    locale,
    t: (key, params) => translate(key, params, locale),
  };
}

export function useTranslation(): Translation {
  const locale = useSyncExternalStore(subscribeLocale, getLocale, getLocale);
  return useMemo<Translation>(() => ({ ...createTranslator(locale), setLocale }), [locale]);
}
