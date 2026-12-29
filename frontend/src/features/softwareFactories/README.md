# features/softwareFactories

Software factories route (`/software-factories/*`).

- `SoftwareFactoryView` — gated by `CloudConnectionGate` (signed-out users get the sign-in prompt linking to `/sign-in`). Lists factories from `useCloudStore` (`factories`, `loadFactories`, `createFactory`), with loading, error + Retry, and empty states. Header exposes Refresh and New factory. Selecting a card navigates to `/software-factories/:factoryId`.
- `FactoryCard` — factory card showing name, repository (`owner/name`), status badge (`Enabled` / `Paused` / `Running`), description, latest run and updated time, with Open factory, Run and Stop actions.
- `FactoryDialog` — New software factory modal: name, repository owner/name, description, inline validation and submit error; calls `createFactory`.
- `FactoryDetailView` — `/software-factories/:factoryId` detail: breadcrumb, repo, description, Run/Stop, metadata (status, repository, current revision, factory ID, created/updated) and recent runs.
- Run calls `cloud_start_workflow_run` (`workflow_id`/`factory_id`), Stop calls `cloud_stop_factory` (`factory_id`/`run_id`); failures surface inline next to the factory.

Cloud connection comes from `@/stores/cloudStore` and `CloudConnectionGate` from `@/features/cloud` (R2-14 / R2-09).

See `docs/subsystems/19-workflows.md`.
