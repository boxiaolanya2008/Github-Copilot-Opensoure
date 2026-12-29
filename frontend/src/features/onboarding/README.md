# features/onboarding

引导页视觉与状态组件：`WordReveal`（逐词淡入，对照 `WordReveal-BPjajTT6.js`）、`OnboardingWaveCanvas`（由 T01 维护）、
`HolographicMona`（全息描边徽章）、`StartupPermissionPrompt`（`permission-prompt` 结构）、`onboardingStore`
（持久化 `copilot-onboarding` v2 与 `copilot-rebuild.onboarded`，并同步 `onboarding.completed` 设置）。

页面编排与各引导步骤在 `frontend/src/pages/OnboardingPage.tsx`。
