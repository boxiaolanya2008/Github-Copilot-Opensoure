import type { SoftwareFactory } from '@shared/domain/workflows';

export interface FactoryRunInfo {
  runId: string;
  startedAt: string;
}

interface FactoryCardProps {
  factory: SoftwareFactory;
  runningRun?: FactoryRunInfo;
  busy: boolean;
  onOpen: (factory: SoftwareFactory) => void;
  onRun: (factory: SoftwareFactory) => void;
  onStop: (factory: SoftwareFactory, runId: string) => void;
}

function formatTimestamp(value: string | undefined): string {
  if (!value) return 'Unknown';
  const time = Date.parse(value);
  if (Number.isNaN(time)) return value;
  return new Date(time).toISOString().replace('T', ' ').slice(0, 16);
}

export function FactoryCard({ factory, runningRun, busy, onOpen, onRun, onStop }: FactoryCardProps) {
  const repoFullName = `${factory.repository.owner}/${factory.repository.name}`;
  const statusLabel = runningRun ? 'Running' : factory.enabled ? 'Enabled' : 'Paused';
  const statusTone = runningRun
    ? 'border-accent-muted text-accent'
    : factory.enabled
      ? 'border-success-muted text-success'
      : 'border-muted text-muted';

  return (
    <article
      data-testid="factory-card"
      className="flex min-w-0 flex-col gap-3 rounded-medium border border-muted bg-default p-4"
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <button
            type="button"
            className="min-w-0 truncate text-left text-body-large font-semibold text-default hover:underline"
            onClick={() => onOpen(factory)}
          >
            {factory.name}
          </button>
          <span className="min-w-0 truncate text-body-small text-muted">{repoFullName}</span>
        </div>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-body-small ${statusTone}`}>{statusLabel}</span>
      </div>
      {factory.description ? (
        <p className="line-clamp-2 min-w-0 text-body-small text-muted">{factory.description}</p>
      ) : null}
      <dl className="flex min-w-0 flex-wrap gap-x-6 gap-y-1 text-body-small">
        <div className="flex min-w-0 gap-1">
          <dt className="text-muted">Latest run</dt>
          <dd className="truncate text-default">{runningRun ? `Running since ${formatTimestamp(runningRun.startedAt)}` : 'No runs yet'}</dd>
        </div>
        <div className="flex min-w-0 gap-1">
          <dt className="text-muted">Updated</dt>
          <dd className="truncate text-default">{formatTimestamp(factory.updatedAt)}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted disabled:opacity-50"
          onClick={() => onOpen(factory)}
          disabled={busy}
        >
          Open factory
        </button>
        {runningRun ? (
          <button
            type="button"
            className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-danger hover:bg-muted disabled:opacity-50"
            onClick={() => onStop(factory, runningRun.runId)}
            disabled={busy}
          >
            Stop
          </button>
        ) : (
          <button
            type="button"
            className="rounded-medium border border-transparent bg-emphasis px-3 py-1.5 text-body-ui font-medium text-on-emphasis disabled:opacity-50"
            onClick={() => onRun(factory)}
            disabled={busy}
          >
            Run
          </button>
        )}
      </div>
    </article>
  );
}
