import { useMemo, useSyncExternalStore } from 'react';
import { catalogSources, catalogStrings, type CatalogDomain, type CatalogKey } from '@/i18n/catalog';
import {
  abbreviateNumber,
  formatDateTime,
  formatDuration,
  formatNumber,
  formatRelativeTime,
  type AbbreviatedNumber,
  type AbbreviationThreshold,
  type DateInput,
  type NumberFormatOptions,
  type NumberRounding,
  type RelativeTimeOptions,
} from '@/i18n/format';
import { DEFAULT_LOCALE, getLocale, localeStore, setLocale, subscribeLocale } from '@/i18n/localeStore';
import { enMessages } from '@/i18n/locales/en';
import { zhCNMessages } from '@/i18n/locales/zh-CN';
import type { Locale, MessageOverlay, Translate, TranslateParams } from '@/i18n/types';

export { getLocale, setLocale };
export { formatRelativeTime, formatNumber, formatDuration, formatDateTime, abbreviateNumber };
export { localeStore, DEFAULT_LOCALE };
export type {
  CatalogDomain,
  CatalogKey,
  Locale,
  MessageOverlay,
  Translate,
  TranslateParams,
  AbbreviatedNumber,
  AbbreviationThreshold,
  DateInput,
  NumberFormatOptions,
  NumberRounding,
  RelativeTimeOptions,
};

const LOCALE_OVERLAYS: Record<Locale, MessageOverlay> = {
  en: enMessages,
  'zh-CN': zhCNMessages,
};

function interpolate(template: string, params?: TranslateParams): string {
  if (!params) return template;
  return template.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined || value === null ? match : String(value);
  });
}

function resolveMessage(locale: Locale, key: string): string {
  const overlay = LOCALE_OVERLAYS[locale] ?? enMessages;
  return overlay[key as CatalogKey] ?? catalogStrings[key as CatalogKey] ?? key;
}

export function t(
  key: CatalogKey | (string & {}),
  params?: TranslateParams,
  locale: Locale = getLocale(),
): string {
  return interpolate(resolveMessage(locale, key), params);
}

export function createTranslator(locale: Locale = getLocale()): Translate {
  return (key, params) => t(key, params, locale);
}

export interface TranslationApi {
  t: Translate;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  getLocale: () => Locale;
  formatRelativeTime: (value: DateInput, options?: RelativeTimeOptions) => string;
  formatNumber: (value: number, options?: NumberFormatOptions) => string;
  formatDuration: (start: DateInput, end?: DateInput, now?: number) => string;
  catalogSources: typeof catalogSources;
}

export function useTranslation(): TranslationApi {
  const locale = useSyncExternalStore(subscribeLocale, getLocale, getLocale);
  return useMemo(
    () => ({
      t: createTranslator(locale),
      locale,
      setLocale,
      getLocale,
      formatRelativeTime,
      formatNumber,
      formatDuration,
      catalogSources,
    }),
    [locale],
  );
}
