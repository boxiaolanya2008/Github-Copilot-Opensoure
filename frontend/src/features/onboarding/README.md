# features/onboarding

First-run onboarding experience: welcome, enterprise host entry, device-code sign-in, repository selection, and
completion. The page that composes these steps is `frontend/src/pages/OnboardingPage.tsx`.

## Files

| File | Responsibility |
|---|---|
| `OnboardingProgress.tsx` | Stepper (Welcome / Sign in / Repositories / Ready). |
| `OnboardingWelcomeStep.tsx` | Sign-in CTAs for GitHub.com, Enterprise Cloud, Enterprise Server, and continue-as-active-account. |
| `OnboardingEnterpriseStep.tsx` | Enterprise host kind tabs and validated address entry. |
| `OnboardingSignInStep.tsx` | Device-code authorization state machine (expiry, browser handoff, simulated confirmation, retry). |
| `OnboardingRepositoriesStep.tsx` | Suggested repository picker with search, selection summary, skip. |
| `OnboardingCompleteStep.tsx` | Setup summary and finish action. |
| `WordReveal.tsx` | Word-by-word headline reveal with reduced-motion fallback. |
| `GitHubTitleText.tsx` | Inline title renderer for URLs, `code`, and `:emoji:` tokens. |
| `HolographicMona.tsx` | Animated holographic GitHub mark used in hero and completion views. |
| `OnboardingWaveCanvas.tsx` | CSS/SVG stand-in for the original WebGL invertocat wave animation. |
| `sampleRepositories.ts` | Curated suggested repositories shown when picking repositories. |
| `onboarding.css` | All `onboarding-*` class names. |

State comes from `frontend/src/stores/accountStore.ts`; completion is persisted to
`localStorage['copilot-rebuild.onboarded']` and the `onboarding.completed` setting.
