import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { cx } from '@/lib/utils';
import {
  SECURITY_SEVERITY_META,
  SECURITY_SEVERITY_ORDER,
  SECURITY_SOURCES,
  SECURITY_STATE_LABELS,
  type SecurityAlert,
  type SecurityAlertState,
  type SecuritySeverity,
  type SecuritySourceId,
} from './types';
import {
  createDemoSecurityAlerts,
  filterAlerts,
  readSourceToggles,
  severityCounts,
  writeSourceToggles,
} from './securityData';
import { SecuritySourceCard } from './SecuritySourceCard';
import { SecurityAlertList } from './SecurityAlertList';
import './security.css';

type SecurityRouteParams = {
  owner?: string;
  repo?: string;
};

type SourceFilter = 'all' | SecuritySourceId;

const DEFAULT_ALERT_REPO = 'octocat/hello-world';

const STATE_FILTER_OPTIONS: Array<SecurityAlertState | 'all'> = ['open', 'dismissed', 'fixed', 'all'];

function stateFilterLabel(value: SecurityAlertState | 'all'): string {
  return value === 'all' ? 'All states' : SECURITY_STATE_LABELS[value];
}

export function SecurityPageView() {
  const params = useParams<SecurityRouteParams>();
  const owner = params.owner ?? undefined;
  const repo = params.repo ?? undefined;
  const repoSlug = owner && repo ? `${owner}/${repo}` : null;
  const alertRepo = repoSlug ?? DEFAULT_ALERT_REPO;

  const seedAlerts = useMemo(() => createDemoSecurityAlerts(alertRepo), [alertRepo]);
  const [stateOverrides, setStateOverrides] = useState<Record<string, SecurityAlertState>>({});
  const [toggles, setToggles] = useState(() => readSourceToggles());
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | SecuritySeverity>('all');
  const [stateFilter, setStateFilter] = useState<SecurityAlertState | 'all'>('open');
  const [query, setQuery] = useState('');

  useEffect(() => {
    setStateOverrides({});
    setSourceFilter('all');
  }, [alertRepo]);

  const alerts = useMemo<SecurityAlert[]>(
    () =>
      seedAlerts.map((alert) => {
        const override = stateOverrides[alert.id];
        return override && override !== alert.state ? { ...alert, state: override } : alert;
      }),
    [seedAlerts, stateOverrides],
  );

  const setSourceEnabled = useCallback((source: SecuritySourceId, enabled: boolean) => {
    setToggles((current) => {
      const next = { ...current, [source]: enabled };
      writeSourceToggles(next);
      return next;
    });
  }, []);

  const handleStateChange = useCallback((alertId: string, nextState: SecurityAlertState) => {
    setStateOverrides((current) => ({ ...current, [alertId]: nextState }));
  }, []);

  const enabledAlerts = useMemo(() => alerts.filter((alert) => toggles[alert.source]), [alerts, toggles]);
  const openAlerts = useMemo(() => enabledAlerts.filter((alert) => alert.state === 'open'), [enabledAlerts]);
  const openSeverityCounts = useMemo(() => severityCounts(openAlerts), [openAlerts]);

  const sourceTabCounts = useMemo(() => {
    const counts: Record<SourceFilter, number> = {
      all: openAlerts.length,
      dependabot: 0,
      'code-scanning': 0,
      'secret-scanning': 0,
    };
    for (const alert of openAlerts) counts[alert.source] += 1;
    return counts;
  }, [openAlerts]);

  const visibleAlerts = useMemo(
    () =>
      filterAlerts(enabledAlerts, {
        source: sourceFilter,
        severity: severityFilter,
        state: stateFilter,
        query,
      }),
    [enabledAlerts, sourceFilter, severityFilter, stateFilter, query],
  );

  const hasActiveFilters =
    sourceFilter !== 'all' || severityFilter !== 'all' || stateFilter !== 'open' || query.trim().length > 0;

  const resetFilters = (): void => {
    setSourceFilter('all');
    setSeverityFilter('all');
    setStateFilter('open');
    setQuery('');
  };

  const sourceTabs: Array<{ id: SourceFilter; label: string }> = [
    { id: 'all', label: 'All' },
    ...SECURITY_SOURCES.map((source) => ({ id: source.id as SourceFilter, label: source.label })),
  ];

  return (
    <div className="page security-page">
      <header className="page-header">
        <div>
          <h1>Security alerts</h1>
          <p className="page-subtitle">
            {repoSlug
              ? `Security overview for ${repoSlug}: Dependabot, code scanning, and secret scanning.`
              : 'Security overview across repositories: Dependabot, code scanning, and secret scanning.'}
          </p>
        </div>
        <div className="row">
          {repoSlug ? <span className="ui-badge">{repoSlug}</span> : null}
          <span className="ui-badge ui-badge--warning">Sample data</span>
        </div>
      </header>

      <section className="security-overview" aria-label="Security overview">
        <div className="security-source-grid">
          {SECURITY_SOURCES.map((source) => (
            <SecuritySourceCard
              key={source.id}
              definition={source}
              enabled={toggles[source.id]}
              onToggle={(enabled) => setSourceEnabled(source.id, enabled)}
              alerts={alerts.filter((alert) => alert.source === source.id)}
            />
          ))}
        </div>

        <div className="security-severity-summary" aria-label="Open alerts by severity">
          {SECURITY_SEVERITY_ORDER.map((severity) => (
            <button
              key={severity}
              type="button"
              className={cx(
                'security-severity-stat',
                `is-${severity}`,
                severityFilter === severity && 'is-selected',
              )}
              onClick={() => setSeverityFilter((current) => (current === severity ? 'all' : severity))}
              aria-pressed={severityFilter === severity}
            >
              <span className="security-severity-stat-count">{openSeverityCounts[severity]}</span>
              <span className="security-severity-stat-label">{SECURITY_SEVERITY_META[severity].label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="security-alerts-section" aria-label="Alerts">
        <div className="security-toolbar">
          <div className="security-source-tabs" role="tablist" aria-label="Filter alerts by source">
            {sourceTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={sourceFilter === tab.id}
                className={cx('security-source-tab', sourceFilter === tab.id && 'is-active')}
                onClick={() => setSourceFilter(tab.id)}
              >
                <span>{tab.label}</span>
                <span className="security-source-tab-count">{sourceTabCounts[tab.id]}</span>
              </button>
            ))}
          </div>

          <div className="security-toolbar-controls">
            <input
              className="ui-input security-search"
              type="search"
              placeholder="Search alerts…"
              aria-label="Search alerts"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <select
              className="ui-select security-filter-select"
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(event) => setSeverityFilter(event.target.value as 'all' | SecuritySeverity)}
            >
              <option value="all">All severities</option>
              {SECURITY_SEVERITY_ORDER.map((severity) => (
                <option key={severity} value={severity}>
                  {SECURITY_SEVERITY_META[severity].label}
                </option>
              ))}
            </select>
            <select
              className="ui-select security-filter-select"
              aria-label="Filter by state"
              value={stateFilter}
              onChange={(event) => setStateFilter(event.target.value as SecurityAlertState | 'all')}
            >
              {STATE_FILTER_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {stateFilterLabel(value)}
                </option>
              ))}
            </select>
            {hasActiveFilters ? (
              <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={resetFilters}>
                Clear filters
              </button>
            ) : null}
          </div>
        </div>

        <div className="security-result-count" role="status">
          Showing {visibleAlerts.length} {visibleAlerts.length === 1 ? 'alert' : 'alerts'}
          {stateFilter === 'open' ? ` across ${openAlerts.length} open` : ''}
        </div>

        <SecurityAlertList
          alerts={visibleAlerts}
          onStateChange={handleStateChange}
          hasActiveFilters={hasActiveFilters}
        />
      </section>
    </div>
  );
}

export default SecurityPageView;
