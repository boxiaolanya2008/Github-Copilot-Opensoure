# Router

Route table and sidebar navigation model.

- `routes.tsx` exports `AppRoutes`, the react-router-dom v6 `<Routes>` tree. `/onboarding` renders outside the
  `OnboardingGuard` layout; every other page is wrapped by the onboarding guard and the `NavigationProvider`,
  and unknown paths fall through to the navigation feature's `NotFoundView`.
- `nav.ts` exports `NAV_SECTIONS` (sidebar groups with labels, glyphs and search keywords) plus
  `isNavItemActive`, `findActiveNavItem` and `findNavItemByTo` helpers.

Page components live in `frontend/src/pages/*.tsx` with default exports. Interactive navigation behavior
(command palette, keybindings, breadcrumbs, deep links) lives in `frontend/src/features/navigation/`.
