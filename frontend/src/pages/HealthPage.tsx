import { HealthCheckView } from '@/features/diagnostics/HealthCheckView';
import { PlatformDataDiagnosticsView } from '@/features/diagnostics/PlatformDataDiagnosticsView';
import { ProcessDiagnosticsView } from '@/features/diagnostics/ProcessDiagnosticsView';
import { WebViewDiagnosticsView } from '@/features/diagnostics/WebViewDiagnosticsView';

export default function HealthPage() {
  if (typeof window !== 'undefined') {
    const path = window.location.pathname;
    if (path.includes('process-diagnostics')) return <ProcessDiagnosticsView />;
    if (path.includes('webview-diagnostics')) return <WebViewDiagnosticsView />;
    if (path.includes('platform-data-diagnostics')) return <PlatformDataDiagnosticsView />;
  }
  return <HealthCheckView />;
}
