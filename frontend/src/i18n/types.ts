import type { CatalogKey } from './catalog';

export type Locale = 'en' | 'zh-CN';

export type MessageOverlay = Partial<Record<CatalogKey, string>>;

export type MessageTable = Record<CatalogKey, string>;

export interface TranslateParams {
  [name: string]: string | number | null | undefined;
}

export type Translate = (key: CatalogKey | (string & {}), params?: TranslateParams) => string;
