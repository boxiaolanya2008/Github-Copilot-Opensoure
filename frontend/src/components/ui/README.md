# UI Primitives (`@/components/ui`)

Shared presentational component library for the reconstructed Copilot desktop frontend. Every component is
styled through the `ui-*` class names defined in `frontend/src/styles/components.css` and consumes the design
tokens in `frontend/src/styles/tokens.css`.

## Exports

| Component | Module | Purpose |
|---|---|---|
| `Button`, `IconButton` | `Button.tsx` | Actions with `default` / `primary` / `danger` / `ghost` / `outline` / `invisible` variants and `sm` / `md` / `lg` sizes |
| `Input`, `Textarea`, `Select`, `Field`, `Switch` | `Form.tsx` | Form controls with invalid state, hints, error messages and accessible labels |
| `Badge`, `Avatar`, `Spinner`, `Skeleton`, `Tooltip`, `Card` | `Display.tsx` | Status chips, identity avatars, loading placeholders and content containers |
| `PageHeader`, `SectionTitle` | `Layout.tsx` | Page and section headings with breadcrumb/description/action slots |
| `Banner`, `EmptyState`, `ErrorState` | `Feedback.tsx` | Inline notices and empty/error surfaces |
| `Dialog` | `Dialog.tsx` | Modal dialog with backdrop, sizes, Escape/backdrop dismissal and footer slot |
| `Tabs` | `Tabs.tsx` | Underline or pill tab bar |
| `Accordion` | `Accordion.tsx` | Collapsible item list (single or multiple open) |
| `DataTable` | `DataTable.tsx` | Generic typed table with loading, empty, selection and client-side sort states |
| `Menu` | `Menu.tsx` | Trigger-driven dropdown action menu |
| `Toast`, `ToastStack` | `Toast.tsx` | Auto-dismissing toast item and fixed stack |

All components accept `className` and forward relevant HTML attributes. Import everything from the barrel:

```tsx
import { Button, Dialog, EmptyState, PageHeader, Badge } from '@/components/ui';
```
