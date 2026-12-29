import { useEffect, useState } from 'react';
import { loadSecurityOverview, type SecurityOverviewResult } from './securityData';
import { SECURITY_SOURCE_LABELS } from './types';

export interface SecurityOverviewBarProps {
  owner?: string;
  repo?: string;
  className?: string;
}

function OverviewStat({ label, value }: { label: string; value: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-body-small text-muted">
      <span>{label}</span>
      <span className="font-semibold text-default tabular-nums">{value}</span>
    </span>
  );
}

export function SecurityOverviewBar({ owner, repo, className }: SecurityOverviewBarProps) {
  const [overview, setOverview] = useState<SecurityOverviewResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void loadSecurityOverview(owner, repo, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setOverview(result);
      setLoading(false);
    });
    return () => controller.abort();
  }, [owner, repo, reloadToken]);

  if (loading && overview === null) {
    return (
      <div data-security-overview="" className={`rounded-large border border-muted bg-default px-3 py-2 text-body-small text-muted ${className ?? ''}`} aria-busy="true">
        Loading security overview…
      </div>
    );
  }
  if (!overview) return null;
  if (overview.error) {
    return (
      <div
        data-security-overview=""
        role="alert"
        className={`flex items-start gap-3 rounded-large border border-danger-muted bg-danger-muted px-3 py-2 text-body-small text-default ${className ?? ''}`}
      >
        <p className="m-0 min-w-0 flex-1 break-words">Couldn&apos;t load the security overview. {overview.error}</p>
        <button
          type="button"
          onClick={() => setReloadToken((value) => value + 1)}
          className="shrink-0 rounded-small px-2 py-0.5 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
        >
          Retry
        </button>
      </div>
    );
  }
  if (!overview.signedIn) return null;

  const failingRepos = overview.repositories.filter((entry) => entry.total > 0);
  return (
    <section
      data-security-overview=""
      aria-label="Security overview"
      className={`rounded-large border border-muted bg-default px-3 py-2 ${className ?? ''}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="m-0 text-body-small font-semibold text-default">Security overview</h2>
        <span className="text-body-small text-muted">
          {overview.repos.length} {overview.repos.length === 1 ? 'repository' : 'repositories'}
        </span>
        <OverviewStat label="Open" value={overview.totals.open} />
        <OverviewStat label="Critical" value={overview.totals.bySeverity.critical} />
        <OverviewStat label="High" value={overview.totals.bySeverity.high} />
        <OverviewStat label="Medium" value={overview.totals.bySeverity.medium} />
        <OverviewStat label="Low" value={overview.totals.bySeverity.low} />
        <OverviewStat label={SECURITY_SOURCE_LABELS.dependabot} value={overview.totals.bySource.dependabot} />
        <OverviewStat label={SECURITY_SOURCE_LABELS['code-scanning']} value={overview.totals.bySource['code-scanning']} />
        <OverviewStat label={SECURITY_SOURCE_LABELS['secret-scanning']} value={overview.totals.bySource['secret-scanning']} />
      </div>
      {failingRepos.length > 0 ? (
        <p className="mt-1 mb-0 truncate text-caption text-muted">
          {failingRepos
            .slice(0, 5)
            .map((entry) => `${entry.fullName} (${entry.total})`)
            .join(' · ')}
          {failingRepos.length > 5 ? ` · +${failingRepos.length - 5} more` : ''}
        </p>
      ) : (
        <p className="mt-1 mb-0 text-caption text-muted">No open security alerts across these repositories.</p>
      )}
      {overview.truncated ? (
        <p className="mt-1 mb-0 text-caption text-muted">Only the most recently updated repositories are included.</p>
      ) : null}
    </section>
  );
}

export default SecurityOverviewBar;
