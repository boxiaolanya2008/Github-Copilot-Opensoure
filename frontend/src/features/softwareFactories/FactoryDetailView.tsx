import type { SoftwareFactory } from '@shared/domain/workflows';
import type { FactoryRunInfo } from './FactoryCard';

interface FactoryDetailViewProps {
  factory: SoftwareFactory;
  runningRun?: FactoryRunInfo;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onRun: () => void;
  onStop: () => void;
}

function formatTimestamp(value: string | undefined): string {
  if (!value) return 'Unknown';
  const time = Date.parse(value);
  if (Number.isNaN(time)) return value;
  return new Date(time).toISOString().replace('T', ' ').slice(0, 16);
}

export function FactoryDetailView({ factory, runningRun, busy, error, onBack, onRun, onStop }: FactoryDetailViewProps) {
  const repoFullName = `${factory.repository.owner}/${factory.repository.name}`;
  const statusLabel = runningRun ? 'Running' : factory.enabled ? 'Enabled' : 'Paused';

  return (
    <div data-testid="factory-detail" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex min-w-0 flex-col gap-4 p-4">
        <nav className="flex min-w-0 items-center gap-1 text-body-small text-muted" aria-label="Breadcrumb">
          <button type="button" className="text-accent hover:underline" onClick={onBack}>
            Software factories
          </button>
          <span aria-hidden="true">/</span>
          <span className="min-w-0 truncate text-default">{factory.name}</span>
        </nav>

        <header className="flex min-w-0 flex-wrap items-start justify-between gap-3 border-b border-muted pb-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className="min-w-0 truncate text-title-large font-semibold text-default">{factory.name}</h1>
            <span className="min-w-0 truncate text-body-ui text-muted">{repoFullName}</span>
            {factory.description ? (
              <p className="max-w-2xl min-w-0 text-body-ui text-default">{factory.description}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {runningRun ? (
              <button
                type="button"
                className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-danger hover:bg-muted disabled:opacity-50"
                onClick={onStop}
                disabled={busy}
              >
                Stop
              </button>
            ) : (
              <button
                type="button"
                className="rounded-medium border border-transparent bg-emphasis px-3 py-1.5 text-body-ui font-medium text-on-emphasis disabled:opacity-50"
                onClick={onRun}
                disabled={busy}
              >
                Run
              </button>
            )}
          </div>
        </header>

        {error ? (
          <p role="alert" className="rounded-medium border border-danger-muted bg-danger-muted px-3 py-2 text-body-small text-danger">
            {error}
          </p>
        ) : null}

        <section className="flex min-w-0 flex-col gap-3 rounded-medium border border-muted p-4">
          <h2 className="text-title-medium font-semibold text-default">Factory details</h2>
          <dl className="grid min-w-0 grid-cols-[max-content_minmax(0,1fr)] gap-x-6 gap-y-2 text-body-ui">
            <dt className="text-muted">Status</dt>
            <dd className="min-w-0 truncate text-default">{statusLabel}</dd>
            <dt className="text-muted">Repository</dt>
            <dd className="min-w-0 truncate text-default">{repoFullName}</dd>
            <dt className="text-muted">Current revision</dt>
            <dd className="min-w-0 truncate text-default">{factory.currentRevisionId || 'None'}</dd>
            <dt className="text-muted">Factory ID</dt>
            <dd className="min-w-0 truncate text-default">{factory.id}</dd>
            <dt className="text-muted">Created</dt>
            <dd className="min-w-0 truncate text-default">{formatTimestamp(factory.createdAt)}</dd>
            <dt className="text-muted">Updated</dt>
            <dd className="min-w-0 truncate text-default">{formatTimestamp(factory.updatedAt)}</dd>
          </dl>
        </section>

        <section className="flex min-w-0 flex-col gap-3 rounded-medium border border-muted p-4">
          <h2 className="text-title-medium font-semibold text-default">Recent runs</h2>
          {runningRun ? (
            <div className="flex min-w-0 items-center justify-between gap-2 rounded-medium border border-muted px-3 py-2">
              <div className="flex min-w-0 flex-col">
                <span className="min-w-0 truncate text-body-ui text-default">Run {runningRun.runId}</span>
                <span className="text-body-small text-muted">Started {formatTimestamp(runningRun.startedAt)}</span>
              </div>
              <span className="shrink-0 rounded-full border border-accent-muted px-2 py-0.5 text-body-small text-accent">Running</span>
            </div>
          ) : (
            <p className="text-body-ui text-muted">No runs yet. Start a run to produce improvements for this factory.</p>
          )}
        </section>
      </div>
    </div>
  );
}
