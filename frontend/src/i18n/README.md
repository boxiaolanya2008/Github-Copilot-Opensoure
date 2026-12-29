# i18n

原版英文文案目录与轻量翻译/格式化基础设施。默认语言 `en`；`zh-CN` 仅为可选外层 overlay（空，回退 en）。

- `catalog.ts`：761 条逐字抽取自原版 bundle 的界面文案，按 `shell` / `sidebar` / `session` / `composer` / `settings` / `pullRequest` / `issue` 分组，`catalogSources` 标注来源 chunk。
- `localeStore.ts`：`createStore` 管理的 locale 状态。
- `locales/{en,zh-CN}.ts`：语言表（zh-CN 为空 overlay，不自行翻译）。
- `format.ts`：`formatRelativeTime` / `formatDateTime` / `abbreviateNumber` / `formatNumber` / `formatDuration`。
- 对外入口统一为 `@/lib/i18n`（`t`、`useTranslation`、`getLocale`、`setLocale` 及格式化函数）。

详见 `docs/subsystems/27-i18n.md` 与 `docs/research/27-i18n.md`。
