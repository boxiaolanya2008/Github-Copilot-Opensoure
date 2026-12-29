# Navigation feature

Routing support for the reconstructed Copilot desktop frontend: guarded navigation, command palette,
keybindings, breadcrumbs, deep-link builders and F6 landmark focus movement.

| File | Responsibility |
|---|---|
| `NavigationProvider.tsx` | Mounts global command handlers, shortcut listeners and the command palette inside the route tree |
| `CommandPalette.tsx` | Ctrl/Cmd+K palette aggregating navigation, commands, sessions and repositories |
| `commandRegistry.ts` | Runtime registry of command handlers keyed by command id |
| `shortcutCommands.ts` | Command definitions with default keybindings |
| `keybindingsStore.ts` | Keybinding overrides persisted to `localStorage` (`copilot-rebuild.keybindings`) |
| `useCommandShortcuts.ts` | Global keydown listener dispatching matching commands |
| `GuardedNavigate.tsx` | Self-redirect protection plus `OnboardingGuard` for un-onboarded visitors |
| `onboarding.ts` | Onboarding flag (`copilot-rebuild.onboarded` / `bootstrap.onboarding.completed`) |
| `Breadcrumbs.tsx` | Breadcrumb primitives and path-derived trail |
| `NotFoundView.tsx` | 404 fallback rendered by `router/routes.tsx` |
| `AppOutletContext.tsx` | Shared app services (invoke, navigate, open command palette) |
| `f6Nav.ts` | `data-f6-nav` landmark focus cycling and focus ring overlay |
| `navigationUiStore.ts` | Sidebar visibility store (`copilot-rebuild.sidebarVisible`) |
| `paths.ts` | Deep-link URL builders mirrored from the source bundles |
| `recentRepositories.ts` | Recently visited `/:owner/:repo` paths persisted locally |
| `menuShortcutClaims.ts` | Menu-scoped shortcut claim routing |
| `workflowNavigation.ts` | Workflow run target navigation and reason labels |
| `activeAgentWorkspaces.ts` | Active agent workspace summaries derived from sessions |
| `navigation.css` | Scoped styles for palette, breadcrumbs, error state and F6 focus ring |

```ts
import { useNavigationUi, Breadcrumbs, useBreadcrumbs, repositoryPath } from '@/features/navigation';
```
