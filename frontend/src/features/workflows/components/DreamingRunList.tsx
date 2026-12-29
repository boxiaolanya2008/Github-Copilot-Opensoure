import { Link } from 'react-router-dom';
import { dreamingRunPath, type DreamingRun } from '@shared/domain/workflows';
import { cx } from '@/lib/utils';
import { formatDuration, formatTimestamp } from '../format';
import { DreamingStatusBadge } from './WorkflowBadges';

export interface DreamingRunListProps {
  runs: DreamingRun[];
  activeRunId?: string | null;
  emptyMessage?: string;
}

export function DreamingRunList({ runs, activeRunId = null, emptyMessage = 'No dreaming activity yet.' }: DreamingRunListProps) {
  if (runs.length === 0) return <p className="wf-muted">{emptyMessage}</p>;
  return (
    <ul className="wf-run-list">
      {runs.map((run) => {
        const duration =
          run.startedAt && run.finishedAt ? Math.max(0, Date.parse(run.finishedAt) - Date.parse(run.startedAt)) : null;
        return (
          <li key={run.id} className={cx('wf-run-row', activeRunId === run.id && 'is-active')}>
            <Link to={dreamingRunPath(run)} className="wf-run-link">
              <span className="wf-run-main">
                <DreamingStatusBadge status={run.status} />
                <span className="wf-run-summary">{run.summary}</span>
              </span>
              <span className="wf-run-meta">
                <span>{formatTimestamp(run.startedAt)}</span>
                <span>{run.changesProposed} {run.changesProposed === 1 ? 'change' : 'changes'}</span>
                <span>{formatDuration(duration)}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
