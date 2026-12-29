import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, ErrorState, PageHeader, SectionTitle, Skeleton, Tabs } from '@/components/ui';
import {
  DASHBOARD_TABS,
  isDashboardTabId,
  type DashboardTabId,
  type HealthSnapshot,
  type UpdateCheckResult,
  type YearInReviewStats,
} from '@shared/domain/diagnostics';
import {
  HealthChecksList,
  HealthComponentsGrid,
  UpdateStatusCard,
  useRpcQuery,
} from '@/features/diagnostics';
import { YearInReviewView } from '@/features/yearInReview';
import { ProductUpdateSlides } from '@/features/productUpdates';
import { formatDateTime } from '@/lib/utils';
import '@/features/diagnostics/dashboard.css';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <article className="dash-stat-card">
      <span className="dash-stat-label">{label}</span>
      <span className="dash-stat-value">{value}</span>
      {hint && <span className="dash-stat-hint">{hint}</span>}
    </article>
  );
}

function MonthlyChart({ stats }: { stats: YearInReviewStats }) {
  const maxMonth = Math.max(1, ...stats.sessionsByMonth.map((entry) => entry.count));
  return (
    <section className="dash-panel">
      <div className="dash-panel-header">
        <h3 className="dash-panel-title">Sessions by month</h3>
        <span className="dash-panel-meta">{stats.year}</span>
      </div>
      <div className="dash-chart" role="img" aria-label={`Sessions by month for ${stats.year}`}>
        {stats.sessionsByMonth.map((entry) => (
          <div key={entry.month} className="dash-chart-column">
            <span className="dash-chart-value">{entry.count > 0 ? entry.count : ''}</span>
            <div className="dash-chart-track">
              <div
                className="dash-chart-bar"
                style={{ height: `${Math.round((entry.count / maxMonth) * 100)}%` }}
                title={`${MONTH_SHORT[entry.month - 1]}: ${entry.count} sessions`}
              />
            </div>
            <span className="dash-chart-label">{MONTH_SHORT[entry.month - 1]}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function DashboardOverview({
  stats,
  health,
  updates,
}: {
  stats: YearInReviewStats;
  health: HealthSnapshot | null;
  updates: UpdateCheckResult | null;
}) {
  return (
    <div className="dash-overview">
      <div className="dash-stat-grid">
        <StatCard label="Sessions started" value={stats.sessions.toLocaleString()} hint={`In ${stats.year}`} />
        <StatCard label="Active days" value={stats.daysWithSessions.toLocaleString()} hint={`Longest streak: ${stats.longestStreak}`} />
        <StatCard label="Repositories" value={stats.repositoryCount.toLocaleString()} hint="Touched this year" />
        <StatCard label="Pull requests" value={stats.pullRequestCount.toLocaleString()} hint={`${stats.mergedPullRequestCount} merged`} />
        <StatCard label="Commits" value={stats.commitCount.toLocaleString()} hint="Recorded this year" />
        <StatCard label="Messages" value={stats.messageCount.toLocaleString()} hint="Conversation turns" />
      </div>

      <div className="dash-columns">
        <MonthlyChart stats={stats} />

        <section className="dash-panel">
          <div className="dash-panel-header">
            <h3 className="dash-panel-title">Most-used repositories</h3>
            <span className="dash-panel-meta">Top {Math.min(stats.repositories.length, 5)}</span>
          </div>
          {stats.repositories.length === 0 ? (
            <p className="dash-muted">Sessions weren&apos;t linked to repositories yet.</p>
          ) : (
            <ul className="dash-list">
              {stats.repositories.map((repo) => (
                <li key={repo.name} className="dash-list-row">
                  <span className="dash-list-name">{repo.name}</span>
                  <span className="dash-list-count">{repo.sessions.toLocaleString()} sessions</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="dash-columns">
        <section className="dash-panel">
          <div className="dash-panel-header">
            <h3 className="dash-panel-title">Top models</h3>
            <span className="dash-panel-meta">By sessions</span>
          </div>
          {stats.models.length === 0 ? (
            <p className="dash-muted">No saved model data for this year.</p>
          ) : (
            <ol className="dash-list">
              {stats.models.map((model, index) => (
                <li key={model.name} className="dash-list-row">
                  <span className="dash-list-index">{index + 1}</span>
                  <span className="dash-list-name">{model.name}</span>
                  <span className="dash-list-count">{model.sessions.toLocaleString()} sessions</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="dash-panel">
          <div className="dash-panel-header">
            <h3 className="dash-panel-title">Health summary</h3>
            {health && (
              <Badge tone={health.status === 'ok' ? 'success' : 'warning'} dot>
                {health.status === 'ok' ? 'Healthy' : 'Degraded'}
              </Badge>
            )}
          </div>
          {health ? (
            <>
              <p className="dash-health-line">
                {health.components.filter((component) => component.status === 'ok').length} of {health.components.length}{' '}
                components healthy · checked {formatDateTime(health.generatedAt)}
              </p>
              <HealthComponentsGrid components={health.components} />
            </>
          ) : (
            <p className="dash-muted">Health status is not available.</p>
          )}
          {updates && (
            <p className="dash-health-line">
              {updates.available
                ? `Update v${updates.latestVersion} is available (installed v${updates.currentVersion}).`
                : `Up to date on v${updates.currentVersion}.`}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function DashboardHealthTab() {
  const health = useRpcQuery<HealthSnapshot>('diagnostics.health');
  const updates = useRpcQuery<UpdateCheckResult>('updates.check');

  if (health.loading && !health.data) {
    return (
      <div className="dash-loading" aria-busy="true" aria-label="Loading health">
        <Skeleton height={120} />
        <Skeleton height={120} />
      </div>
    );
  }

  if (health.error && !health.data) {
    return <ErrorState title="Failed to load diagnostics" description={health.error} onRetry={health.refresh} />;
  }

  if (!health.data) return null;

  return (
    <div className="dash-health">
      <section className="dash-panel">
        <div className="dash-panel-header">
          <h3 className="dash-panel-title">Components</h3>
          <Badge tone={health.data.status === 'ok' ? 'success' : 'warning'} dot>
            {health.data.status === 'ok' ? 'Healthy' : 'Degraded'}
          </Badge>
        </div>
        <HealthComponentsGrid components={health.data.components} />
      </section>

      <section className="dash-panel">
        <div className="dash-panel-header">
          <h3 className="dash-panel-title">Checks</h3>
          <Button size="sm" onClick={health.refresh} disabled={health.refreshing}>
            {health.refreshing ? 'Checking…' : 'Re-run checks'}
          </Button>
        </div>
        <HealthChecksList checks={health.data.checks} />
      </section>

      {updates.data && <UpdateStatusCard update={updates.data} />}
    </div>
  );
}

export default function DashboardPage() {
  const params = useParams<{ dashboardTabId?: string }>();
  const navigate = useNavigate();
  const activeTab: DashboardTabId = isDashboardTabId(params.dashboardTabId) ? params.dashboardTabId : 'overview';
  const year = new Date().getFullYear();

  const [updatesOpen, setUpdatesOpen] = useState(false);
  const statsQuery = useRpcQuery<YearInReviewStats>('yearInReview.get', { year }, activeTab === 'overview');
  const healthQuery = useRpcQuery<HealthSnapshot>('diagnostics.health', undefined, activeTab === 'overview');
  const updatesQuery = useRpcQuery<UpdateCheckResult>('updates.check', undefined, activeTab === 'overview');

  useEffect(() => {
    if (params.dashboardTabId !== undefined && !isDashboardTabId(params.dashboardTabId)) {
      navigate('/dashboards/overview', { replace: true });
    }
  }, [params.dashboardTabId, navigate]);

  const handleTabChange = (id: string) => {
    navigate(`/dashboards/${id}`);
  };

  const refreshOverview = () => {
    statsQuery.refresh();
    healthQuery.refresh();
    updatesQuery.refresh();
  };

  const stats = statsQuery.data;

  return (
    <div className="dash-page">
      <PageHeader
        title="Dashboard"
        subtitle="Activity, health, and highlights across your workspace."
        actions={
          <div className="dash-actions">
            <Button size="sm" onClick={() => setUpdatesOpen(true)}>
              What&apos;s new
            </Button>
            <Button size="sm" variant="primary" onClick={refreshOverview} disabled={statsQuery.refreshing}>
              {statsQuery.refreshing ? 'Refreshing…' : 'Refresh'}
            </Button>
          </div>
        }
      />

      <Tabs
        items={DASHBOARD_TABS.map((tab) => ({ id: tab.id, label: tab.label }))}
        value={activeTab}
        onChange={handleTabChange}
        ariaLabel="Dashboard views"
      />

      {activeTab === 'overview' && (
        <>
          {statsQuery.loading && !stats && (
            <div className="dash-loading" aria-busy="true" aria-label="Loading dashboard">
              <div className="dash-stat-grid">
                {Array.from({ length: 6 }, (_, index) => (
                  <Skeleton key={index} height={92} />
                ))}
              </div>
              <Skeleton height={200} />
            </div>
          )}
          {statsQuery.error && !stats && (
            <ErrorState title="Failed to load dashboard" description={statsQuery.error} onRetry={refreshOverview} />
          )}
          {stats && (
            <DashboardOverview stats={stats} health={healthQuery.data} updates={updatesQuery.data} />
          )}
        </>
      )}

      {activeTab === 'recap' && (
        <section className="dash-panel dash-recap">
          <YearInReviewView year={year} />
        </section>
      )}

      {activeTab === 'health' && <DashboardHealthTab />}

      <ProductUpdateSlides open={updatesOpen} onOpenChange={setUpdatesOpen} />
    </div>
  );
}
