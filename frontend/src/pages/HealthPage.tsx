import { useState } from 'react';
import { Badge, Banner, Button, ErrorState, PageHeader, SectionTitle, Skeleton, Tabs } from '@/components/ui';
import type { DiagnosticsReport, HealthSnapshot, UpdateCheckResult } from '@shared/domain/diagnostics';
import {
  DiagnosticsReportPanel,
  DiagnosticsSummaryCard,
  DiagnosticsSummaryRow,
  HealthChecksList,
  HealthComponentsGrid,
  UpdateStatusCard,
  useRpcQuery,
} from '@/features/diagnostics';
import { formatDateTime } from '@/lib/utils';
import '@/features/diagnostics/diagnostics.css';

type HealthTabId = 'overview' | 'report' | 'updates';

const HEALTH_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'report', label: 'Diagnostics report' },
  { id: 'updates', label: 'Updates' },
];

export function formatUptime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  if (minutes > 0 || hours > 0 || days > 0) parts.push(`${minutes}m`);
  if (parts.length === 0) parts.push(`${seconds}s`);
  return parts.join(' ');
}

function HealthOverview({ health }: { health: HealthSnapshot }) {
  const healthyCount = health.components.filter((component) => component.status === 'ok').length;
  const warningCount = health.components.filter((component) => component.status === 'degraded').length;
  const errorCount = health.components.filter((component) => component.status === 'error').length;
  return (
    <div className="health-overview">
      <Banner
        tone={health.status === 'ok' ? 'success' : 'warning'}
        title={health.status === 'ok' ? 'All systems operational' : 'Some components need attention'}
      >
        {health.status === 'ok'
          ? 'Every component reported healthy on the latest check.'
          : 'One or more checks reported warnings or errors. Review the details below.'}
      </Banner>

      <div className="health-summary-grid">
        <DiagnosticsSummaryCard title="Snapshot">
          <DiagnosticsSummaryRow label="Status" value={health.status === 'ok' ? 'Healthy' : 'Degraded'} />
          <DiagnosticsSummaryRow label="Version" value={`v${health.version}`} />
          <DiagnosticsSummaryRow label="Uptime" value={formatUptime(health.uptimeSec)} />
          <DiagnosticsSummaryRow label="Generated" value={formatDateTime(health.generatedAt)} />
        </DiagnosticsSummaryCard>
        <DiagnosticsSummaryCard title="Components">
          <DiagnosticsSummaryRow label="Healthy" value={healthyCount} />
          <DiagnosticsSummaryRow label="Degraded" value={warningCount} />
          <DiagnosticsSummaryRow label="Errors" value={errorCount} />
        </DiagnosticsSummaryCard>
      </div>

      <section className="health-section">
        <SectionTitle title="Components" description="Services and storage backing this workspace." />
        <HealthComponentsGrid components={health.components} />
      </section>

      <section className="health-section">
        <SectionTitle
          title="Checks"
          description="Environment, database integrity, schema, and account checks."
          actions={<Badge tone={health.status === 'ok' ? 'success' : 'warning'}>{health.checks.length} checks</Badge>}
        />
        <HealthChecksList checks={health.checks} />
      </section>
    </div>
  );
}

export default function HealthPage() {
  const [tab, setTab] = useState<HealthTabId>('overview');
  const health = useRpcQuery<HealthSnapshot>('diagnostics.health');
  const report = useRpcQuery<DiagnosticsReport>('diagnostics.report');
  const updates = useRpcQuery<UpdateCheckResult>('updates.check');

  const refreshing = health.refreshing || report.refreshing || updates.refreshing;

  const refreshAll = () => {
    health.refresh();
    report.refresh();
    updates.refresh();
  };

  const lastChecked = health.data?.generatedAt ?? queryLastSuccess(report.data?.generatedAt, updates.data?.checkedAt);

  return (
    <div className="health-page">
      <PageHeader
        title="Health check"
        subtitle="System health checks and status."
        actions={
          <div className="health-page-actions">
            {lastChecked && <span className="health-last-checked">Last successful check: {formatDateTime(lastChecked)}</span>}
            <Button variant="primary" size="sm" onClick={refreshAll} disabled={refreshing}>
              {refreshing ? 'Checking…' : 'Check again'}
            </Button>
          </div>
        }
      />

      <Tabs items={HEALTH_TABS} value={tab} onChange={(id) => setTab(id as HealthTabId)} ariaLabel="Health check sections" />

      {health.error && health.data && (
        <Banner
          tone="warning"
          title="Couldn't refresh diagnostics"
          actions={
            <Button size="sm" onClick={refreshAll}>
              Check again
            </Button>
          }
        >
          Showing the previous results while checking again.
        </Banner>
      )}

      {tab === 'overview' && (
        <>
          {health.loading && !health.data && (
            <div className="health-loading" aria-busy="true" aria-label="Loading health check">
              <Skeleton height={44} />
              <div className="health-summary-grid">
                <Skeleton height={140} />
                <Skeleton height={140} />
              </div>
              <Skeleton height={120} />
            </div>
          )}
          {health.error && !health.data && (
            <ErrorState
              title="Failed to load diagnostics"
              description={health.error}
              onRetry={refreshAll}
              retryLabel="Check again"
            />
          )}
          {health.data && <HealthOverview health={health.data} />}
        </>
      )}

      {tab === 'report' && (
        <section className="health-section">
          <SectionTitle title="Diagnostics report" description="A copyable snapshot of runtime, database, and health data." />
          <DiagnosticsReportPanel
            report={report.data}
            loading={report.loading}
            error={report.error}
            onRetry={report.refresh}
          />
        </section>
      )}

      {tab === 'updates' && (
        <section className="health-section">
          {updates.loading && !updates.data && (
            <div className="health-loading" aria-busy="true" aria-label="Checking for updates">
              <Skeleton height={120} />
            </div>
          )}
          {updates.error && !updates.data && (
            <ErrorState title="Couldn't check for updates" description={updates.error} onRetry={updates.refresh} />
          )}
          {updates.data && <UpdateStatusCard update={updates.data} />}
        </section>
      )}
    </div>
  );
}

function queryLastSuccess(...candidates: Array<string | undefined>): string | undefined {
  return candidates.filter((value): value is string => typeof value === 'string').sort().at(-1);
}
