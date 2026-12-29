# frontend/src/i18n

Lightweight, dependency-free i18n runtime for the reconstructed Copilot desktop frontend, plus the
Intl-based formatters ported from the source bundle (`time-ago-format`, `formatElapsed`,
`abbreviate-number`, `stringifyLocale`, `useElapsedLabel`).

## Modules

| File | Responsibility |
|---|---|
| [state.ts](state.ts) | Supported locale list, descriptors, locale normalization/detection, observable current locale (`getLocale`, `setLocale`, `subscribeLocale`). Persists to `localStorage['copilot-rebuild.locale']` and syncs `<html lang/dir>`. |
| [catalog.ts](catalog.ts) | Message catalogs keyed by `MessageKey`, `{placeholder}` interpolation, English fallback resolution. |
| [locales/](locales/) | One TypeScript catalog per locale: `en`, `zh-CN`, `zh-TW`, `ja`, `de`, `fr`, `es`, `pt-BR`, `ru`, `ko`. `en.ts` is the key source of truth. |
| [format.ts](format.ts) | `formatRelativeTime`, `formatDateTime`, `formatDuration`, `formatElapsed`, `formatNumber`, `formatCurrency`, `formatList`, `abbreviateNumber`, `stringifyLocale`. |
| [useElapsedLabel.ts](useElapsedLabel.ts) | 1-second shared clock hook for live elapsed labels. |
| [index.ts](index.ts) | Public API: `translate`, `createTranslator`, `useTranslation`; re-exports the modules above. |

`frontend/src/lib/i18n.ts` re-exports this module as `translate`, `t`, `useTranslation`, `getLocale`,
`setLocale`, `formatRelativeTime`, `formatNumber`, `formatCurrency`, `formatList`, `formatDuration` and the
remaining helpers.

## Adding a message

1. Add the key to [locales/en.ts](locales/en.ts); `MessageKey` derives from it.
2. Add the translated string to every file under [locales/](locales/) (TypeScript enforces full coverage via
   `Record<MessageKey, string>`).

Missing or empty values at runtime fall back to `en`, and unknown placeholders stay untouched so template bugs
remain visible. Locale resolution order is stored preference → `navigator.language` → `en`; region tags such as
`de-AT`, `pt-PT` and `zh-HK` are normalized to the closest supported locale.
