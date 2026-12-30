# i18n

英文界面文案目录与轻量翻译/格式化基础设施。默认语言 `en`；`zh-CN` 仅为可选外层 overlay（空，回退 en，不伪造翻译）。

- `catalog.ts`：1295 条英文文案（第七轮 R7-10 新增 `loginPersist`（4 条）、`accountMenu`（4 条）、`composerControls`（7 条）、`systemPrompt`（3 条）、`worktree`（7 条）五个分组并在 `conversation` 增补 3 条，其中 21 条逐字来自 bundle、7 条为 GitHub 风格英文并在 `docs/research/27-i18n.md` §14 注明；第六轮 R6-16 在 `workspace` 增补 30 条、`sidebar` 增补 34 条、`newSession` 增补 11 条，并新增 `mode`（21 条）、`context`（29 条）、`sse`（25 条）三个分组，均逐字来自 bundle；`modelProviders` / `experiments` / `settings` / `auth` / `signIn` / `getStarted` / `cloud` 已逐字对照原版 bundle 校验，`cloudAuth` 为新增云端浏览器登录流程的 GitHub 风格文案；第三轮 R3-13 在 `signIn` 增补 20 条浏览器 OAuth / 配置状态文案，`workspace` 增补 3 条，新增 `folderPicker`（8 条）与 `newSession`（9 条）分组；第四轮 R4-27 新增 `conversation`（232 条）对话区/工具卡片文案，逐字提取自原版 `Conversation-DTjFx5aJ.js`、`ConversationLoadingRow-DKNSjd_p.js`、`ConversationLoadingIndicator-DrloV1An.js`、`useConversationTaskOpener-Bff7rtj7.js`、`useWebSocketTransport-B_zITPWP.js`、`ChatSessionShell-DQaf0MOT.js`、`mcpElicitation-DL28TcbS.js`、`StartupPermissionPrompt-B3VSX06M.js`、`sessionDisclosure-CTf4nkfc.js` 等 chunk；第五轮 R5-18 新增 `slashMenu`（72 条）、`toolCard`（52 条）、`desktop`（31 条），主要来自 `composer-DIv7Hazy.js`、`App-CadoFbyw.js`、`useConversationTaskOpener-Bff7rtj7.js`、`Conversation-DTjFx5aJ.js`、`useWebSocketTransport-B_zITPWP.js`、`autocomplete-DlcKLosG.js`、`DirectoryPickerTree-BA7qbKns.js`），按 `shell`、`sidebar`、`session`、`conversation`、`composer`、`settings`、`pullRequest`、`issue`、`auth`、`signIn`、`cloudAuth`、`getStarted`、`cloud`、`modelProviders`、`workspace`、`folderPicker`、`newSession`、`rightPanel`、`experiments`、`emptyStates`、`slashMenu`、`toolCard`、`desktop`、`mode`、`context`、`sse`、`loginPersist`、`accountMenu`、`composerControls`、`systemPrompt`、`worktree` 分组；`catalogSources` 标注每组对应的界面源码目录。
- `localeStore.ts`：`createStore` 管理的 locale 状态。
- `locales/{en,zh-CN}.ts`：语言表（zh-CN 为空 overlay，不自行翻译）。
- `format.ts`：`formatRelativeTime` / `formatDateTime` / `abbreviateNumber` / `formatNumber` / `formatDuration`。
- 对外入口统一为 `@/lib/i18n`（`t`、`useTranslation`、`getLocale`、`setLocale` 及格式化函数）。

详见 `docs/subsystems/27-i18n.md` 与 `docs/research/27-i18n.md`。
