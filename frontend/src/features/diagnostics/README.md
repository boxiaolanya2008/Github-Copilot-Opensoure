# diagnostics feature

Health check and diagnostics views rebuilt from the original Copilot bundle.

- `HealthCheckView.tsx`: `/health` page (overview / auth / application / remote / environment / git / storage / database / logs / raw data).
- `ProcessDiagnosticsView.tsx` + `ProcessDiagnosticsPanel.tsx`: CLI process diagnostics (`/process-diagnostics`).
- `WebViewDiagnosticsView.tsx` + `useWebViewDiagnostics.ts`: in-browser WebView performance diagnostics (`/webview-diagnostics`).
- `PlatformDataDiagnosticsView.tsx`: platform data shadow/cache diagnostics with item inspector and checks canary (`/platform-data-diagnostics`).
- `healthCheckReport.ts`: session health description helpers and the plain-text health report builder.
- `diagnosticsHooks.ts`: WebSocket snapshot hooks for process/platform-data diagnostics.
- `DiagnosticsSummaryCard.tsx`, `HealthCheckRows.tsx`, `ui.tsx`, `icons.tsx`: shared markup and controls matching the original class names.
- `diagnosticsSnapshot.ts`, `clipboard.ts`: snapshot save (`save_diagnostics_snapshot`) and clipboard helpers.
