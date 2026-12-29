# features/cloud

Shared cloud UI building blocks consumed by cloud pages (projects, workflows, takeoff, dreaming, factories). The data and connection state live in `frontend/src/stores/cloudStore.ts`; these components only render it.

## Components

- `CloudConnectionGate` — reads `cloudStore` status. `unknown` triggers `refreshStatus()` and shows `CloudLoading`; `signed_out` shows the "Not connected" prompt with a `Sign in` link to `/sign-in`; `error` shows `CloudError` with `Retry` and `Sign in`; `signed_in` renders `children`.
- `CloudLoading` — centered spinner with label (`role="status"`).
- `CloudError` — centered error state with optional `Retry` button and extra actions (`role="alert"`).
- `CloudEmptyState` — centered empty state with title, optional description, icon and action.
- `CloudCard` — bordered surface card (`rounded-large border border-default bg-default`) with `padding`, `interactive` and `selected` props.

All components are exported from `features/cloud/index.ts` and use utility/surface classes from the original CSS bundle.

## Usage

```tsx
import { CloudConnectionGate, CloudEmptyState, CloudCard } from '@/features/cloud';
import { useCloudStore, loadProjects } from '@/stores/cloudStore';

<CloudConnectionGate title="Cloud Projects">
  <CloudProjectsContent />
</CloudConnectionGate>
```

`cloudStore` actions: `refreshStatus`, `completeAuth(ticket, state?)` (forwards `state` to `cloud_auth_complete`; older callers may omit it), `refreshMe`, `logout`, `loadProjects`, `createProject`, `loadWorkflows`, `startWorkflowRun`, `loadTakeoff`, `loadDreams`, `startDream`, `loadFactories`, `createFactory`, plus `clearCloudError`, `resetCloudStore` and `bindCloudEvents`. Every action records failures in `state.error` and leaves the UI usable.

See `docs/research/43-cloud-auth.md` and `docs/subsystems/43-cloud-auth.md`.
