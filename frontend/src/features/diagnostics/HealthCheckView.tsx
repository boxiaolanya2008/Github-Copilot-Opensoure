import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DIAGNOSTICS_COMMANDS, type HealthCheckResponse } from '@shared/domain/diagnostics';
import { wsInvoke } from '@/protocol/client';
import { showToast } from '@/stores/notificationStore';
import { CheckIcon, CopyIcon, RefreshIcon } from './icons';
import { IconButton, UiButton, copyValue } from './ui';
import {
  HealthComponentsGrid,
  HealthLogsSection,
  HealthRawDataSection,
  HealthSelectedSessionSection,
} from './HealthCheckSections';
import { buildHealthReportText, HEALTH_REPORT_LOG_LINES } from './healthCheckReport';

const LOCAL_PROTOCOL_VERSION = 'ahp/1.0';
const COPILOTD_PINNED_VERSION = '1.0.42';

export function HealthCheckView() {
  const sessionParam = useMemo(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('session');
  }, []);
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [appState, setAppState] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshCount, setRefreshCount] = useState(0);
  const [copiedAll, setCopiedAll] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const requestSeq = useRef(0);

  const load = useCallback(async (incrementRefresh: boolean) => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    try {
      const [nextHealth, nextAppState] = await Promise.all([
        wsInvoke<HealthCheckResponse>(DIAGNOSTICS_COMMANDS.getHealthcheck),
        wsInvoke<unknown>(DIAGNOSTICS_COMMANDS.getAppState).catch(() => null),
      ]);
      if (seq !== requestSeq.current) return;
      setHealth(nextHealth);
      setAppState(nextAppState);
      if (incrementRefresh) setRefreshCount((count) => count + 1);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
    return () => {
      requestSeq.current += 1;
    };
  }, [load]);

  const getReportText = useCallback(async () => {
    const logLines = await wsInvoke<string[]>(DIAGNOSTICS_COMMANDS.getAppLogs, { lines: HEALTH_REPORT_LOG_LINES }).catch(() => []);
    return buildHealthReportText({
      health,
      appState,
      remote: { localProtocolVersion: LOCAL_PROTOCOL_VERSION, copilotdPinnedVersion: COPILOTD_PINNED_VERSION },
      selectedSession: sessionParam ? { id: sessionParam, session: { id: sessionParam, executionLocation: 'local' }, result: null, error: null, isLoading: false } : null,
      logLines,
    });
  }, [health, appState, sessionParam]);

  const handleCheckAgain = useCallback(() => {
    void load(true);
  }, [load]);

  const handleCopyAll = useCallback(async () => {
    const text = await getReportText();
    await copyValue(
      text,
      () => {
        setCopiedAll(true);
        window.setTimeout(() => setCopiedAll(false), 1500);
      },
      "Couldn't copy the diagnostics snapshot.",
    );
  }, [getReportText]);

  const handleExport = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const text = await getReportText();
      const result = await wsInvoke<{ path: string }>(DIAGNOSTICS_COMMANDS.exportDiagnosticsZip, {
        diagnostics_text: text,
        pid: health?.runtime?.pid,
      });
      showToast({ title: 'Diagnostics exported', description: result?.path ?? '', type: 'success' });
    } catch (err) {
      showToast({ title: 'Export failed', description: String(err), type: 'error' });
    } finally {
      setExporting(false);
    }
  }, [exporting, getReportText, health]);

  const handleShareGist = useCallback(async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const text = await getReportText();
      const result = await wsInvoke<{ url: string }>(DIAGNOSTICS_COMMANDS.shareDiagnosticsGist, { diagnostics_text: text });
      const copied = await copyValue(result.url, undefined, "Couldn't copy the gist URL.");
      if (copied) showToast({ title: 'Copied gist URL to clipboard.', type: 'success' });
    } catch (err) {
      showToast({ title: 'Share failed', description: String(err), type: 'error' });
    } finally {
      setSharing(false);
    }
  }, [sharing, getReportText]);

  const jsonSnapshot = useMemo(() => (health ? JSON.stringify(health, null, 2) : ''), [health]);
  const busy = loading;

  return (
    <div data-testid="health-check-view" className="flex h-full flex-col overflow-hidden">
      <header
        className="flex h-11 shrink-0 items-center gap-2 pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]"
        aria-label="Health check"
      >
        <h1 className="text-body-medium font-medium text-default">Health check</h1>
        <div className="h-full min-w-0 flex-1" data-tauri-drag-region="deep" />
        <div className="flex items-center gap-2">
          <IconButton
            icon={<RefreshIcon size={16} />}
            aria-label="Check again"
            loading={busy}
            disabled={busy}
            onClick={handleCheckAgain}
            data-testid="diagnostics-refresh"
          />
          <div className="inline-flex items-stretch">
            <UiButton
              size="small"
              variant="default"
              onClick={() => void handleCopyAll()}
              data-testid="diagnostics-copy-all"
              leadingVisual={copiedAll ? <CheckIcon size={16} className="text-success" /> : <CopyIcon size={16} />}
            >
              Copy all
            </UiButton>
          </div>
          <UiButton
            size="small"
            variant="default"
            onClick={() => void handleExport()}
            disabled={exporting}
            aria-busy={exporting || undefined}
          >
            {exporting ? 'Exporting…' : 'Export'}
          </UiButton>
          <UiButton
            size="small"
            variant="default"
            onClick={() => void handleShareGist()}
            disabled={sharing}
            aria-busy={sharing || undefined}
          >
            {sharing ? 'Sharing…' : 'Share as gist'}
          </UiButton>
        </div>
      </header>
      <div className="relative min-h-0 flex-1">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-[linear-gradient(to_bottom,var(--background-color-default),transparent)]" />
        <div className="@container h-full overflow-y-auto px-6 pt-8 pb-16 outline-none">
          {loading && !health ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16">
              <span className="size-5 animate-spin rounded-full border-2 border-muted border-t-default" aria-hidden="true" />
              <p className="text-body-ui text-muted">Fetching diagnostics…</p>
            </div>
          ) : error && !health ? (
            <div className="mx-auto max-w-md">
              <div role="alert" className="flex flex-col items-center gap-4 rounded-medium border border-danger-muted bg-danger-muted/10 p-6 text-center">
                <p className="text-body-ui font-medium text-default">Failed to load diagnostics</p>
                <p className="text-body-small text-muted" data-selectable="true">
                  {error}
                </p>
                <p className="text-body-small text-muted">
                  You can still view application logs below and use Export to save them.
                </p>
                <UiButton size="small" variant="primary" onClick={handleCheckAgain}>
                  Try again
                </UiButton>
              </div>
            </div>
          ) : health ? (
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-12">
              {error ? (
                <div role="presentation" className="rounded-medium border border-danger-muted bg-danger-muted px-3 py-2">
                  <div className="flex flex-col gap-1">
                    <p className="font-medium">
                      {loading
                        ? "Couldn't refresh diagnostics. Showing the previous results while checking again."
                        : "Couldn't refresh diagnostics. Showing the previous results. Check again to retry."}
                    </p>
                    <p className="text-body-small text-muted" data-selectable="true">
                      {error}
                    </p>
                  </div>
                </div>
              ) : null}
              {sessionParam ? (
                <HealthSelectedSessionSection
                  sessionId={sessionParam}
                  session={{ id: sessionParam, executionLocation: 'local' }}
                  result={null}
                  error={null}
                  isLoading={false}
                />
              ) : null}
              <HealthComponentsGrid
                health={health}
                appState={appState}
                remote={{ localProtocolVersion: LOCAL_PROTOCOL_VERSION, copilotdPinnedVersion: COPILOTD_PINNED_VERSION }}
              />
            </div>
          ) : null}
          <div className="mx-auto mt-12 flex w-full max-w-2xl flex-col gap-12">
            <HealthLogsSection refreshKey={refreshCount} />
            {health ? <HealthRawDataSection jsonSnapshot={jsonSnapshot} getCopyText={getReportText} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default HealthCheckView;
