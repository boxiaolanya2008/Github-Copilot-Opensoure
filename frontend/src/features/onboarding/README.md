# features/onboarding

引导页视觉、状态与路由守卫模块：`WordReveal`（逐词淡入，对照 `WordReveal-BPjajTT6.js`）、`OnboardingWaveCanvas`（由 T01 维护，主题色经 `@/lib/cssColor` 探针解析）、
`HolographicMona`（全息描边徽章）、`StartupPermissionPrompt`（`permission-prompt` 结构）、`onboardingStore`
（持久化 `copilot-onboarding` v2 与 `copilot-rebuild.onboarded`，同步 `appStore` 与 `onboarding.completed` 设置）。

路由入口语义：
- `onboardingRouting.ts` 提供 `resolveOnboardingRedirect` / `isOnboardingResetRequested` / `isOnboardingEntryRequested`，对照原版 `App-CadoFbyw.js` 守卫。
- `OnboardingEntryRedirect.tsx` 为路由守卫组件，供 App 根层挂载（R2-07 接入）。
- `/onboarding?reset=1` 或 `/onboarding?force=1` 清空完成标记并强制从 `welcome` 开始；`?step=<name>` 直达指定步骤。

页面编排与各引导步骤在 `frontend/src/pages/OnboardingPage.tsx`；详细步骤、入口、持久化键与验证见 `docs/subsystems/45-auth-pages.md`。
