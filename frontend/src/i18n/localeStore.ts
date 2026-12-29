import { createStore } from '@/lib/store';
import type { Locale } from './types';

export interface LocaleState {
  locale: Locale;
}

export const DEFAULT_LOCALE: Locale = 'en';

export const localeStore = createStore<LocaleState>({ locale: DEFAULT_LOCALE });

export function getLocale(): Locale {
  return localeStore.getState().locale;
}

export function setLocale(locale: Locale): void {
  if (localeStore.getState().locale === locale) return;
  localeStore.setState({ locale });
}

export function subscribeLocale(listener: () => void): () => void {
  return localeStore.subscribe(() => listener());
}
