import type { PullRequestDetail } from '@shared/domain/pullRequests';
import { checkStateShortLabel } from '@shared/domain/pullRequests';
import { PullRequestCheckGlyph, PullRequestChecksPill } from './PullRequestStatus';

export function PullRequestChecksPanel({ detail }: { detail: PullRequestDetail }) {
  const summary = detail.checkSummary;
  return (
    <div className="stack">
      <div className="pr-panel">
        <header className="pr-panel__header">
          <span>Checks</span>
          <PullRequestChecksPill summary={summary} />
        </header>
        <div className="pr-panel__body stack">
          {summary.total === 0 ? (
            <p className="muted">No checks have run yet.</p>
          ) : (
            <>
              <p className="pr-checks-summary">
                {summary.success} of {summary.total} checks passed, skipped, or neutral.
              </p>
              <div className="pr-check-list">
                {detail.checks.map((check) => (
                  <div className="pr-check-row" key={check.id}>
                    <PullRequestCheckGlyph state={check.state} />
                    <span className="pr-check-row__name">{check.name}</span>
                    <span className="pr-check-row__state muted">{checkStateShortLabel(check.state)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
