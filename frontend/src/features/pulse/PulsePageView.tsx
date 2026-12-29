import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { cx, formatDate } from '@/lib/utils';
import { PULSE_PERIOD_OPTIONS, PULSE_SOURCE_LABELS, type PulsePeriod, type PulseSummary } from './types';
import { createDemoPulseSummary, loadPulseSummary } from './pulseData';
import { PulseOverview } from './PulseOverview';
import './pulse.css';

type PulseRouteParams = {
  owner?: string;
  repo?: string;
};

function formatRange(startIso: string, endIso: string): string {
  return `${formatDate(startIso)} – ${formatDate(endIso)}`;
}

export function PulsePageView() {
  const params = useParams<PulseRouteParams>();
  const owner = params.owner ?? undefined;
  const repo = params.repo ?? undefined;
  const repoSlug = owner && repo ? `${owner}/${repo}` : null;
  const repoLabel = repoSlug ?? 'octocat/hello-world';

  const [period, setPeriod] = useState<PulsePeriod>('week');
  const [summary, setSummary] = useState<PulseSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    loadPulseSummary({ owner, repo }, period)
      .then((result) => {
        if (cancelled) return;
        setSummary(result);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setError(reason instanceof Error ? reason.message : 'Unable to load pulse data');
        setSummary(createDemoPulseSummary(period, repoLabel));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [owner, repo, period, reloadToken, repoLabel]);

  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  const periodOption = useMemo(
    () => PULSE_PERIOD_OPTIONS.find((option) => option.period === period) ?? PULSE_PERIOD_OPTIONS[0],
    [period],
  );

  const failedLabels = (summary?.failedSources ?? []).map((source) => PULSE_SOURCE_LABELS[source]).join(', ');

  return (
    <div className="page pulse-page">
      <header className="page-header">
        <div>
          <h1>Pulse</h1>
          <p className="page-subtitle">
            {repoSlug
              ? `Activity summary for ${repoSlug} over the ${periodOption.description.toLowerCase()}.`
              : `Activity summary for ${repoLabel} over the ${periodOption.description.toLowerCase()}.`}
          </p>
        </div>
        <div className="row">
          {repoSlug ? <span className="ui-badge">{repoSlug}</span> : null}
          {summary?.source === 'demo' && !loading ? <span className="ui-badge ui-badge--warning">Sample data</span> : null}
          <button type="button" className="ui-btn" onClick={refresh} disabled={loading}>
            Refresh
          </button>
        </div>
      </header>

      <div className="pulse-controls">
        <div className="pulse-period-switcher" role="group" aria-label="Pulse period">
          {PULSE_PERIOD_OPTIONS.map((option) => (
            <button
              key={option.period}
              type="button"
              className={cx('pulse-period-button', period === option.period && 'is-active')}
              aria-pressed={period === option.period}
              onClick={() => setPeriod(option.period)}
            >
              <span>{option.label}</span>
            </button>
          ))}
        </div>
        {summary ? (
          <span className="pulse-range">
            {formatRange(summary.rangeStart, summary.rangeEnd)}
          </span>
        ) : null}
      </div>

      {error ? (
        <div className="pulse-notice is-error" role="alert">
          <span>Couldn&apos;t load live pulse data: {error}. Falling back to sample data.</span>
        </div>
      ) : null}

      {!loading && summary?.source === 'demo' && !error ? (
        <div className="pulse-notice" role="status">
          {failedLabels
            ? `Some workspace sources could not be loaded (${failedLabels}). Showing sample pulse data for ${repoLabel}.`
            : `No live activity was found for ${repoLabel} in this period. Showing sample pulse data.`}
        </div>
      ) : null}

      {!loading && summary?.source === 'live' && failedLabels ? (
        <div className="pulse-notice" role="status">
          Partial pulse data: {failedLabels} could not be loaded.
        </div>
      ) : null}

      {summary ? <PulseOverview summary={summary} loading={loading} /> : <PulseOverview summary={createDemoPulseSummary(period, repoLabel)} loading />}
    </div>
  );
}

export default PulsePageView;
