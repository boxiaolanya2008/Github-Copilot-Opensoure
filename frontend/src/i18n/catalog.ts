import type { SupportedLocale } from './state';
import { en, type MessageKey } from './locales/en';
import { zhCN } from './locales/zh-CN';
import { zhTW } from './locales/zh-TW';
import { ja } from './locales/ja';
import { de } from './locales/de';
import { fr } from './locales/fr';
import { es } from './locales/es';
import { ptBR } from './locales/pt-BR';
import { ru } from './locales/ru';
import { ko } from './locales/ko';

export type { MessageKey };

export type LocaleMessages = Record<MessageKey, string>;

export type TranslateParams = Record<string, string | number>;

export const LOCALE_MESSAGES: Record<SupportedLocale, LocaleMessages> = {
  en,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  ja,
  de,
  fr,
  es,
  'pt-BR': ptBR,
  ru,
  ko,
};

export function hasMessage(locale: SupportedLocale, key: MessageKey): boolean {
  const value = LOCALE_MESSAGES[locale]?.[key];
  return typeof value === 'string' && value.length > 0;
}

export function resolveMessage(locale: SupportedLocale, key: MessageKey): string {
  const localized = LOCALE_MESSAGES[locale]?.[key];
  if (typeof localized === 'string' && localized.length > 0) return localized;
  const fallback = LOCALE_MESSAGES.en[key];
  return typeof fallback === 'string' ? fallback : key;
}

const PLACEHOLDER_PATTERN = /\{(\w+)\}/g;

export function interpolate(template: string, params?: TranslateParams): string {
  if (!params) return template;
  return template.replace(PLACEHOLDER_PATTERN, (placeholder, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return placeholder;
    const value = params[name];
    return value === undefined || value === null ? placeholder : String(value);
  });
}
