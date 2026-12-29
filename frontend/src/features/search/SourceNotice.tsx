import type { SourceErrors } from './searchSources';

const SOURCE_LABELS: Array<{ key: keyof SourceErrors; label: string }> = [
  { key: 'sessions', label: 'Sessions' },
  { key: 'workspaces', label: 'Projects' },
  { key: 'repositories', label: 'Repositories' },
  { key: 'pullRequests', label: 'Pull requests' },
  { key: 'issues', label: 'Issues' },
  { key: 'bootstrap', label: 'Account' },
];

export function failedSourceLabels(errors: SourceErrors): string[] {
  return SOURCE_LABELS.filter((source) => errors[source.key] !== null).map((source) => source.label);
}

interface SourceNoticeProps {
  errors: SourceErrors;
  onRetry: () => void;
}

export function SourceNotice({ errors, onRetry }: SourceNoticeProps) {
  const labels = failedSourceLabels(errors);
  if (labels.length === 0) return null;
  return (
    <div className="source-notice" role="status">
      <span className="source-notice-glyph" aria-hidden="true">
        !
      </span>
      <span className="source-notice-text">
        Some sources are unavailable ({labels.join(', ')}). Results may be incomplete.
      </span>
      <button type="button" className="source-notice-action" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}
