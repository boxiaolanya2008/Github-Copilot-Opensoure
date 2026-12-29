# features/softwareFactories

Software factories route (`/software-factories/*`).

- `SoftwareFactoryView` renders the shared `CloudNotConnected` state: factory proposals depend on GitHub Cloud, which this local build does not reach; no fabricated improvement data is shown.

See `docs/subsystems/19-workflows.md`.
