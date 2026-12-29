import { Badge } from '@/components/ui';
import { MEMORY_CHANGE_KIND_LABELS, type MemoryChange } from '@shared/domain/workflows';

export function MemoryChangeList({ changes }: { changes: MemoryChange[] }) {
  if (changes.length === 0) return null;
  return (
    <ul className="wf-memory-list">
      {changes.map((change) => (
        <li key={change.id} className={`wf-memory-change is-${change.kind}`}>
          <div className="wf-memory-head">
            <Badge tone={change.kind === 'added' ? 'success' : change.kind === 'updated' ? 'accent' : 'danger'}>
              {MEMORY_CHANGE_KIND_LABELS[change.kind]}
            </Badge>
            <span className="wf-memory-title">{change.title}</span>
            <span className="wf-memory-id mono">{change.memoryId}</span>
          </div>
          <div className="wf-memory-diff">
            {change.before !== null ? (
              <div className="wf-memory-side is-before">
                <span className="wf-memory-label">Before</span>
                <pre>{change.before}</pre>
              </div>
            ) : null}
            {change.after !== null ? (
              <div className="wf-memory-side is-after">
                <span className="wf-memory-label">After</span>
                <pre>{change.after}</pre>
              </div>
            ) : null}
            {change.before === null && change.after === null ? (
              <p className="wf-muted">Historical text unavailable.</p>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
