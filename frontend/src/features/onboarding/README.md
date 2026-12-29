# features/onboarding

引导页文案与视觉组件：`WordReveal`、`OnboardingWaveCanvas`、`HolographicMona`、`StartupPermissionPrompt`，以及 `onboardingStore`（持久化 `localStorage['copilot-rebuild.onboarded']` 与 `copilot-onboarding` 快照，并同步 `onboarding.completed` 设置）。

页面编排在 `frontend/src/pages/OnboardingPage.tsx`。
