# components/ui

Shared UI primitives reconstructed with the original Copilot bundle class strings and DOM structure, so the
original CSS in `frontend/src/styles/original/*.css` applies directly.

Import from the barrel:

```tsx
import { Button, IconButton, Input, Field, Dialog, Popover, Menu, MenuItem, Select, Tooltip, Badge, Avatar, Spinner, Skeleton, Tabs, Accordion } from '@/components/ui';
```

Modules: `Button` (variants default/primary/danger/emphasis/invisible/link), `Spinner` + `IconButton`,
`Input` + `SearchInput` + `Textarea`, `Field`, `Kbd`, `Dialog` + `ConfirmDialog`, `Tooltip`, `Popover` + `Menu`,
`Select`, `Badge` + `StatusBadge`, `Avatar`, `Skeleton*`, `Tabs`, `Accordion`.

Class provenance and the visual QA checklist live in `docs/research/40-visual-qa.md`; subsystem notes in
`docs/subsystems/40-visual-qa.md`. Do not add new design tokens or rewrite copy: every class comes from the
original chunk composition and every English label (`Loading`, `Close dialog`, `Clear search`, `(optional)`) is
the original bundle string. `components/feedback/**` (AlertDialog, EmptyState, ErrorState) is owned by redo-22.
