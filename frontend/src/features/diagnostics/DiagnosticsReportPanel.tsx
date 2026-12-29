import { useEffect, useRef, useState } from 'react';
import { Button, ErrorState, Skeleton } from '@/components/ui';
import type { DiagnosticsReport } from '@shared/domain/diagnostics';
import { formatDateTime } from '@/lib/utils';

export interface DiagnosticsReportPanelProps {
  report: DiagnosticsReport | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

type CopyState = 'idle' | 'copied' | 'failed';

export function DiagnosticsReportPanel({ report, loading, error, onRetry }: DiagnosticsReportPanelProps) {
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    },
    [],
  );

  const handleCopy = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report.text);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopyState('idle'), 2000);
  };

  const handleDownload = () => {
    if (!report) return;
    const blob = new Blob([report.text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `copilot-diagnostics-${report.generatedAt.replace(/[:.]/g, '-')}.txt`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (error && !report) {
    return <ErrorState title="Failed to load diagnostics" description={error} onRetry={onRetry} />;
  }

  if (loading && !report) {
    return (
      <div className="diag-report-loading" aria-busy="true" aria-label="Loading diagnostics report">
        <Skeleton height={16} width="40%" />
        <Skeleton height={12} width="90%" />
        <Skeleton height={12} width="80%" />
        <Skeleton height={12} width="85%" />
        <Skeleton height={12} width="70%" />
      </div>
    );
  }

  if (!report) {
    return <p className="diag-muted">No diagnostics report is available yet.</p>;
  }

  return (
    <div className="diag-report">
      <div className="diag-report-toolbar">
        <span className="diag-report-meta">
          Generated {formatDateTime(report.generatedAt)} · v{report.version}
          {report.truncated ? ' · truncated' : ''}
        </span>
        <div className="diag-report-actions">
          <Button size="sm" onClick={handleCopy} disabled={copyState !== 'idle'}>
            {copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : 'Copy report'}
          </Button>
          <Button size="sm" variant="primary" onClick={handleDownload}>
            Save report
          </Button>
        </div>
      </div>
      <pre className="diag-report-text" data-selectable="true">
        {report.text}
      </pre>
    </div>
  );
}
