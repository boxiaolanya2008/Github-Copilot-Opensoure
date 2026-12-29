# diagnostics feature

Health check and diagnostics views rebuilt from the original Copilot bundle. All values come from real backend runtime state (process, Node version, WebSocket connection count, probed Git/GitHub CLI/Copilot CLI, SQLite tables and row counts, configured model providers, GitHub sign-in state); failed probes are reported as not found instead of demo values.

- `HealthCheckView.tsx`: `/health` page (overview / auth / application / remote / environment / git / storage / database / logs / raw data).
- `ProcessDiagnosticsView.tsx` + `ProcessDiagnosticsPanel.tsx`: process diagnostics (`/process-diagnostics`) backed by real memory/CPU/system process counts.
- `WebViewDiagnosticsView.tsx` + `useWebViewDiagnostics.ts`: in-browser WebView performance diagnostics (`/webview-diagnostics`).
- `PlatformDataDiagnosticsView.tsx`: platform data shadow/cache diagnostics with item inspector and checks canary (`/platform-data-diagnostics`); reports the platform store as disabled when it is not present.
- `healthCheckReport.ts`: session health description helpers and the plain-text health report builder.
- `diagnosticsHooks.ts`: WebSocket snapshot hooks for process/platform-data diagnostics.
- `DiagnosticsSummaryCard.tsx`, `HealthCheckRows.tsx`, `ui.tsx`, `icons.tsx`: shared markup and controls matching the original class names.
- `diagnosticsSnapshot.ts`, `clipboard.ts`: snapshot save (`save_diagnostics_snapshot`) and clipboard helpers.
