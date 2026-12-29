import type { WorkflowRun } from '@shared/domain/workflows';
import { formatClockTime } from '../format';

export function RunTimeline({ run }: { run: WorkflowRun }) {
  if (run.log.length === 0) {
    return <p className="wf-muted">No log entries recorded for this run yet.</p>;
  }
  return (
    <ol className="wf-timeline" aria-label="Run timeline">
      {run.log.map((entry, index) => (
        <li key={`${entry.at}-${index}`} className={`wf-timeline-entry is-${entry.level}`}>
          <span className="wf-timeline-dot" aria-hidden="true" />
          <time className="wf-timeline-time" dateTime={entry.at}>
            {formatClockTime(entry.at)}
          </time>
          <div className="wf-timeline-body">
            {entry.stepId ? <span className="wf-timeline-step">{entry.stepId}</span> : null}
            <span className="wf-timeline-message">{entry.message}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}
